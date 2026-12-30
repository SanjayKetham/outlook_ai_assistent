"""AI provider boundary and output validation.

The POC needs exactly one provider shape (OpenAI-compatible chat completions) so
the add-in can run today. The interface is intentionally narrow: if the company
approves a different endpoint, only this file's base URL/model settings change,
or a small adapter is added here.
"""
from __future__ import annotations

import json
import logging
from dataclasses import dataclass

import httpx
from pydantic import ValidationError

from app.config import Settings
from app.core.exceptions import (
    ConfigurationError,
    InvalidAIResponseError,
    RateLimitedError,
    UpstreamError,
)
from app.models.ai_response import AIResult, ComposeResponse, DraftReplyResponse, SummaryResponse
from app.services.email_processor import truncate

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "You are an enterprise email assistant. You receive an email and return JSON "
    "only, with no markdown fences and no commentary. Be factual: do not invent "
    "dates, names, or commitments that are not in the email. If there is no "
    "deadline or action item, return an empty array."
)

SUMMARY_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string", "minLength": 1},
        "key_points": {"type": "array", "items": {"type": "string"}, "maxItems": 10},
        "action_items": {"type": "array", "items": {"type": "string"}, "maxItems": 10},
        "deadlines": {"type": "array", "items": {"type": "string"}, "maxItems": 10},
    },
    "required": ["summary", "key_points", "action_items", "deadlines"],
    "additionalProperties": False,
}

DRAFT_SCHEMA = {
    "type": "object",
    "properties": {
        "body": {"type": "string", "minLength": 1, "maxLength": 8000},
        "action_items": {"type": "array", "items": {"type": "string"}, "maxItems": 10},
    },
    "required": ["body", "action_items"],
    "additionalProperties": False,
}

COMPOSE_SCHEMA = {
    "type": "object",
    "properties": {
        "subject": {"type": "string", "minLength": 0, "maxLength": 500},
        "body": {"type": "string", "minLength": 1, "maxLength": 8000},
    },
    "required": ["subject", "body"],
    "additionalProperties": False,
}


@dataclass(frozen=True)
class _Provider:
    base_url: str
    api_key: str
    model: str
    timeout: float
    max_attempts: int


def _provider(settings: Settings) -> _Provider:
    if not settings.ai_enabled:
        raise ConfigurationError(
            "AI endpoint is not configured. Set AI_BASE_URL and AI_MODEL in the "
            "backend environment before using AI features."
        )
    base_url = settings.ai_base_url.rstrip("/")
    is_local = any(host in base_url for host in ("localhost", "127.0.0.1"))
    api_key = settings.ai_api_key or ("ollama" if is_local else "")
    if not api_key:
        raise ConfigurationError("AI_API_KEY is not configured.")
    return _Provider(
        base_url=base_url,
        api_key=api_key,
        model=settings.ai_model,
        timeout=settings.ai_timeout_seconds,
        max_attempts=max(1, settings.ai_max_attempts),
    )


