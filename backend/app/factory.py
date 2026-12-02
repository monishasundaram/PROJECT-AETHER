import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.base import BaseHTTPMiddleware

from app.api import api_router
from app.api import health
from app.config import Settings
from app.database import init_db, make_engine, make_session_factory
from app.errors import ApiError, error_body

log = logging.getLogger("aether")


def _validation_details(exc: RequestValidationError) -> tuple[str, list[dict[str, str]]]:
    details: list[dict[str, str]] = []
    for err in exc.errors():
        path = ".".join(str(p) for p in err["loc"][1:])  # drop "body" / "header" / "path"
        message = str(err["msg"]).removeprefix("Value error, ")
        details.append({"path": path, "message": message})
    summary = "; ".join(f"{d['path']}: {d['message']}" if d["path"] else d["message"] for d in details[:3])
    return summary or "Invalid request.", details


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or Settings()
    engine = make_engine(cfg.database_url)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        if cfg.auto_create_tables:
            init_db(engine)
        yield
        engine.dispose()

    app = FastAPI(title="AETHER API", version=cfg.app_version, lifespan=lifespan)
    app.state.settings = cfg
    app.state.engine = engine
    app.state.session_factory = make_session_factory(engine)

    async def limit_body_size(request: Request, call_next: Any) -> Any:
        length = request.headers.get("content-length")
        if length is not None:
            try:
                too_big = int(length) > cfg.max_body_bytes
            except ValueError:
                too_big = True
            if too_big:
                return JSONResponse(
                    status_code=413, content=error_body("payload_too_large", "The request body is too large.")
                )
        return await call_next(request)

    # Added first so CORS (added next) wraps it and error responses still carry CORS headers.
    app.add_middleware(BaseHTTPMiddleware, dispatch=limit_body_size)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Device-Key"],
        max_age=600,
    )

    @app.exception_handler(ApiError)
    async def handle_api_error(_request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=error_body(exc.code, exc.message, exc.details))

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        message, details = _validation_details(exc)
        return JSONResponse(status_code=422, content=error_body("validation_error", message, details))

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=error_body("http_error", str(exc.detail)))

    @app.exception_handler(Exception)
    async def handle_unexpected(_request: Request, exc: Exception) -> JSONResponse:
        log.exception("Unhandled error", exc_info=exc)
        return JSONResponse(status_code=500, content=error_body("internal_error", "Something went wrong on the server."))

    app.include_router(health.router)
    app.include_router(api_router)
    return app