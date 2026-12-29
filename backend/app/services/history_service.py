"""Related-history selection.

Important rule: never send a mailbox to the model. We fetch a small set of
candidate messages, then keep a capped subset ordered by relevance. All caps
come from settings so tuning does not require code changes.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from app.config import Settings
from app.models.email import EmailContext, Sender
from app.services.email_processor import clean_email_body, truncate
from app.services.outlook_service import GraphMessage


def _keyword_score(message: GraphMessage, subject: str) -> int:
    """Cheap lexical relevance: shared content words between subject and body."""
    def words(text: str) -> set[str]:
        cleaned = re.sub(r"[^a-z0-9\s]", "", text.lower())
        return {w for w in cleaned.split() if len(w) > 3}

    subject_words = words(subject)
    body_words = words(message.body_text)
    return len(subject_words & body_words)


def _conversation_key(message: GraphMessage) -> str | None:
    return message.conversation_id


def select_history(
    candidates: list[GraphMessage],
    *,
    subject: str,
    settings: Settings,
    current_conversation_id: str | None,
    current_message_id: str | None,
) -> list[EmailContext]:
    """Order by conversation match, then relevance, then recency; cap both count and size."""
    if not candidates:
        return []

    def rank(message: GraphMessage) -> tuple[int, int, str]:
        same_conversation = int(
            current_conversation_id is not None
            and _conversation_key(message) == current_conversation_id
        )
        return (same_conversation, _keyword_score(message, subject), message.received_at.isoformat())

    # Exclude the message the user is already reading: it must not be duplicated
    # into its own reply context.
    pool = [m for m in candidates if m.id != current_message_id]
    pool.sort(key=rank, reverse=True)

    selected: list[EmailContext] = []
    total_chars = 0
    for message in pool[: settings.max_history_messages]:
        body = clean_email_body(message.body_text, max_chars=settings.max_history_chars)
        remaining = settings.max_history_chars - total_chars
        if remaining <= 200:
            break
        if len(body) > remaining:
            body = truncate(body, remaining)
        total_chars += len(body)
        selected.append(
            EmailContext(
                subject=message.subject,
                sender=Sender(name=message.from_name, address=message.from_address),
                body_text=body,
                received_at=message.received_at,
                message_id=message.id,
            )
        )
    return selected


def format_history(history: list[EmailContext]) -> str:
    """Render history as compact, clearly-delimited blocks for the prompt."""
    if not history:
        return ""
    blocks = []
    for index, item in enumerate(history, start=1):
        blocks.append(
            f"[History {index}] From: {item.sender.name or item.sender.address} "
            f"<{item.sender.address}>\nSubject: {item.subject}\n{item.body_text}"
        )
    return "\n\n".join(blocks)
