"""Unit tests for the /api/outlook/reply endpoint (Graph send mocked)."""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

from app.config import Settings, get_settings


def test_reply_rejects_sample_email(client):
    res = client.post(
        "/api/outlook/reply",
        json={"message_id": "sample-1", "body": "Hello!", "mode": "reply"},
    )
    assert res.status_code == 400
    assert "Sample" in res.json()["detail"]


def test_reply_requires_graph_token(client):
    res = client.post(
        "/api/outlook/reply",
        json={"message_id": "graph-msg-1", "body": "Hello!", "mode": "reply"},
    )
    assert res.status_code == 400
    assert "Graph" in res.json()["detail"]


def test_reply_succeeds_with_mocked_graph(client):
    graph_settings = Settings(graph_access_token="fake-token")
    client.app.dependency_overrides[get_settings] = lambda: graph_settings

    with patch(
        "app.routers.outlook.send_reply_message",
        new=AsyncMock(return_value=(True, 202, None)),
    ) as mocked:
        res = client.post(
            "/api/outlook/reply",
            json={"message_id": "graph-msg-1", "body": "Thanks, noted!", "mode": "reply"},
        )
    assert res.status_code == 200
    assert res.json()["sent"] is True
    assert mocked.await_count == 1


def test_reply_surfaces_403_mail_send_permission(client):
    graph_settings = Settings(graph_access_token="fake-token")
    client.app.dependency_overrides[get_settings] = lambda: graph_settings

    with patch(
        "app.routers.outlook.send_reply_message",
        new=AsyncMock(
            return_value=(
                False,
                403,
                "Your Graph token does not have Mail.Send permission (403).",
            )
        ),
    ):
        res = client.post(
            "/api/outlook/reply",
            json={"message_id": "graph-msg-1", "body": "Hello", "mode": "reply_all"},
        )
    assert res.status_code == 403
    assert "Mail.Send" in res.json()["detail"]


def test_send_mail_requires_graph_token(client):
    res = client.post(
        "/api/outlook/send",
        json={"subject": "Hi", "body": "Body", "to_addresses": ["a@b.com"]},
    )
    assert res.status_code == 400
    assert "Graph" in res.json()["detail"]


def test_send_mail_succeeds_with_mocked_graph(client):
    graph_settings = Settings(graph_access_token="fake-token")
    client.app.dependency_overrides[get_settings] = lambda: graph_settings

    with patch(
        "app.routers.outlook.send_new_message",
        new=AsyncMock(return_value=(True, 202, None)),
    ) as mocked:
        res = client.post(
            "/api/outlook/send",
            json={
                "subject": "Weekly update",
                "body": "Here is the update.",
                "to_addresses": ["lead@company.com"],
                "cc_addresses": ["pm@company.com"],
            },
        )
    assert res.status_code == 200
    assert res.json()["sent"] is True
    assert mocked.await_count == 1


def test_compose_ai_returns_fallback_when_unconfigured(client):
    res = client.post(
        "/api/ai/compose",
        json={"prompt": "Request leave tomorrow", "to_addresses": ["hr@company.com"]},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "fallback"
    assert body["compose"]["body"]
    assert "subject" in body["compose"]
