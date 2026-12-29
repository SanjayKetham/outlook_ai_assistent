"""Normalized email input shared by the API contract and the AI prompts."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class Sender(BaseModel):
    name: str = Field(default="", max_length=200)
    address: str = Field(default="", max_length=320)


class EmailContext(BaseModel):
    """What the add-in can read with Office.js.

    Deliberately free of message bodies beyond the current item: the POC sends
    content the user is looking at, never a mailbox dump.
    """

    subject: str = Field(default="", max_length=500)
    sender: Sender = Field(default_factory=Sender)
    body_text: str = Field(default="", max_length=200_000)
    received_at: datetime | None = None
    conversation_id: str | None = None
    message_id: str | None = None
