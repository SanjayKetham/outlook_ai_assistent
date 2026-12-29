"""Clean and bound email content before it reaches a prompt or an API call.

Two jobs matter here: strip noise (quoted threads, signatures) so the model sees
the actual request, and enforce a hard character cap so a huge email cannot blow
up latency or cost.
"""
from __future__ import annotations

import re

from app.core.exceptions import InputTooLargeError

# Common Outlook signature/footer markers and quoted-history markers.
_SIGNATURE_MARKERS = (
    "-- \n--",
    "\n--",
    "Sent from my iPhone",
    "Sent from Gmail",
    "Regards,",
    "Best regards,",
    "Kind regards,",
    "Thanks,",
    "Cheers,",
)
_QUOTE_MARKERS = ("On ... wrote:", "-----Original Message-----", "From: ", "Sent: ", "To: ")

_WHITESPACE_RE = re.compile(r"[ \t\r\n]+\n")
_BLANK_LINES_RE = re.compile(r"\n{3,}")


def _first_marker(text: str, markers: tuple[str, ...]) -> int:
    """Index of the earliest marker, or -1 when none is present."""
    positions = [text.find(m) for m in markers if m in text]
    return min(p for p in positions if p != -1) if positions else -1


def strip_quoted_replies(body: str) -> str:
    """Cut the message at the first quoted-reply or forwarded-thread marker."""
    cut = _first_marker(body, _QUOTE_MARKERS)
    return body[:cut] if cut > 0 else body


def strip_signature(body: str) -> str:
    """Cut at a common signature delimiter; best-effort, not a guarantee."""
    cut = _first_marker(body, _SIGNATURE_MARKERS)
    return body[:cut] if cut > 0 else body


def clean_email_body(body: str, *, max_chars: int) -> str:
    """Normalize whitespace, drop quoted history/signature, enforce the cap.

    Raises InputTooLargeError when the *raw* body is far beyond the cap, so the
    caller can tell the user "this email is too big" instead of silently
    summarizing half of it.
    """
    if len(body) > max_chars * 4:
        raise InputTooLargeError(
            "This email is very large. Try a shorter thread or open a smaller message."
        )

    text = _BLANK_LINES_RE.sub("\n\n", body.replace("\r\n", "\n"))
    text = _WHITESPACE_RE.sub("\n", text).strip()

    # Quoted history first, then signature: order matches how Outlook builds mail.
    text = strip_quoted_replies(text)
    text = strip_signature(text)
    text = text.strip()

    if len(text) > max_chars:
        # Hard truncation on a line boundary to avoid splitting mid-word.
        truncated = text[:max_chars]
        cut = truncated.rfind("\n")
        # Prefer the last newline (avoids splitting a word) unless it sits too
        # early, in which case cut at the character boundary.
        text = (truncated[:cut] if cut > max_chars // 2 else truncated).strip()

    return text


def truncate(text: str, max_chars: int) -> str:
    """Generic cap for optional inputs like history."""
    if len(text) <= max_chars:
        return text
    cut = text[:max_chars].rfind("\n")
    return (text[:cut] if cut > max_chars // 2 else text[:max_chars]).strip()
