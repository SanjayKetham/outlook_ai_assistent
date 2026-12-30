"""Runtime configuration, read from the environment.

Everything that differs between machines (tokens, AI endpoint, limits) lives here.
Defaults exist only so local development runs without setup; real deployments must
supply their own values. Secrets are never logged and never committed.
"""
from __future__ import annotations

import os 
from dataclasses import dataclass, replace
from functools import lru_cache
from pathlib import Path

try:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)
except ImportError:
    pass


def _env(name: str, default: str | None = None) -> str | None:
    """Return a trimmed env var, or the default when it is missing/blank."""
    value = os.getenv(name, "").strip()
    return value or default


@dataclass(frozen=True)
class Settings:
    # Microsoft Graph (read-only mail fetch + optional related-history lookups).
    graph_base_url: str = "https://graph.microsoft.com/v1.0"
    graph_messages_url: str | None = None
    graph_access_token: str | None = None

    # OpenAI-compatible AI endpoint (works with Ollama at http://127.0.0.1:11434/v1).
    ai_base_url: str | None = None
    ai_api_key: str | None = None
    ai_model: str = ""
    ai_timeout_seconds: float = 90.0
    ai_max_attempts: int = 2  # one initial call + one retry on malformed output

    # Content budgets: keep prompts small, cheap and fast.
    max_input_chars: int = 20_000
    max_history_messages: int = 5
    max_history_chars: int = 8_000
    chunk_batch_size: int = 5
    chunk_max_chars: int = 6_000

    # Local Vector DB (FAISS) + Ollama embeddings (RAG).
    ollama_base_url: str = "http://127.0.0.1:11434"
    embedding_model: str = "nomic-embed-text"
    vector_db_dir: str = str(Path(__file__).resolve().parent.parent / "data" / "faiss_index")
    rag_top_k: int = 5
    rag_chunk_chars: int = 1_500

    # Browser origins allowed to call the API during development.
    cors_origins: tuple[str, ...] = ("http://localhost:5173", "http://localhost:3000")

    @property
    def ai_enabled(self) -> bool:
        """The AI endpoint is usable only when both URL and model are configured."""
        return bool(self.ai_base_url and self.ai_model)

    @classmethod
    def from_env(cls) -> "Settings":
        origins = tuple(
            o.strip()
            for o in _env("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
            if o.strip()
        )
        return cls(
            graph_base_url=(_env("GRAPH_BASE_URL", "https://graph.microsoft.com/v1.0") or "").rstrip("/"),
            graph_messages_url=_env("GRAPH_MESSAGES_URL"),
            graph_access_token=_env("GRAPH_ACCESS_TOKEN"),
            ai_base_url=_env("AI_BASE_URL"),
            ai_api_key=_env("AI_API_KEY"),
            ai_model=_env("AI_MODEL") or "",
            ai_timeout_seconds=float(_env("AI_TIMEOUT_SECONDS", "90")),
            ai_max_attempts=int(_env("AI_MAX_ATTEMPTS", "2")),
            max_input_chars=int(_env("MAX_INPUT_CHARS", "20000")),
            max_history_messages=int(_env("MAX_HISTORY_MESSAGES", "5")),
            max_history_chars=int(_env("MAX_HISTORY_CHARS", "8000")),
            chunk_batch_size=int(_env("CHUNK_BATCH_SIZE", "5")),
            chunk_max_chars=int(_env("CHUNK_MAX_CHARS", "6000")),
            ollama_base_url=(_env("OLLAMA_BASE_URL", "http://127.0.0.1:11434") or "").rstrip("/"),
            embedding_model=_env("EMBEDDING_MODEL", "nomic-embed-text") or "nomic-embed-text",
            vector_db_dir=_env(
                "VECTOR_DB_DIR",
                str(Path(__file__).resolve().parent.parent / "data" / "faiss_index"),
            )
            or str(Path(__file__).resolve().parent.parent / "data" / "faiss_index"),
            rag_top_k=int(_env("RAG_TOP_K", "5")),
            rag_chunk_chars=int(_env("RAG_CHUNK_CHARS", "1500")),
            cors_origins=origins,
        )


# In-memory runtime overrides set through the local UI settings dialog.
# Never persisted to disk and never echoed back by any API endpoint.
_RUNTIME_GRAPH_OVERRIDE: dict[str, str | None] = {}


def set_runtime_graph_config(
    *,
    access_token: str | None = None,
    messages_url: str | None = None,
) -> None:
    """Store temporary Graph credentials/URL in process memory only."""
    if access_token is not None:
        cleaned = access_token.strip()
        if cleaned.lower().startswith("bearer "):
            cleaned = cleaned[7:].strip()
        _RUNTIME_GRAPH_OVERRIDE["graph_access_token"] = cleaned or None
    if messages_url is not None:
        _RUNTIME_GRAPH_OVERRIDE["graph_messages_url"] = messages_url.strip() or None


def clear_runtime_graph_config() -> None:
    """Clear any in-memory Graph overrides."""
    _RUNTIME_GRAPH_OVERRIDE.clear()


@lru_cache(maxsize=1)
def _base_settings() -> Settings:
    return Settings.from_env()


def get_settings() -> Settings:
    """Settings object with optional in-memory Graph overrides applied."""
    base = _base_settings()
    if not _RUNTIME_GRAPH_OVERRIDE:
        return base
    return replace(
        base,
        graph_access_token=_RUNTIME_GRAPH_OVERRIDE.get("graph_access_token", base.graph_access_token),
        graph_messages_url=_RUNTIME_GRAPH_OVERRIDE.get("graph_messages_url", base.graph_messages_url),
    )
