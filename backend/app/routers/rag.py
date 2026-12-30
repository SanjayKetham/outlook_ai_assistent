"""RAG & local FAISS Vector DB endpoints.

Allows indexing emails locally into FAISS using Ollama embeddings
(`nomic-embed-text` by default), running semantic search, answering questions
grounded in top-K retrieved email chunks, and clearing the local index.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.core.exceptions import (
    ConfigurationError,
    InvalidAIResponseError,
    RateLimitedError,
    UpstreamError,
)
from app.models.email import EmailContext
from app.services.ai_service import answer_with_rag
from app.services.vector_store import get_vector_store

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/rag", tags=["rag"])


class IndexEmailsRequest(BaseModel):
    emails: list[EmailContext] = Field(..., min_length=1, max_length=1_000)


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=1_000)
    top_k: int | None = Field(default=None, ge=1, le=20)


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=1_000)
    top_k: int | None = Field(default=None, ge=1, le=10)


@router.get("/status")
async def rag_status(settings: Settings = Depends(get_settings)):
    store = get_vector_store(settings)
    return store.status(settings)


@router.post("/index")
async def index_emails(
    payload: IndexEmailsRequest,
    settings: Settings = Depends(get_settings),
):
    store = get_vector_store(settings)
    try:
        return store.index_emails(payload.emails, settings)
    except (ConfigurationError, UpstreamError) as exc:
        raise HTTPException(status_code=exc.http_status, detail=str(exc)) from exc


@router.delete("/index")
async def clear_index(settings: Settings = Depends(get_settings)):
    store = get_vector_store(settings)
    store.clear()
    return {"cleared": True, **store.status(settings)}


@router.post("/search")
async def search_emails(
    payload: SearchRequest,
    settings: Settings = Depends(get_settings),
):
    store = get_vector_store(settings)
    try:
        hits = store.search(payload.query, settings, top_k=payload.top_k)
    except (ConfigurationError, UpstreamError) as exc:
        raise HTTPException(status_code=exc.http_status, detail=str(exc)) from exc

    return {
        "query": payload.query,
        "count": len(hits),
        "results": [
            {
                "message_id": h.message_id,
                "subject": h.subject,
                "sender_name": h.sender_name,
                "sender_address": h.sender_address,
                "chunk_index": h.chunk_index,
                "chunk_text": h.chunk_text,
                "score": h.score,
            }
            for h in hits
        ],
    }


@router.post("/ask")
async def ask_emails(
    payload: AskRequest,
    settings: Settings = Depends(get_settings),
):
    store = get_vector_store(settings)
    try:
        hits = store.search(payload.question, settings, top_k=payload.top_k)
    except (ConfigurationError, UpstreamError) as exc:
        raise HTTPException(status_code=exc.http_status, detail=str(exc)) from exc

    if not hits:
        return {
            "mode": "empty",
            "answer": "No emails are indexed yet. Index your emails first, then ask a question.",
            "sources": [],
            "matches": [],
        }

    # Keep retrieved context compact so local Ollama models respond fast inside default num_ctx.
    blocks = "\n\n".join(
        f"[{i}] Subject: {h.subject} | From: {h.sender_name}\n{h.chunk_text[:800]}"
        for i, h in enumerate(hits[:4], start=1)
    )

    try:
        data = await answer_with_rag(payload.question, blocks, settings)
        mode = "ai"
        answer = data["answer"]
        sources = data.get("sources") or [h.subject for h in hits[:3]]
        notice = None
    except (ConfigurationError, RateLimitedError, UpstreamError, InvalidAIResponseError) as exc:
        logger.warning("RAG answer fallback (%s): %s", exc.code, str(exc))
        mode = "fallback"
        top = hits[0]
        answer = f"Closest match from '{top.subject}' ({top.sender_name}): {top.chunk_text[:400]}"
        sources = list(dict.fromkeys(h.subject for h in hits[:3]))
        notice = f"AI was unavailable ({exc.code}); showing the top retrieved vector match."

    return {
        "mode": mode,
        "answer": answer,
        "sources": sources,
        "notice": notice,
        "matches": [
            {
                "message_id": h.message_id,
                "subject": h.subject,
                "sender_name": h.sender_name,
                "score": h.score,
                "snippet": h.chunk_text[:220],
            }
            for h in hits
        ],
    }
