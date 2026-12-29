"""Structured AI outputs and the envelope returned to the add-in.

The add-in consumes these JSON contracts; the backend validates model output
against them before anything reaches the UI.
"""
from __future__ import annotations

from pydantic import BaseModel, Field


class SummaryResponse(BaseModel):
    summary: str = Field(min_length=1, max_length=1200)
    key_points: list[str] = Field(default_factory=list, max_length=10)
    action_items: list[str] = Field(default_factory=list, max_length=10)
    deadlines: list[str] = Field(default_factory=list, max_length=10)


class DraftReplyResponse(BaseModel):
    body: str = Field(min_length=1, max_length=8000)
    action_items: list[str] = Field(default_factory=list, max_length=10)


class ComposeResponse(BaseModel):
    subject: str = Field(default="", max_length=500)
    body: str = Field(min_length=1, max_length=8000)


class AIResult(BaseModel):
    """Wraps an AI answer with provenance so the UI can label fallbacks honestly."""

    mode: str = Field(..., description="ai when a model answered, fallback when not")
    provider: str = "unknown"
    used_history: bool = False
    summary: SummaryResponse | None = None
    draft: DraftReplyResponse | None = None
    compose: ComposeResponse | None = None
    notice: str | None = None
