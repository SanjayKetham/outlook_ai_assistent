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


def _display_name(raw: str) -> str:
    """Turn 'Last, First' into 'First Last' for more natural greetings/sign-offs."""
    cleaned = raw.strip()
    if "," in cleaned:
        parts = [p.strip() for p in cleaned.split(",", 1)]
        if len(parts) == 2 and parts[0] and parts[1]:
            return f"{parts[1]} {parts[0]}"
    return cleaned


async def generate_reply(
    context: EmailContext,
    history: list[EmailContext],
    settings: Settings,
    *,
    user_name: str | None = None,
) -> AIResult:
    body = clean_email_body(context.body_text, max_chars=settings.max_input_chars)
    sender_display = _display_name(context.sender.name) or context.sender.address or "Sender"
    sender_first = sender_display.split()[0] if sender_display and "@" not in sender_display else sender_display
    me_display = _display_name(user_name or "") or "[Your Name]"

    parts = [
        f"INCOMING EMAIL FROM: {sender_display} <{context.sender.address}>",
        f"SUBJECT: {context.subject}",
        f"GREET THIS PERSON IN YOUR REPLY: {sender_first}",
        f"YOUR NAME (SIGN OFF AS): {me_display}",
        f"--- START OF INCOMING EMAIL (DO NOT COPY THIS) ---\n{body}\n--- END OF INCOMING EMAIL ---",
    ]
    if history:
        parts.append("EARLIER THREAD MESSAGES (background context only):")
        for index, item in enumerate(history, start=1):
            parts.append(
                f"[{index}] From: {_display_name(item.sender.name) or item.sender.address} | "
                f"Subject: {item.subject}\n{truncate(item.body_text, 1200)}"
            )
    parts.append(
        f"Now write a NEW reply email from {me_display} TO {sender_first} that directly answers "
        "their message (acknowledge, confirm, or ask a relevant clarifying question). "
        "Do NOT repeat or rewrite their sentences."
    )
    content = "\n\n".join(parts)

    return await run_with_fallback(
        "draft_reply",
        content,
        settings,
        fallback_factory=lambda: _fallback_draft(body),
    )
