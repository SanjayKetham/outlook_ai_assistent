"""AI feature endpoints.

Two thin routes share the same pipeline: normalize input, clean the body,
optionally enrich with related history, call AI (or a labelled fallback), and
return a typed JSON contract. The add-in never talks to the AI provider.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.core.exceptions import AppError
from app.models.ai_response import ComposeResponse
from app.models.email import EmailContext
from app.services.ai_service import run_with_fallback
from app.services.chunk_summarizer import summarize_emails_hierarchically
from app.services.history_service import select_history
from app.services.outlook_service import fetch_related_messages
from app.services.reply_generator import generate_reply
from app.services.summarizer import summarize_email

router = APIRouter(prefix="/api/ai", tags=["ai"])


class SummarizeRequest(BaseModel):
    email: EmailContext
    include_history: bool = False


class DraftReplyRequest(BaseModel):
    email: EmailContext
    include_history: bool = True
    user_name: str | None = None


class ComposeRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=4_000)
    to_addresses: list[str] = Field(default_factory=list)
    subject_hint: str | None = None
    user_name: str | None = None


class BatchSummarizeRequest(BaseModel):
    emails: list[EmailContext] = Field(..., min_length=1, max_length=1_000)
    chunk_size: int | None = Field(default=None, ge=1, le=25)
    chunk_max_chars: int | None = Field(default=None, ge=1_000, le=20_000)


async def _build_context_email(payload: EmailContext) -> EmailContext:
    """Hook for future tenant/auth context; the POC passes the item through."""
    return payload


async def _history_for(
    email: EmailContext,
    settings: Settings,
    include_history: bool,
) -> list[EmailContext]:
    """Fetch and select history.

    History is optional: if no token exists or Graph fails, this returns [] and
    the pipeline still works from the current email alone.
    """
    if not include_history or not settings.graph_access_token:
        return []
    messages = await fetch_related_messages(
        settings,
        conversation_id=email.conversation_id,
        subject=email.subject,
        limit=settings.max_history_messages,
    )
    if not messages:
        return []
    return select_history(
        messages,
        subject=email.subject,
        settings=settings,
        current_conversation_id=email.conversation_id,
        current_message_id=email.message_id,
    )


def _response(result, used_history: bool) -> dict:
    """Shape the typed result into the add-in's JSON contract."""
    return {
        "mode": result.mode,
        "provider": result.provider,
        "used_history": used_history,
        "notice": result.notice,
        "summary": result.summary.model_dump() if result.summary else None,
        "draft": result.draft.model_dump() if result.draft else None,
        "compose": result.compose.model_dump() if result.compose else None,
    }


@router.post("/summarize")
async def summarize(
    payload: SummarizeRequest,
    settings: Settings = Depends(get_settings),
):
    email = await _build_context_email(payload.email)
    history = await _history_for(email, settings, payload.include_history)
    result = await summarize_email(email, history, settings)
    return _response(result, bool(history))


@router.post("/draft-reply")
async def draft_reply(
    payload: DraftReplyRequest,
    settings: Settings = Depends(get_settings),
):
    email = await _build_context_email(payload.email)
    history = await _history_for(email, settings, payload.include_history)
    result = await generate_reply(email, history, settings, user_name=payload.user_name)
    return _response(result, bool(history))


@router.post("/compose")
async def compose_new(
    payload: ComposeRequest,
    settings: Settings = Depends(get_settings),
):
    """Draft a brand-new email (subject + body) from a short instruction."""
    parts = [f"Instruction: {payload.prompt.strip()}"]
    if payload.to_addresses:
        parts.append(f"To: {', '.join(payload.to_addresses)}")
    if payload.subject_hint:
        parts.append(f"Existing subject: {payload.subject_hint.strip()}")
    if payload.user_name:
        parts.append(f"Sign off as: {payload.user_name.strip()}")
    content = "\n".join(parts)

    def _fallback() -> ComposeResponse:
        return ComposeResponse(
            subject=payload.subject_hint or "Follow-up",
            body=f"Hi,\n\n{payload.prompt.strip()}\n\nBest regards,\n{payload.user_name or '[Your Name]'}",
        )

    result = await run_with_fallback("compose", content, settings, fallback_factory=_fallback)
    return _response(result, False)


@router.post("/summarize-batch")
async def summarize_batch(
    payload: BatchSummarizeRequest,
    settings: Settings = Depends(get_settings),
):
    """Hierarchical chunk-based summarization for large threads or 100-1,000 emails."""
    batch = await summarize_emails_hierarchically(
        payload.emails,
        settings,
        chunk_size=payload.chunk_size,
        chunk_max_chars=payload.chunk_max_chars,
    )
    return {
        "mode": batch.mode,
        "provider": batch.provider,
        "total_emails": batch.total_emails,
        "chunks_processed": batch.chunks_processed,
        "batch_summaries": [
            {
                "chunk": step.chunk,
                "email_count": step.email_count,
                "summary": step.summary,
            }
            for step in batch.batch_summaries
        ],
        "summary": batch.summary.model_dump(),
        "notice": batch.notice,
    }
