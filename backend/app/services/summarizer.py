"""Summarization pipeline: clean -> optionally add history -> call AI -> validate."""
from __future__ import annotations

from app.config import Settings
from app.models.ai_response import AIResult, SummaryResponse
from app.models.email import EmailContext
from app.services.ai_service import run_with_fallback
from app.services.chunk_summarizer import summarize_emails_hierarchically
from app.services.email_processor import clean_email_body


def _fallback_summary(content: str) -> SummaryResponse:
    """Rule-based summary used only when the AI layer is unavailable.

    This is deliberately crude: it proves the data flow, not intelligence. It is
    labelled as a fallback in the response so a demo never claims AI did this.
    """
    lines = [line.strip() for line in content.splitlines() if line.strip()]
    if not lines:
        return SummaryResponse(summary="No text content was found in this email.", key_points=[], action_items=[], deadlines=[])

    # First non-trivial line usually carries the request in short business mail.
    summary = " ".join(lines[:2])[:400]
    keywords = {"action", "please", "confirm", "approve", "deadline", "deadlines", "by "}
    action_items = [line for line in lines if any(k in line.lower() for k in keywords)][:5]
    return SummaryResponse(
        summary=summary,
        key_points=lines[:3],
        action_items=action_items,
        deadlines=[],
    )


async def summarize_email(
    context: EmailContext,
    history: list[EmailContext],
    settings: Settings,
) -> AIResult:
    body = clean_email_body(context.body_text, max_chars=settings.max_input_chars)
    parts = [f"Subject: {context.subject}", f"From: {context.sender.name} <{context.sender.address}>", body]
    if history:
        parts.append("Related earlier messages (context only, do not summarize):")
        parts.extend(f"- [{h.sender.address}] {h.subject}: {h.body_text[:1500]}" for h in history)
    content = "\n\n".join(parts)

    # Auto-switch to hierarchical chunking when input + history exceeds the safe chunk budget.
    if len(content) > settings.chunk_max_chars:
        batch = await summarize_emails_hierarchically([*history, context], settings)
        return AIResult(
            mode=batch.mode,
            provider=batch.provider,
            used_history=bool(history),
            summary=batch.summary,
            notice=batch.notice,
        )

    return await run_with_fallback(
        "summary",
        content,
        settings,
        fallback_factory=lambda: _fallback_summary(body),
    )
