from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles

from backend.app.ai.client import AIError
from backend.app.api import ai, auth, board
from backend.app.storage import init_db

STATIC_DIR = Path(__file__).resolve().parents[2] / "frontend_static"


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


app = FastAPI(title="PM MVP Backend", lifespan=lifespan)
app.include_router(auth.router)
app.include_router(board.router)
app.include_router(ai.router)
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
