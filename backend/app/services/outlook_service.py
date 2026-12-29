"""Microsoft Graph access for mail reading and related-history lookups (read-only).

Supports either a custom Graph GET URL (`GRAPH_MESSAGES_URL`) or standard
`/me/mailFolders/{folder}/messages` endpoints using `GRAPH_ACCESS_TOKEN`.
Tokens are never logged and never returned in API responses.
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import quote

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class GraphMessage:
    id: str
    subject: str
    from_name: str
    from_address: str
    received_at: datetime
    body_text: str
    conversation_id: str | None


class _HTMLTextExtractor(HTMLParser):
    """Lightweight stdlib HTML-to-text extractor (strips script/style blocks)."""

    _SKIP_TAGS = {"script", "style", "head"}
    _BLOCK_TAGS = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4"}

    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self._parts: list[str] = []

    def handle_starttag(self, tag: str, attrs) -> None:
        tag = tag.lower()
        if tag in self._SKIP_TAGS:
            self._skip_depth += 1
        elif tag in self._BLOCK_TAGS and self._skip_depth == 0:
            self._parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in self._SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
        elif tag in self._BLOCK_TAGS and self._skip_depth == 0:
            self._parts.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0:
            self._parts.append(data)

    def get_text(self) -> str:
        raw = "".join(self._parts)
        return re.sub(r"\n{3,}", "\n\n", raw).strip()


def html_to_text(html: str) -> str:
    parser = _HTMLTextExtractor()
    try:
        parser.feed(html)
        return parser.get_text()
    except Exception:
        return re.sub(r"<[^>]+>", " ", html).strip()


_FOLDER_MAP = {
    "inbox": "inbox",
    "sentitems": "sentitems",
    "drafts": "drafts",
    "deleteditems": "deleteditems",
    "junkemail": "junkemail",
    "archive": "archive",
}

SELECT_FIELDS = (
    "id,subject,conversationId,from,toRecipients,ccRecipients,"
    "receivedDateTime,body,bodyPreview,isRead,hasAttachments,flag,inferenceClassification"
)


def _parse_datetime(raw: str | None) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return datetime.now(timezone.utc)


def _body_parts(body_obj: dict | None, preview: str) -> tuple[str, str | None]:
    if not body_obj:
        return preview, None
    content = body_obj.get("content") or ""
    content_type = (body_obj.get("contentType") or "text").lower()
    if content_type == "html" and content:
        return html_to_text(content), content
    return content or preview, None


def _parse_message(payload: dict) -> GraphMessage:
    sender = (payload.get("from") or payload.get("sender") or {}).get("emailAddress") or {}
    body_text, _ = _body_parts(payload.get("body"), payload.get("bodyPreview") or "")
    return GraphMessage(
        id=payload.get("id") or "",
        subject=payload.get("subject") or "",
        from_name=sender.get("name") or "",
        from_address=sender.get("address") or "",
        received_at=_parse_datetime(payload.get("receivedDateTime")),
        body_text=body_text,
        conversation_id=payload.get("conversationId"),
    )


def _recipient_list(items: list | None) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    for entry in items or []:
        addr = (entry or {}).get("emailAddress") or {}
        out.append({"name": addr.get("name") or "", "address": addr.get("address") or ""})
    return out


def _group_label(dt: datetime) -> str:
    now = datetime.now(timezone.utc)
    local_dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    delta_days = (now.date() - local_dt.date()).days
    if delta_days <= 0:
        return "Today"
    if delta_days <= 7:
        return "Last Week"
    return "Older"


def _serialize_message(payload: dict, folder: str, user_domain: str | None = None) -> dict:
    sender = (payload.get("from") or payload.get("sender") or {}).get("emailAddress") or {}
    from_address = sender.get("address") or ""
    from_name = sender.get("name") or from_address or "Unknown"
    preview = payload.get("bodyPreview") or ""
    body_text, body_html = _body_parts(payload.get("body"), preview)
    received = _parse_datetime(payload.get("receivedDateTime"))
    flag_status = ((payload.get("flag") or {}).get("flagStatus") or "").lower()
    is_external = False
    if user_domain and "@" in from_address:
        is_external = from_address.split("@", 1)[1].lower() != user_domain.lower()

    return {
        "id": payload.get("id") or "",
        "folder": folder,
        "subject": payload.get("subject") or "(No subject)",
        "from_name": from_name,
        "from_address": from_address,
        "to_recipients": _recipient_list(payload.get("toRecipients")),
        "cc_recipients": _recipient_list(payload.get("ccRecipients")),
        "received_at": received.isoformat(),
        "body_preview": preview or body_text[:160],
        "body_text": body_text,
        "body_html": body_html,
        "conversation_id": payload.get("conversationId"),
        "is_read": bool(payload.get("isRead", True)),
        "has_attachments": bool(payload.get("hasAttachments", False)),
        "attachments": [],
        "is_flagged": flag_status == "flagged",
        "is_pinned": False,
        "inference_classification": (payload.get("inferenceClassification") or "focused").lower(),
        "is_external": is_external,
        "group": _group_label(received),
    }


async def fetch_user_profile(settings: Settings) -> dict[str, str] | None:
    """Best-effort fetch of /me profile. Returns None if scope does not allow it."""
    if not settings.graph_access_token:
        return None
    url = f"{settings.graph_base_url}/me"
    params = {"$select": "displayName,mail,userPrincipalName"}
    headers = {"Authorization": f"Bearer {settings.graph_access_token}"}
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code != 200:
                return None
            data = resp.json()
            email = data.get("mail") or data.get("userPrincipalName") or ""
            return {
                "display_name": data.get("displayName") or email or "Outlook User",
                "email": email,
            }
    except httpx.HTTPError:
        return None


async def fetch_messages_list(
    settings: Settings,
    *,
    folder: str = "inbox",
    top: int = 25,
    search: str | None = None,
) -> tuple[list[dict], dict[str, str] | None, str | None]:
    """Fetch messages from Microsoft Graph using either the custom GET URL or folder URL.

    Returns (messages, profile, error_message).
    """
    if not settings.graph_access_token:
        return [], None, "No Microsoft Graph access token configured."

    folder_key = _FOLDER_MAP.get(folder.lower(), "inbox")
    headers = {"Authorization": f"Bearer {settings.graph_access_token}"}
    params: dict[str, object] | None = None

    if settings.graph_messages_url and folder_key == "inbox" and not search:
        # Honor the exact GET URL provided by the user (preserving its query params).
        url = settings.graph_messages_url
    else:
        url = f"{settings.graph_base_url}/me/mailFolders/{folder_key}/messages"
        params = {
            "$select": SELECT_FIELDS,
            "$top": max(1, min(top, 50)),
            "$orderby": "receivedDateTime desc",
        }
        if search:
            params["$search"] = f'"{search.strip()}"'
            params.pop("$orderby", None)
            headers["ConsistencyLevel"] = "eventual"

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, params=params, headers=headers)
    except httpx.HTTPError as exc:
        logger.warning("Graph messages fetch network error: %s", exc.__class__.__name__)
        return [], None, "Could not reach Microsoft Graph. Check your network and GET URL."

    if resp.status_code == 401:
        return [], None, "Microsoft Graph access token is invalid or expired (401). Paste a fresh token."
    if resp.status_code == 403:
        return [], None, "Access denied by Microsoft Graph (403). Verify the token has Mail.Read permission."
    if resp.status_code >= 400:
        return [], None, f"Microsoft Graph returned HTTP {resp.status_code}. Check the GET URL and token."

    try:
        data = resp.json()
    except ValueError:
        return [], None, "Microsoft Graph returned a non-JSON response."

    profile = await fetch_user_profile(settings)
    user_domain = None
    if profile and "@" in (profile.get("email") or ""):
        user_domain = profile["email"].split("@", 1)[1]

    if isinstance(data, dict) and isinstance(data.get("value"), list):
        raw_items = data["value"]
    elif isinstance(data, dict) and ("subject" in data or "id" in data):
        # Support single-message GET URLs directly.
        raw_items = [data]
    else:
        return [], profile, "Unexpected Microsoft Graph JSON shape (expected 'value' list or message object)."

    messages = [_serialize_message(item, folder_key, user_domain=user_domain) for item in raw_items if isinstance(item, dict)]

    # Apply simple client-side search when a custom GET URL is used.
    if search and settings.graph_messages_url:
        q = search.strip().lower()
        messages = [
            m for m in messages
            if q in m["subject"].lower()
            or q in m["from_name"].lower()
            or q in m["from_address"].lower()
            or q in m["body_preview"].lower()
        ]

    return messages[: max(1, min(top, 50))], profile, None


async def fetch_related_messages(
    settings: Settings,
    *,
    conversation_id: str | None,
    subject: str,
    limit: int,
) -> list[GraphMessage]:
    """Fetch up to `limit` messages in the same conversation for AI reply context."""
    if not settings.graph_access_token:
        logger.info("No Graph token configured; skipping history fetch.")
        return []

    url = f"{settings.graph_base_url}/me/messages"
    params: dict[str, object] = {
        "$select": "id,subject,conversationId,from,receivedDateTime,body,bodyPreview",
        "$top": limit + 1,
    }
    if conversation_id:
        escaped = conversation_id.replace("'", "''")
        # Omit $orderby with $filter=conversationId to avoid Graph InefficientFilter 400s.
        params["$filter"] = f"conversationId eq '{escaped}'"
    else:
        params["$filter"] = "receivedDateTime ge 2024-01-01T00:00:00Z"
        params["$orderby"] = "receivedDateTime desc"

    headers = {"Authorization": f"Bearer {settings.graph_access_token}"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, params=params, headers=headers)
            response.raise_for_status()
            data = response.json()
    except httpx.HTTPError as exc:
        # History is optional for the POC; a failure must not break the reply.
        logger.warning("Graph history fetch failed: %s", exc.__class__.__name__)
        return []

    messages = [_parse_message(m) for m in data.get("value", [])]
    messages.sort(key=lambda m: m.received_at, reverse=True)
    return messages[: limit + 1]


async def send_reply_message(
    settings: Settings,
    *,
    message_id: str,
    comment: str,
    mode: str = "reply",
    to_addresses: list[str] | None = None,
) -> tuple[bool, int, str | None]:
    """Send a reply, reply-all, or forward via Microsoft Graph.

    Requires a Graph access token with Mail.Send permission.
    Returns (ok, http_status, error_message).
    """
    if not settings.graph_access_token:
        return False, 400, "No Microsoft Graph access token is configured."

    action_map = {
        "reply": "reply",
        "reply_all": "replyAll",
        "forward": "forward",
    }
    action = action_map.get(mode)
    if not action:
        return False, 400, "Invalid reply mode."

    encoded_id = quote(message_id, safe="")
    url = f"{settings.graph_base_url}/me/messages/{encoded_id}/{action}"
    payload: dict[str, object] = {"comment": comment}
    if mode == "forward":
        cleaned = [addr.strip() for addr in (to_addresses or []) if addr.strip()]
        if not cleaned:
            return False, 400, "Enter at least one recipient email address to forward."
        payload["toRecipients"] = [{"emailAddress": {"address": addr}} for addr in cleaned]

    headers = {
        "Authorization": f"Bearer {settings.graph_access_token}",
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
    except httpx.HTTPError as exc:
        logger.warning("Graph %s network error: %s", action, exc.__class__.__name__)
        return False, 502, "Could not reach Microsoft Graph to send the reply."

    if resp.status_code in (200, 202, 204):
        return True, resp.status_code, None
    if resp.status_code == 401:
        return False, 401, "Microsoft Graph access token is invalid or expired (401). Paste a fresh token."
    if resp.status_code == 403:
        return (
            False,
            403,
            "Your Graph token does not have Mail.Send permission (403). Add Mail.Send scope to send directly, or use Copy Reply to send manually in Outlook.",
        )
    if resp.status_code == 404:
        return False, 404, "This email was not found in Microsoft Graph (404). Sync and try again."
    return False, resp.status_code, f"Microsoft Graph returned HTTP {resp.status_code} while sending the reply."


async def send_new_message(
    settings: Settings,
    *,
    subject: str,
    body: str,
    to_addresses: list[str],
    cc_addresses: list[str] | None = None,
    bcc_addresses: list[str] | None = None,
) -> tuple[bool, int, str | None]:
    """Send a new email via Microsoft Graph POST /me/sendMail.

    Requires a Graph access token with Mail.Send permission.
    Returns (ok, http_status, error_message).
    """
    if not settings.graph_access_token:
        return False, 400, "No Microsoft Graph access token is configured."

    def _to_recipients(addrs: list[str] | None) -> list[dict]:
        return [
            {"emailAddress": {"address": a.strip()}}
            for a in (addrs or [])
            if a and a.strip()
        ]

    to_list = _to_recipients(to_addresses)
    if not to_list:
        return False, 400, "Enter at least one recipient in the To field."

    message: dict[str, object] = {
        "subject": subject,
        "body": {"contentType": "Text", "content": body},
        "toRecipients": to_list,
    }
    cc_list = _to_recipients(cc_addresses)
    bcc_list = _to_recipients(bcc_addresses)
    if cc_list:
        message["ccRecipients"] = cc_list
    if bcc_list:
        message["bccRecipients"] = bcc_list

    url = f"{settings.graph_base_url}/me/sendMail"
    headers = {
        "Authorization": f"Bearer {settings.graph_access_token}",
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                url,
                json={"message": message, "saveToSentItems": True},
                headers=headers,
            )
    except httpx.HTTPError as exc:
        logger.warning("Graph sendMail network error: %s", exc.__class__.__name__)
        return False, 502, "Could not reach Microsoft Graph to send the email."

    if resp.status_code in (200, 202, 204):
        return True, resp.status_code, None
    if resp.status_code == 401:
        return False, 401, "Microsoft Graph access token is invalid or expired (401). Paste a fresh token."
    if resp.status_code == 403:
        return (
            False,
            403,
            "Your Graph token does not have Mail.Send permission (403). Add Mail.Send scope to send directly.",
        )
    return False, resp.status_code, f"Microsoft Graph returned HTTP {resp.status_code} while sending the email."
