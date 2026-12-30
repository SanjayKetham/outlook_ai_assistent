"""Tests for hierarchical / rolling chunk-based email summarization."""
from __future__ import annotations

import asyncio

from app.config import Settings
from app.models.email import EmailContext, Sender
from app.services.chunk_summarizer import (
    split_emails_into_chunks,
    split_text_into_chunks,
    summarize_emails_hierarchically,
)


def _make_email(idx: int, body: str | None = None) -> EmailContext:
    return EmailContext(
        subject=f"Update #{idx}",
        sender=Sender(name=f"User {idx}", address=f"user{idx}@contoso.com"),
        body_text=body or f"Message {idx}: please confirm milestone {idx} by Friday.",
        conversation_id="conv-batch",
        message_id=f"msg-{idx}",
    )


def test_split_emails_respects_chunk_size_and_char_budget():
    emails = [_make_email(i, body=("word " * 120)) for i in range(12)]
    chunks = split_emails_into_chunks(emails, chunk_size=5, chunk_max_chars=1_600)
    assert len(chunks) >= 3
    for chunk in chunks:
        assert chunk.email_count <= 5
        assert len(chunk.text) <= 1_600


def test_split_oversized_single_email_into_multiple_chunks():
    huge_body = "\n\n".join(f"Paragraph {i}: " + ("details " * 40) for i in range(25))
    chunks = split_emails_into_chunks([_make_email(1, body=huge_body)], chunk_size=5, chunk_max_chars=1_200)
    assert len(chunks) > 1
    assert all(len(c.text) <= 1_200 for c in chunks)


def test_split_text_into_chunks_handles_empty():
    assert split_text_into_chunks("   \n  ", max_chars=500) == []


def test_hierarchical_summarization_rolls_through_all_batches():
    settings = Settings(ai_base_url=None, ai_model="", chunk_batch_size=4, chunk_max_chars=2_000)
    emails = [_make_email(i) for i in range(10)]
    result = asyncio.run(summarize_emails_hierarchically(emails, settings))
    assert result.total_emails == 10
    assert result.chunks_processed == 3  # 4 + 4 + 2
    assert len(result.batch_summaries) == 3
    assert result.summary.summary
    assert result.mode == "fallback"


def test_batch_summarize_endpoint_accepts_large_list(client):
    payload = {
        "emails": [_make_email(i).model_dump() for i in range(12)],
        "chunk_size": 5,
    }
    res = client.post("/api/ai/summarize-batch", json=payload)
    assert res.status_code == 200
    body = res.json()
    assert body["total_emails"] == 12
    assert body["chunks_processed"] == 3
    assert len(body["batch_summaries"]) == 3
    assert body["summary"]["summary"]


def test_batch_summarize_rejects_empty_list(client):
    res = client.post("/api/ai/summarize-batch", json={"emails": []})
    assert res.status_code == 422