def _messages_for(task: str, content: str) -> list[dict[str, str]]:
    task_prompt = {
        "summary": (
            "Summarize this email and return a JSON object with EXACTLY these keys: "
            '{"summary": "<2-3 sentence concise summary>", '
            '"key_points": ["<3-5 concrete facts>"], '
            '"action_items": ["<things the user must do>"], '
            '"deadlines": ["<dates or deadlines mentioned, or empty array>"]}. '
            "Do not rename keys or nest them."
        ),
        "rolling_summary": (
            "You are maintaining a COMPACT ROLLING SUMMARY across a large batch of emails. "
            "Merge the PREVIOUS SUMMARY (if provided) with the NEW EMAIL BATCH into ONE concise, "
            "updated JSON summary. Keep all still-relevant facts, action items, and deadlines without "
            "duplicating items or copying raw email bodies. "
            "Return a JSON object with EXACTLY these keys: "
            '{"summary": "<3-4 sentence updated overall summary>", '
            '"key_points": ["<up to 8 most important concrete facts>"], '
            '"action_items": ["<up to 8 pending actions>"], '
            '"deadlines": ["<dates or deadlines mentioned, or empty array>"]}. '
            "Do not rename keys or nest them."
        ),
        "rag_answer": (
            "Answer the user's question directly in 2-4 concise sentences using ONLY the "
            "retrieved email excerpts. Cite the relevant email subject(s). If the excerpts do not "
            "contain the answer, say so clearly.\n"
            "Example output:\n"
            '{"answer": "Per the November Invoice email, the updated invoice and attendance sheet were sent for processing.", '
            '"sources": ["Updated November & December Invoices"]}\n'
            'Return ONLY a JSON object with EXACTLY these keys: {"answer": "<text>", "sources": ["<subject>"]}.'
        ),
        "draft_reply": (
            "You are writing a REPLY email on behalf of the user (the recipient) back to the sender. "
            "RULES:\n"
            "1. Greet the sender using the name in 'GREET THIS PERSON IN YOUR REPLY'.\n"
            "2. Sign off using the name in 'YOUR NAME (SIGN OFF AS)'. Never sign with the sender's name.\n"
            "3. Directly ANSWER, ACKNOWLEDGE, or RESPOND to what the sender asked.\n"
            "4. NEVER copy, paraphrase, or repeat the incoming email's sentences as if you are asking them.\n"
            "5. Keep it concise, natural, and professional (3-5 sentences). Do not invent dates/commitments; "
            "use a neutral placeholder like [time] if needed.\n"
            "Example:\n"
            "Incoming from Alex: 'Can we start the Q1 report today and discuss tasks?'\n"
            "Good reply: '{\"body\": \"Hi Alex,\\n\\nThanks for reaching out. Yes, I\\'m available to start on the Q1 report today. "
            "Let\\'s connect at [time] to align on the initial tasks, requirements, and next steps.\\n\\nBest regards,\\n[Your Name]\", "
            "\"action_items\": [\"Confirm a meeting time with Alex\"]}'\n"
            "Return ONLY a JSON object with EXACTLY these keys: "
            '{"body": "<full reply email text>", '
            '"action_items": ["<follow-up actions the user must take>"]}.'
        ),
        "compose": (
            "Write a clear, professional new email based on the user's instruction. "
            "Sign off with the sender name if provided, otherwise '[Your Name]'. "
            "Return a JSON object with EXACTLY these keys: "
            '{"subject": "<concise subject line>", "body": "<full email body text>"}. '
            "Do not rename keys or nest them."
        ),
    }[task]
    return [
        {"role": "system", "content": f"{SYSTEM_PROMPT} {task_prompt}"},
        {"role": "user", "content": content},
    ]


