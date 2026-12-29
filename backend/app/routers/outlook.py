"""Outlook-related endpoints.

Supports fetching messages via Microsoft Graph (using a user-provided access
token and optional custom GET URL) and falls back to clearly-labelled sample
messages when no token is configured so the UI is immediately usable.
Tokens are never logged and never returned by any endpoint.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal
from urllib.parse import urlparse
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.config import (
    Settings,
    clear_runtime_graph_config,
    get_settings,
    set_runtime_graph_config,
)
from app.services.outlook_service import (
    fetch_folder_counts,
    fetch_messages_list,
    save_new_draft,
    save_reply_draft,
    send_new_message,
    send_reply_message,
)
from app.services.sample_data import SAMPLE_MESSAGES, SAMPLE_PROFILE

router = APIRouter(prefix="/api/outlook", tags=["outlook"])

# In-memory drafts saved during sample mode so Drafts list & badge work without Graph.
_SAMPLE_DRAFTS: list[dict] = []


class GraphConfigRequest(BaseModel):
    access_token: str | None = Field(default=None, max_length=16_000)
    messages_url: str | None = Field(default=None, max_length=2_000)


class ReplyRequest(BaseModel):
    message_id: str = Field(..., min_length=1, max_length=1_000)
    body: str = Field(..., min_length=1, max_length=50_000)
    mode: Literal["reply", "reply_all", "forward"] = "reply"
    to_addresses: list[str] = Field(default_factory=list)
    draft_id: str | None = Field(default=None, max_length=1_000)


class SendMailRequest(BaseModel):
    subject: str = Field(default="", max_length=500)
    body: str = Field(default="", max_length=50_000)
    to_addresses: list[str] = Field(default_factory=list)
    cc_addresses: list[str] = Field(default_factory=list)
    bcc_addresses: list[str] = Field(default_factory=list)
    draft_id: str | None = Field(default=None, max_length=1_000)


class SaveReplyDraftRequest(BaseModel):
    message_id: str = Field(..., min_length=1, max_length=1_000)
    body: str = Field(..., min_length=1, max_length=50_000)
    subject: str = Field(default="", max_length=500)
    to_address: str = Field(default="", max_length=320)
    to_name: str = Field(default="", max_length=200)
    mode: Literal["reply", "reply_all"] = "reply"
    draft_id: str | None = Field(default=None, max_length=1_000)


class SaveNewDraftRequest(BaseModel):
    subject: str = Field(default="", max_length=500)
    body: str = Field(default="", max_length=50_000)
    to_addresses: list[str] = Field(default_factory=list)
    cc_addresses: list[str] = Field(default_factory=list)
    bcc_addresses: list[str] = Field(default_factory=list)
    draft_id: str | None = Field(default=None, max_length=1_000)


def _status_payload(settings: Settings) -> dict:
    return {
        "graph_configured": bool(settings.graph_access_token),
        "graph_url_configured": bool(settings.graph_messages_url),
        "ai_configured": settings.ai_enabled,
        "ai_model_set": bool(settings.ai_model),
        "ai_model": settings.ai_model or None,
        "history_enabled": bool(settings.graph_access_token),
    }


@router.get("/status")
async def status(settings: Settings = Depends(get_settings)):
    """Connection/config status. Never returns tokens or secret values."""
    return _status_payload(settings)


@router.post("/config")
async def update_graph_config(payload: GraphConfigRequest):
    """Store temporary Graph token / GET URL in backend process memory only."""
    if payload.messages_url:
        parsed = urlparse(payload.messages_url.strip())
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise HTTPException(status_code=400, detail="GET URL must be a valid http(s) URL.")
        if parsed.netloc.lower() != "graph.microsoft.com":
            raise HTTPException(
                status_code=400,
                detail="Only graph.microsoft.com URLs are allowed for Microsoft Graph fetches.",
            )

    set_runtime_graph_config(
        access_token=payload.access_token,
        messages_url=payload.messages_url,
    )
    return _status_payload(get_settings())


@router.delete("/config")
async def reset_graph_config():
    """Clear temporary runtime Graph token / GET URL."""
    clear_runtime_graph_config()
    return _status_payload(get_settings())


@router.get("/messages")
async def list_messages(
    folder: str = Query(default="inbox"),
    top: int = Query(default=25, ge=1, le=50),
    search: str | None = Query(default=None),
    settings: Settings = Depends(get_settings),
):
    """Return mail messages from Microsoft Graph, or labelled sample data when unconfigured."""
    if not settings.graph_access_token:
        folder_key = folder.lower()
        if folder_key == "drafts":
            items = list(_SAMPLE_DRAFTS) + [m for m in SAMPLE_MESSAGES if m["folder"] == "drafts"]
        elif folder_key == "inbox":
            inbox_items = [m for m in SAMPLE_MESSAGES if m["folder"] == "inbox"]
            conv_ids = {m["conversation_id"] for m in inbox_items if m.get("conversation_id")}
            sent_matches = (
                [
                    m
                    for m in SAMPLE_MESSAGES
                    if m["folder"] == "sentitems" and m.get("conversation_id") in conv_ids
                ]
                if not search
                else []
            )
            items = inbox_items + sent_matches
        elif folder_key == "sentitems":
            items = [m for m in SAMPLE_MESSAGES if m["folder"] == "sentitems"]
        else:
            items = []
        if search:
            q = search.strip().lower()
            items = [
                m for m in items
                if q in m["subject"].lower()
                or q in m["from_name"].lower()
                or q in m["body_preview"].lower()
            ]
        return {
            "source": "sample",
            "profile": SAMPLE_PROFILE,
            "folder": folder_key,
            "error": None,
            "messages": items[:top],
        }

    messages, profile, err = await fetch_messages_list(
        settings,
        folder=folder,
        top=top,
        search=search,
    )
    if err:
        return {
            "source": "error",
            "profile": profile,
            "folder": folder.lower(),
            "error": err,
            "messages": [],
        }

    return {
        "source": "graph",
        "profile": profile,
        "folder": folder.lower(),
        "error": None,
        "messages": messages,
    }


@router.post("/reply")
async def reply_to_message(
    payload: ReplyRequest,
    settings: Settings = Depends(get_settings),
):
    """Send a reply, reply-all, or forward for an email via Microsoft Graph."""
    text = payload.body.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Reply message cannot be empty.")

    if payload.message_id.startswith("sample-"):
        raise HTTPException(
            status_code=400,
            detail="Sample emails cannot be sent. Connect a Microsoft Graph token with Mail.Send permission first.",
        )

    if not settings.graph_access_token:
        raise HTTPException(
            status_code=400,
            detail="No Microsoft Graph access token configured. Connect Graph first.",
        )

    ok, status_code, err = await send_reply_message(
        settings,
        message_id=payload.message_id,
        comment=text,
        mode=payload.mode,
        to_addresses=payload.to_addresses,
        draft_id=payload.draft_id,
    )
    if not ok:
        raise HTTPException(status_code=status_code if 400 <= status_code < 600 else 502, detail=err or "Could not send reply.")

    label = {"reply": "Reply", "reply_all": "Reply all", "forward": "Forward"}[payload.mode]
    return {"sent": True, "mode": payload.mode, "message": f"{label} sent via Microsoft Graph."}


@router.post("/send")
async def send_mail(
    payload: SendMailRequest,
    settings: Settings = Depends(get_settings),
):
    """Send a brand-new email via Microsoft Graph /me/sendMail."""
    if not settings.graph_access_token:
        raise HTTPException(
            status_code=400,
            detail="No Microsoft Graph access token configured. Connect Graph with Mail.Send permission first.",
        )

    ok, status_code, err = await send_new_message(
        settings,
        subject=payload.subject.strip(),
        body=payload.body,
        to_addresses=payload.to_addresses,
        cc_addresses=payload.cc_addresses,
        bcc_addresses=payload.bcc_addresses,
        draft_id=payload.draft_id,
    )
    if not ok:
        raise HTTPException(
            status_code=status_code if 400 <= status_code < 600 else 502,
            detail=err or "Could not send email.",
        )

    return {"sent": True, "message": "Email sent via Microsoft Graph."}


@router.get("/folders")
async def folder_counts(settings: Settings = Depends(get_settings)):
    """Return folder counts (total drafts count + unread inbox count)."""
    if not settings.graph_access_token:
        sample_drafts = len(_SAMPLE_DRAFTS) + sum(1 for m in SAMPLE_MESSAGES if m["folder"] == "drafts")
        sample_unread = sum(1 for m in SAMPLE_MESSAGES if m["folder"] == "inbox" and not m.get("is_read", True))
        return {"source": "sample", "counts": {"drafts": sample_drafts, "inbox": sample_unread}}

    counts = await fetch_folder_counts(settings)
    return {"source": "graph", "counts": counts}


def _upsert_sample_draft(
    *,
    draft_id: str | None,
    subject: str,
    body: str,
    to_recipients: list[dict[str, str]],
    cc_recipients: list[dict[str, str]] | None = None,
) -> dict:
    now_iso = datetime.now(timezone.utc).isoformat()
    target = next((d for d in _SAMPLE_DRAFTS if d["id"] == draft_id), None) if draft_id else None
    if target is not None:
        target["subject"] = subject
        target["body_text"] = body
        target["body_preview"] = body[:160]
        target["to_recipients"] = to_recipients
        target["cc_recipients"] = cc_recipients or []
        target["received_at"] = now_iso
        return target

    new_id = f"sample-draft-{uuid4().hex[:8]}"
    entry = {
        "id": new_id,
        "folder": "drafts",
        "subject": subject or "(No subject)",
        "from_name": SAMPLE_PROFILE["display_name"],
        "from_address": SAMPLE_PROFILE["email"],
        "to_recipients": to_recipients,
        "cc_recipients": cc_recipients or [],
        "received_at": now_iso,
        "body_preview": body[:160],
        "body_text": body,
        "body_html": None,
        "conversation_id": None,
        "is_read": True,
        "has_attachments": False,
        "attachments": [],
        "is_flagged": False,
        "is_pinned": False,
        "inference_classification": "focused",
        "is_external": False,
        "group": "Today",
    }
    _SAMPLE_DRAFTS.insert(0, entry)
    return entry


@router.post("/drafts/reply")
async def create_or_update_reply_draft(
    payload: SaveReplyDraftRequest,
    settings: Settings = Depends(get_settings),
):
    """Save a generated reply draft in Outlook Drafts (or in-memory sample Drafts)."""
    text = payload.body.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Draft body cannot be empty.")

    if not settings.graph_access_token or payload.message_id.startswith("sample-"):
        subj = payload.subject if payload.subject.lower().startswith("re:") else f"Re: {payload.subject}".strip()
        to_rec = [{"name": payload.to_name or payload.to_address, "address": payload.to_address}] if payload.to_address else []
        entry = _upsert_sample_draft(
            draft_id=payload.draft_id,
            subject=subj,
            body=text,
            to_recipients=to_rec,
        )
        return {
            "saved": True,
            "source": "sample",
            "draft_id": entry["id"],
            "message": "Saved to Drafts (sample mode).",
        }

    saved, status_code, err = await save_reply_draft(
        settings,
        message_id=payload.message_id,
        comment=text,
        mode=payload.mode,
        draft_id=payload.draft_id,
    )
    if not saved:
        raise HTTPException(
            status_code=status_code if 400 <= status_code < 600 else 502,
            detail=err or "Could not save draft.",
        )

    return {
        "saved": True,
        "source": "graph",
        "draft_id": saved.get("id"),
        "message": "Saved to Outlook Drafts.",
    }


@router.post("/drafts/new")
async def create_or_update_new_draft(
    payload: SaveNewDraftRequest,
    settings: Settings = Depends(get_settings),
):
    """Save a new email draft in Outlook Drafts (or in-memory sample Drafts)."""
    if not settings.graph_access_token:
        to_rec = [{"name": a, "address": a} for a in payload.to_addresses if a.strip()]
        cc_rec = [{"name": a, "address": a} for a in payload.cc_addresses if a.strip()]
        entry = _upsert_sample_draft(
            draft_id=payload.draft_id,
            subject=payload.subject.strip() or "(No subject)",
            body=payload.body,
            to_recipients=to_rec,
            cc_recipients=cc_rec,
        )
        return {
            "saved": True,
            "source": "sample",
            "draft_id": entry["id"],
            "message": "Saved to Drafts (sample mode).",
        }

    saved, status_code, err = await save_new_draft(
        settings,
        subject=payload.subject.strip(),
        body=payload.body,
        to_addresses=payload.to_addresses,
        cc_addresses=payload.cc_addresses,
        bcc_addresses=payload.bcc_addresses,
        draft_id=payload.draft_id,
    )
    if not saved:
        raise HTTPException(
            status_code=status_code if 400 <= status_code < 600 else 502,
            detail=err or "Could not save draft.",
        )

    return {
        "saved": True,
        "source": "graph",
        "draft_id": saved.get("id"),
        "message": "Saved to Outlook Drafts.",
    }
