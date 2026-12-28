import secrets
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, model_validator

from backend.app.storage import get_or_create_board, init_db, upsert_board

app = FastAPI(title="PM MVP Backend")

AUTH_USERNAME = "user"
AUTH_PASSWORD = "password"
SESSION_COOKIE = "pm_session"
SESSIONS: dict[str, str] = {}


class LoginRequest(BaseModel):
    username: str
    password: str


class CardPayload(BaseModel):
    id: str
    title: str
    details: str


class ColumnPayload(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class BoardPayload(BaseModel):
    columns: list[ColumnPayload]
    cards: dict[str, CardPayload]

    @model_validator(mode="after")
    def validate_references(self) -> "BoardPayload":
        card_ids = set(self.cards.keys())

        for key, card in self.cards.items():
            if card.id != key:
                raise ValueError(f"Card key {key} must match card.id")

        for column in self.columns:
            for card_id in column.cardIds:
                if card_id not in card_ids:
                    raise ValueError(f"Column {column.id} references unknown card {card_id}")

        return self


def get_session_user(request: Request) -> str | None:
    session_id = request.cookies.get(SESSION_COOKIE)
    if not session_id:
        return None
    return SESSIONS.get(session_id)


def require_authenticated_user(request: Request) -> str:
    username = get_session_user(request)
    if not username:
        raise HTTPException(status_code=401, detail="Authentication required")
    return username


@app.get("/api/health")
def api_health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/session")
def get_session(request: Request) -> dict[str, str | bool]:
    username = get_session_user(request)
    if not username:
        return {"authenticated": False}
    return {"authenticated": True, "username": username}


@app.get("/api/board")
def get_board(request: Request) -> dict:
    username = require_authenticated_user(request)
    return get_or_create_board(username)


@app.put("/api/board")
def put_board(request: Request, payload: BoardPayload) -> dict:
    username = require_authenticated_user(request)
    return upsert_board(username, payload.model_dump())


@app.post("/api/login")
def login(payload: LoginRequest, response: Response) -> dict[str, str | bool]:
    if payload.username != AUTH_USERNAME or payload.password != AUTH_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid username or password")

    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = payload.username
    response.set_cookie(
        key=SESSION_COOKIE,
        value=session_id,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=60 * 60 * 8,
        path="/",
    )
    return {"authenticated": True, "username": payload.username}


@app.post("/api/logout")
def logout(request: Request, response: Response) -> dict[str, bool]:
    session_id = request.cookies.get(SESSION_COOKIE)
    if session_id:
        SESSIONS.pop(session_id, None)
    response.delete_cookie(key=SESSION_COOKIE, path="/")
    return {"authenticated": False}


init_db()


static_dir = Path(__file__).resolve().parents[2] / "frontend_static"

if static_dir.exists():
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
else:
    @app.get("/", response_class=HTMLResponse)
    def root_fallback() -> str:
        return "<h1>Frontend build not found.</h1><p>Build frontend static assets first.</p>"
