"""FastAPI application entrypoint.

Thin by design: middleware/router registration only. All business logic lives in
services/, and all error mapping lives in core/exceptions.py.
"""
from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.core.exceptions import AppError
from app.routers import ai, outlook, rag

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("outlook_ai_assistant")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Outlook AI Assistant API", version="0.1.0")

    # Narrow CORS: the add-in is served from its own origin in dev; production
    # should be restricted to the official add-in host/URL.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(AppError)
    async def _app_error_handler(request: Request, exc: AppError):
        # Log the code only: no tokens, no message bodies.
        logger.warning("App error %s: %s", exc.code, exc.message)
        return JSONResponse(
            status_code=exc.http_status,
            content={"error": {"code": exc.code, "message": exc.user_message}},
        )

    app.include_router(outlook.router)
    app.include_router(ai.router)
    app.include_router(rag.router)

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    return app


app = create_app()