def _chat_completion(
    provider: _Provider,
    messages: list[dict[str, str]],
    *,
    temperature: float = 0.2,
) -> str:
    """Call the provider and return the assistant's raw text.

    Retrying once on malformed output is deliberate: transient provider issues
    and minor formatting slips are common, and a second call is cheaper than a
    failed user action.
    """
    url = f"{provider.base_url}/chat/completions"
    payload = {
        "model": provider.model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": 450,
        "response_format": {"type": "json_object"},
    }
    headers = {"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"}

    last_error: Exception | None = None
    for attempt in range(provider.max_attempts):
        try:
            with httpx.Client(timeout=provider.timeout) as client:
                resp = client.post(url, json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            last_error = exc
            continue
        except httpx.HTTPError as exc:
            raise UpstreamError("Could not reach the AI service.") from exc

        if resp.status_code == 429:
            raise RateLimitedError()
        if resp.status_code >= 500:
            last_error = UpstreamError("The AI service returned an error.")
            continue
        if resp.status_code != 200:
            # 4xx is a config/auth problem, not a transient one; do not retry.
            raise UpstreamError(
                "The AI service rejected the request. Check the endpoint, model "
                "name, and API key configuration."
            )

        try:
            data = resp.json()
            text = data["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            last_error = UpstreamError("The AI service returned an unexpected payload.")
            continue
        if not isinstance(text, str) or not text.strip():
            last_error = InvalidAIResponseError()
            continue
        return text

    raise UpstreamError("The AI service did not respond correctly.") from last_error


def _strip_json_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def _parse_schema(raw: str, schema: dict) -> dict:
    try:
        parsed = json.loads(_strip_json_fences(raw))
    except json.JSONDecodeError as exc:
        raise InvalidAIResponseError("The AI returned text instead of JSON.") from exc
    try:
        # Minimal schema enforcement without a new dependency: required keys,
        # types, and max lengths come from the prompt contract plus these checks.
        if not isinstance(parsed, dict):
            raise InvalidAIResponseError("The AI response was not a JSON object.")
        for key, spec in schema["properties"].items():
            if key not in parsed:
                if spec.get("type") == "array":
                    parsed[key] = []
                elif spec.get("type") == "string" and spec.get("minLength", 0) == 0:
                    parsed[key] = ""
                else:
                    raise InvalidAIResponseError(f"The AI response is missing '{key}'.")
        for key in schema["required"]:
            if key not in parsed:
                raise InvalidAIResponseError(f"The AI response is missing '{key}'.")
        for key, spec in schema["properties"].items():
            value = parsed[key]
            if spec.get("type") == "string" and not isinstance(value, str):
                raise InvalidAIResponseError(f"'{key}' must be text.")
            if spec.get("type") == "array":
                if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
                    raise InvalidAIResponseError(f"'{key}' must be a list of strings.")
                if len(value) > spec.get("maxItems", len(value)):
                    raise InvalidAIResponseError(f"'{key}' has too many items.")
        return parsed
    except InvalidAIResponseError:
        raise
    except ValidationError as exc:  # pragma: no cover - defensive
        raise InvalidAIResponseError("The AI response failed validation.") from exc


async def _call(task: str, content: str, schema: dict, settings: Settings) -> dict:
    provider = _provider(settings)
    messages = _messages_for(task, content)

    # The provider call is synchronous HTTP; run it off the event loop so a slow
    # model does not block other requests on the same worker.
    import asyncio

    temp = 0.45 if task in ("draft_reply", "compose") else 0.2
    raw = await asyncio.to_thread(_chat_completion, provider, messages, temperature=temp)
    return _parse_schema(raw, schema)


async def summarize(content: str, settings: Settings) -> SummaryResponse:
    data = await _call("summary", content, SUMMARY_SCHEMA, settings)
    return SummaryResponse(**data)


async def draft_reply(content: str, settings: Settings) -> DraftReplyResponse:
    data = await _call("draft_reply", content, DRAFT_SCHEMA, settings)
    return DraftReplyResponse(**data)


async def compose_email(content: str, settings: Settings) -> ComposeResponse:
    data = await _call("compose", content, COMPOSE_SCHEMA, settings)
    return ComposeResponse(**data)


async def answer_with_rag(question: str, context_blocks: str, settings: Settings) -> dict:
    schema = {
        "type": "object",
        "properties": {
            "answer": {"type": "string", "minLength": 1},
            "sources": {"type": "array", "items": {"type": "string"}, "maxItems": 10},
        },
        "required": ["answer", "sources"],
        "additionalProperties": False,
    }
    content = f"RETRIEVED EMAIL EXCERPTS:\n{context_blocks}\n\nQUESTION: {question}"
    return await _call("rag_answer", content, schema, settings)


async def run_with_fallback(
    task: str,
    content: str,
    settings: Settings,
    fallback_factory,
) -> AIResult:
    """Run the AI call; on configuration/rate-limit/provider failure use a
    deterministic fallback so the add-in still demonstrates the workflow.

    The fallback is labelled explicitly (mode='fallback') so nobody mistakes it
    for model output in a demo or a review.
    """
    try:
        if task in ("summary", "rolling_summary"):
            data = await _call(task, content, SUMMARY_SCHEMA, settings)
            return AIResult(mode="ai", provider=settings.ai_model or "configured", summary=SummaryResponse(**data))
        if task == "compose":
            composed = await compose_email(content, settings)
            return AIResult(mode="ai", provider=settings.ai_model or "configured", compose=composed)
        data = await draft_reply(content, settings)
        return AIResult(mode="ai", provider=settings.ai_model or "configured", draft=data)
    except (ConfigurationError, RateLimitedError, UpstreamError, InvalidAIResponseError) as exc:
        # str(exc) carries the human-facing reason without leaking provider internals.
        logger.warning("AI unavailable (%s); using labelled fallback: %s", exc.code, str(exc))
        fallback = fallback_factory()
        if task in ("summary", "rolling_summary"):
            return AIResult(
                mode="fallback",
                summary=fallback,
                notice="AI was unavailable, so this is a rule-based fallback, not a model summary.",
            )
        if task == "compose":
            return AIResult(
                mode="fallback",
                compose=fallback,
                notice="AI was unavailable, so this is a template fallback.",
            )
        return AIResult(mode="fallback", draft=fallback, notice="AI was unavailable, so this is a rule-based fallback.")
