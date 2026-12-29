"""Reply-draft pipeline with the same clean/history/validate flow as summarization."""
from __future__ import annotations

from app.config import Settings
from app.models.ai_response import AIResult, DraftReplyResponse
from app.models.email import EmailContext
from app.services.ai_service import run_with_fallback
from app.services.email_processor import clean_email_body, truncate


def _fallback_draft(content: str) -> DraftReplyResponse:
    """Deterministic placeholder reply. Clearly labelled as a fallback.

    In a demo this shows the insert/UI path without a model, which is why the
    response carries a notice instead of presenting it as generated text.
    """
    return DraftReplyResponse(
        body="Hi,\n\nThank you for your message. I'm reviewing the details and will follow up shortly.\n\nBest regards",
        action_items=["Review the email and send or revise the draft."],
    )


async def generate_reply(
    context: EmailContext,
    history: list[EmailContext],
    settings: Settings,
    *,
    user_name: str | None = None,
) -> AIResult:
    body = clean_email_body(context.body_text, max_chars=settings.max_input_chars)
    parts = [f"Subject: {context.subject}", f"From (sender): {context.sender.name} <{context.sender.address}>"]
    if user_name:
        parts.append(f"Sign the reply as (recipient/me): {user_name}")
    parts.append(body)
    if history:
        parts.append("Related earlier messages (use for context and tone only):")
        for index, item in enumerate(history, start=1):
            parts.append(
                f"[{index}] From: {item.sender.name or item.sender.address} | "
                f"Subject: {item.subject}\n{truncate(item.body_text, 1200)}"
            )
    content = "\n\n".join(parts)

    return await run_with_fallback(
        "draft_reply",
        content,
        settings,
        fallback_factory=lambda: _fallback_draft(body),
    )
