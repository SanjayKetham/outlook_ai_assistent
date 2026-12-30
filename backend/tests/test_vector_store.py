"""Offline tests for the FAISS EmailVectorStore and /api/rag/* endpoints."""
from __future__ import annotations

import numpy as np

from app.config import Settings, get_settings
from app.models.email import EmailContext, Sender
from app.services.vector_store import EmailVectorStore

_VOCAB = ("invoice", "timesheet", "salary", "demo", "ollama", "repo", "access", "friday")


def _fake_embed(texts: list[str], settings: Settings) -> np.ndarray:
    """Deterministic normalized keyword vectors so FAISS similarity is testable offline."""
    vecs = np.zeros((len(texts), len(_VOCAB)), dtype=np.float32)
    for row, text in enumerate(texts):
        lower = text.lower()
        for col, word in enumerate(_VOCAB):
            if word in lower:
                vecs[row, col] = 1.0
        # Avoid zero vector so every text normalizes cleanly.
        if vecs[row].sum() == 0:
            vecs[row, 0] = 0.01
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    return (vecs / norms).astype(np.float32)


def _mail(mid: str, subject: str, body: str) -> EmailContext:
    return EmailContext(
        message_id=mid,
        subject=subject,
        sender=Sender(name="Tester", address="tester@contoso.com"),
        body_text=body,
    )


def test_vector_store_index_search_persist_and_clear(tmp_path):
    settings = Settings(vector_db_dir=str(tmp_path), rag_top_k=2, rag_chunk_chars=500)
    store = EmailVectorStore(tmp_path, embed_fn=_fake_embed)

    stats = store.index_emails(
        [
            _mail("m1", "Invoice Submission", "Please send the salary invoice and timesheet."),
            _mail("m2", "Repo Access", "Grant access to the demo repo by Friday."),
            _mail("m3", "Ollama Setup", "Ollama runs locally for the demo."),
        ],
        settings,
    )
    assert stats["indexed_emails"] == 3
    assert stats["indexed_chunks"] == 3

    hits = store.search("salary invoice timesheet", settings)
    assert hits[0].message_id == "m1"
    assert hits[0].score > 0.9

    # Re-indexing same message_id replaces it cleanly (no duplicates).
    updated = store.index_emails(
        [_mail("m1", "Invoice Submission", "Updated invoice details for salary.")],
        settings,
    )
    assert updated["indexed_emails"] == 3
    assert updated["indexed_chunks"] == 3

    # Reload from disk confirms persistence.
    reloaded = EmailVectorStore(tmp_path, embed_fn=_fake_embed)
    assert reloaded.status(settings)["indexed_emails"] == 3

    reloaded.clear()
    assert reloaded.status(settings)["indexed_chunks"] == 0
    assert not reloaded.index_path.exists()


def test_rag_api_index_search_ask_and_clear(client, tmp_path):
    import app.routers.rag as rag_router

    rag_settings = Settings(vector_db_dir=str(tmp_path), ai_base_url=None, ai_model="")
    store = EmailVectorStore(tmp_path, embed_fn=_fake_embed)
    client.app.dependency_overrides[get_settings] = lambda: rag_settings

    original_getter = rag_router.get_vector_store
    rag_router.get_vector_store = lambda _settings: store
    try:
        idx = client.post(
            "/api/rag/index",
            json={
                "emails": [
                    _mail("e1", "Stipend Invoice", "Submit salary invoice before Friday.").model_dump(),
                    _mail("e2", "GitHub Access", "Please approve repo access.").model_dump(),
                ]
            },
        )
        assert idx.status_code == 200
        assert idx.json()["indexed_emails"] == 2

        search = client.post("/api/rag/search", json={"query": "salary invoice", "top_k": 1})
        assert search.status_code == 200
        assert search.json()["results"][0]["message_id"] == "e1"

        ask = client.post("/api/rag/ask", json={"question": "When is the salary invoice due?"})
        assert ask.status_code == 200
        assert ask.json()["mode"] == "fallback"
        assert "Stipend Invoice" in ask.json()["sources"]

        cleared = client.delete("/api/rag/index")
        assert cleared.status_code == 200
        assert cleared.json()["indexed_chunks"] == 0
    finally:
        rag_router.get_vector_store = original_getter
