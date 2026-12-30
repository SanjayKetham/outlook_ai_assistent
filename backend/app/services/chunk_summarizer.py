"""Hierarchical / rolling chunk-based email summarization.

Solves large threads and 100-1,000 email batches without overflowing the LLM's
context window:

  Batch 1 (<= chunk_size emails, <= chunk_max_chars) -> Running Summary 1
  Running Summary 1 + Batch 2                         -> Running Summary 2
  ...
  Final Running Summary                               -> SummaryResponse

Memory and prompt size stay strictly bounded on every single model call.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from app.config import Settings
from app.models.ai_response import SummaryResponse
from app.models.email import EmailContext
from app.services.ai_service import run_with_fallback
from app.services.email_processor import clean_email_body


@dataclass(frozen=True)
class EmailChunk:
    index: int
    email_count: int
    text: str


@dataclass(frozen=True)
class BatchSummaryStep:
    chunk: int
    email_count: int
    summary: str


@dataclass
class BatchSummaryResult:
    mode: str
    provider: str
    total_emails: int
    chunks_processed: int
    summary: SummaryResponse
    batch_summaries: list[BatchSummaryStep] = field(default_factory=list)
    notice: str | None = None


def _dedupe_cap(items: list[str], limit: int = 8) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        cleaned = item.strip()
        if not cleaned:
            continue
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            out.append(cleaned)
        if len(out) >= limit:
            break
    return out


def _format_email(email: EmailContext, *, max_body_chars: int) -> str:
    # Clean noise/signatures without truncating prematurely; split_emails_into_chunks handles chunking.
    body = clean_email_body(email.body_text or "", max_chars=max(max_body_chars, 50_000))
    sender = email.sender.name or email.sender.address or "Unknown"
    return f"From: {sender}\nSubject: {email.subject or '(No subject)'}\n{body}"


def split_text_into_chunks(text: str, *, max_chars: int) -> list[str]:
    """Split a single long text block on paragraph/line boundaries under `max_chars`."""
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: list[str] = []
    remaining = cleaned
    while remaining:
        if len(remaining) <= max_chars:
            chunks.append(remaining.strip())
            break
        window = remaining[:max_chars]
        cut = window.rfind("\n\n")
        if cut < max_chars // 2:
            cut = window.rfind("\n")
        if cut < max_chars // 2:
            cut = max_chars
        piece = remaining[:cut].strip()
        if piece:
            chunks.append(piece)
        remaining = remaining[cut:].strip()
    return chunks


def split_emails_into_chunks(
    emails: list[EmailContext],
    *,
    chunk_size: int = 5,
    chunk_max_chars: int = 6_000,
) -> list[EmailChunk]:
    """Pack emails into bounded chunks respecting BOTH `chunk_size` and `chunk_max_chars`."""
    if not emails:
        return []

    safe_size = max(1, chunk_size)
    safe_max = max(500, chunk_max_chars)
    per_email_cap = max(400, safe_max - 120)

    chunks: list[EmailChunk] = []
    current_parts: list[str] = []
    current_count = 0
    current_len = 0

    def _flush() -> None:
        nonlocal current_parts, current_count, current_len
        if current_parts:
            chunks.append(
                EmailChunk(
                    index=len(chunks) + 1,
                    email_count=current_count,
                    text="\n\n---\n\n".join(current_parts),
                )
            )
            current_parts = []
            current_count = 0
            current_len = 0

    for email in emails:
        formatted = _format_email(email, max_body_chars=per_email_cap)
        if len(formatted) > safe_max:
            # Oversized single message: split across chunks so nothing overflows.
            _flush()
            for part in split_text_into_chunks(formatted, max_chars=safe_max):
                chunks.append(
                    EmailChunk(index=len(chunks) + 1, email_count=1, text=part)
                )
            continue

        added_len = len(formatted) + (7 if current_parts else 0)
        if current_parts and (current_count >= safe_size or current_len + added_len > safe_max):
            _flush()

        current_parts.append(formatted)
        current_count += 1
        current_len += added_len

    _flush()
    return chunks


def _fallback_merge(previous: SummaryResponse | None, chunk_text: str) -> SummaryResponse:
    """Deterministic rolling merge used only when the AI endpoint is unavailable."""
    lines = [
        line.strip()
        for line in chunk_text.splitlines()
        if line.strip() and line.strip() != "---" and not line.startswith("From:")
    ]
    batch_headline = " ".join(lines[:2])[:260] if lines else "Email batch processed."
    keywords = ("action", "please", "confirm", "approve", "deadline", "urgent", "by ")
    batch_actions = [line[:160] for line in lines if any(k in line.lower() for k in keywords)][:4]
    batch_points = [line[:160] for line in lines if not line.startswith("Subject:")][:3]

    if previous is None:
        return SummaryResponse(
            summary=batch_headline,
            key_points=_dedupe_cap(batch_points),
            action_items=_dedupe_cap(batch_actions),
            deadlines=[],
        )

    merged_summary = f"{previous.summary} {batch_headline}".strip()
    if len(merged_summary) > 1000:
        merged_summary = merged_summary[-1000:].lstrip()

    return SummaryResponse(
        summary=merged_summary,
        key_points=_dedupe_cap(previous.key_points + batch_points),
        action_items=_dedupe_cap(previous.action_items + batch_actions),
        deadlines=_dedupe_cap(previous.deadlines),
    )


def _build_rolling_prompt(
    previous: SummaryResponse | None,
    chunk: EmailChunk,
    total_chunks: int,
) -> str:
    sections: list[str] = [f"BATCH {chunk.index} OF {total_chunks} ({chunk.email_count} email(s))"]
    if previous is not None:
        prev_lines = [
            f"Summary: {previous.summary}",
            f"Key points: {'; '.join(previous.key_points)}" if previous.key_points else "Key points: none",
            f"Action items: {'; '.join(previous.action_items)}" if previous.action_items else "Action items: none",
            f"Deadlines: {'; '.join(previous.deadlines)}" if previous.deadlines else "Deadlines: none",
        ]
        sections.append("PREVIOUS RUNNING SUMMARY:\n" + "\n".join(prev_lines))
    sections.append(f"NEW EMAIL BATCH:\n{chunk.text}")
    return "\n\n".join(sections)


async def summarize_emails_hierarchically(
    emails: list[EmailContext],
    settings: Settings,
    *,
    chunk_size: int | None = None,
    chunk_max_chars: int | None = None,
) -> BatchSummaryResult:
    """Summarize any number of emails incrementally with a compact rolling summary."""
    chunks = split_emails_into_chunks(
        emails,
        chunk_size=chunk_size or settings.chunk_batch_size,
        chunk_max_chars=chunk_max_chars or settings.chunk_max_chars,
    )
    if not chunks:
        return BatchSummaryResult(
            mode="fallback",
            provider="none",
            total_emails=0,
            chunks_processed=0,
            summary=SummaryResponse(
                summary="No emails were provided to summarize.",
                key_points=[],
                action_items=[],
                deadlines=[],
            ),
            batch_summaries=[],
            notice=None,
        )

    running: SummaryResponse | None = None
    steps: list[BatchSummaryStep] = []
    mode = "ai"
    provider = settings.ai_model or "configured"
    notice: str | None = None

    for chunk in chunks:
        prompt = _build_rolling_prompt(running, chunk, len(chunks))
        result = await run_with_fallback(
            "rolling_summary",
            prompt,
            settings,
            fallback_factory=lambda prev=running, txt=chunk.text: _fallback_merge(prev, txt),
        )
        running = result.summary or _fallback_merge(running, chunk.text)
        steps.append(
            BatchSummaryStep(
                chunk=chunk.index,
                email_count=chunk.email_count,
                summary=running.summary,
            )
        )
        if result.mode == "fallback":
            mode = "fallback"
            provider = "fallback"
            notice = result.notice or notice
        else:
            provider = result.provider

    assert running is not None
    return BatchSummaryResult(
        mode=mode,
        provider=provider,
        total_emails=len(emails),
        chunks_processed=len(chunks),
        summary=running,
        batch_summaries=steps,
        notice=notice,
    )
