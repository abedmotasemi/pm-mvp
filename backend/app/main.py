import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.app.ai.client import AIError
from backend.app.api import ai, auth, boards, users
from backend.app.errors import AppError
from backend.app.storage.db import init_db

STATIC_DIR = Path(
    os.getenv("PM_STATIC_DIR", Path(__file__).resolve().parents[2] / "frontend_static")
)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
    return JSONResponse({"detail": str(exc)}, status_code=exc.status_code)


def handle_invalid_request(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Like FastAPI's own reply, but without echoing the input, which can hold a password."""
    detail = [{key: error[key] for key in ("type", "loc", "msg")} for error in exc.errors()]
    return JSONResponse({"detail": detail}, status_code=422)


app = FastAPI(title="PM Backend", lifespan=lifespan)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(boards.router)
app.include_router(ai.router)
app.add_exception_handler(AppError, handle_app_error)
app.add_exception_handler(RequestValidationError, handle_invalid_request)
app.add_exception_handler(AIError, ai.handle_ai_error)


@app.get("/api/health")
def api_health() -> dict[str, str]:
    return {"status": "ok"}


# Mounted last so that it does not hide the API. The build only exists in the Docker image.
if STATIC_DIR.exists():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="frontend")
else:

    @app.get("/", response_class=HTMLResponse)
    def root_fallback() -> str:
        return "<h1>Frontend build not found.</h1><p>Build frontend static assets first.</p>"
