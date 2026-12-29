"""Unit tests for the content cleaning rules and the history relevance order."""
from __future__ import annotations

from app.services.email_processor import clean_email_body, strip_quoted_replies, strip_signature


def test_strips_quoted_reply_and_signature():
    raw = (
        "Hi, please review the attached plan.\n"
        "Thanks,\nJane\n"
        "-----Original Message-----\n"
        "From: Boss\n"
        "Earlier discussion here.\n"
        "-- \n"
        "Sent from my iPhone"
    )
    cleaned = clean_email_body(raw, max_chars=5000)
    assert "please review" in cleaned
    assert "Original Message" not in cleaned
    assert "Sent from my iPhone" not in cleaned


def test_caps_length_on_line_boundary_when_possible():
    # Under the 4x guardrail so only the cap applies; newlines give a safe cut.
    body = "word\n" * 150  # 750 chars, cap 200
    cleaned = clean_email_body(body, max_chars=200)
    assert len(cleaned) <= 200
    assert cleaned.endswith("word")


def test_hard_cap_when_no_safe_line_boundary():
    # No newlines: truncation cuts on the character boundary, still within cap.
    cleaned = clean_email_body("word " * 100, max_chars=200)  # 500 chars
    assert len(cleaned) <= 200


def test_raises_on_extremely_large_body():
    huge = "x" * 100_000
    try:
        clean_email_body(huge, max_chars=20_000)
    except Exception as exc:  # noqa: BLE001 - assert the specific type
        from app.core.exceptions import InputTooLargeError

        assert isinstance(exc, InputTooLargeError)
    else:
        raise AssertionError("Expected InputTooLargeError")


def test_history_relevance_prefers_same_conversation():
    from datetime import datetime, timedelta, timezone

    from app.config import Settings
    from app.services.history_service import select_history
    from app.services.outlook_service import GraphMessage

    def make(mid, conversation, subject, body, hours_ago):
        return GraphMessage(
            id=mid,
            subject=subject,
            from_name="A",
            from_address="a@x.com",
            received_at=datetime.now(timezone.utc) - timedelta(hours=hours_ago),
            body_text=body,
            conversation_id=conversation,
        )

    # Cap is 2 so the irrelevant third message must be dropped, not just trimmed.
    settings = Settings(max_history_messages=2, max_history_chars=2000)
    same_conv_old = make("1", "conv-1", "Re: access", "access repo details please", 50)
    other_recent = make("2", "conv-2", "Lunch", "lunch tomorrow at noon", 1)
    relevant_other = make("3", "conv-3", "Re: access", "access repo details please", 2)

    selected = select_history(
        [other_recent, same_conv_old, relevant_other],
        subject="access repo",
        settings=settings,
        current_conversation_id="conv-1",
        current_message_id="msg-current",
    )
    ids = [m.message_id for m in selected]
    assert "1" in ids  # same conversation outranks relevance
    assert "3" in ids
    assert "2" not in ids  # irrelevant lunch dropped
