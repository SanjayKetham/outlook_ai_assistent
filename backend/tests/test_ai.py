"""API contract tests: happy path with the labelled fallback, history opt-out,
and config errors surfacing as typed statuses."""
from __future__ import annotations


def test_summarize_returns_labelled_fallback(client, email_payload, settings):
    response = client.post("/api/ai/summarize", json=email_payload)
    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "fallback"
    assert body["summary"]["summary"]
    assert body["used_history"] is False  # no Graph token configured


def test_summarize_can_disable_history(client, email_payload):
    response = client.post(
        "/api/ai/summarize",
        json={**email_payload, "include_history": False},
    )
    assert response.status_code == 200
    assert response.json()["mode"] == "fallback"


def test_draft_reply_returns_labelled_fallback(client, email_payload):
    response = client.post("/api/ai/draft-reply", json={**email_payload, "include_history": False})
    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "fallback"
    assert body["draft"]["body"]
    assert body["notice"]


def test_unconfigured_ai_falls_back_with_explicit_notice(client, settings, email_payload):
    """Misconfigured AI must not look like a real model answer.

    The POC falls back so the add-in UI is still exercisable, but the response
    must say so in mode/notice so a demo or reviewer can't mistake it for AI.
    """
    from app.config import get_settings

    broken = settings.__class__(
        graph_access_token=None,
        ai_base_url="https://example.invalid/v1",
        ai_api_key="",
        ai_model="gpt-test",
    )
    previous = client.app.dependency_overrides.get(get_settings)
    client.app.dependency_overrides[get_settings] = lambda: broken
    try:
        response = client.post("/api/ai/summarize", json=email_payload)
        assert response.status_code == 200
        body = response.json()
        assert body["mode"] == "fallback"
        assert body["notice"]
    finally:
        if previous is not None:
            client.app.dependency_overrides[get_settings] = previous
        else:
            client.app.dependency_overrides.pop(get_settings, None)


def test_outlook_status_never_leaks_secrets(client):
    response = client.get("/api/outlook/status")
    assert response.status_code == 200
    assert "token" not in response.json()
