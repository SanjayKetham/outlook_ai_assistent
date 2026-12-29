"""Shared pytest setup: an app with disabled AI by default, plus a helper that
builds a valid email payload the way the add-in would send it."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.models.email import EmailContext, Sender


@pytest.fixture()
def settings() -> Settings:
    # Deterministic config for tests: no network, no credentials.
    return Settings(
        graph_access_token=None,
        ai_base_url=None,
        ai_api_key=None,
        ai_model="",
        cors_origins=("*",),
    )


@pytest.fixture()
def client(settings: Settings):
    # Override the FastAPI settings dependency so routes see deterministic test config.
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


@pytest.fixture()
def email_payload() -> dict:
    return {
        "email": {
            "subject": "Access request for project repo",
            "sender": {"name": "Jane Smith", "address": "jane.smith@contoso.com"},
            "body_text": (
                "Hi, I need access to the project repository by Friday so I can "
                "start testing. Please confirm. Thanks, Jane"
            ),
            "conversation_id": "conv-1",
            "message_id": "msg-1",
        }
    }
