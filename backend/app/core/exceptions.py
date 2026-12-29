"""Typed errors mapped to HTTP responses in one place.

Keeping this in one module means an upstream failure never becomes a 500 with a
raw provider body, and the add-in can show a specific message instead of a
generic "something went wrong".
"""
from __future__ import annotations

from dataclasses import dataclass


class AppError(Exception):
    """Base class for errors we can describe to the client."""

    code = "internal_error"
    http_status = 500
    user_message = "Something went wrong. Please try again."


@dataclass(frozen=True)
class ErrorInfo:
    code: str
    message: str
    user_message: str


class ConfigurationError(AppError):
    """Missing/invalid server configuration (e.g. AI endpoint not set)."""

    code = "ai_not_configured"
    http_status = 503

    def __init__(self, message: str = "AI endpoint is not configured.") -> None:
        super().__init__(message)


class UpstreamError(AppError):
    """The AI provider or Graph could not be reached or failed."""

    code = "upstream_error"
    http_status = 502

    def __init__(self, message: str = "The AI service is unavailable.") -> None:
        super().__init__(message)


class RateLimitedError(UpstreamError):
    """Upstream rate limit; the client should back off before retrying."""

    code = "rate_limited"
    http_status = 429

    def __init__(self, message: str = "Too many requests. Please wait a moment.") -> None:
        super().__init__(message)


class InvalidAIResponseError(UpstreamError):
    """Model output could not be parsed or failed schema validation."""

    code = "invalid_ai_response"
    http_status = 502

    def __init__(self, message: str = "The AI response was not valid.") -> None:
        super().__init__(message)


class InputTooLargeError(AppError):
    code = "input_too_large"
    http_status = 413

    def __init__(self, message: str = "Email content is too large to process.") -> None:
        super().__init__(message)


class EmailNotFoundError(AppError):
    code = "email_not_found"
    http_status = 404

    def __init__(self, message: str = "The requested email was not found.") -> None:
        super().__init__(message)
