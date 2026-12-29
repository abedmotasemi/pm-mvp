import secrets
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, ValidationError, model_validator

from backend.app.ai_client import (
    AIAuthError,
    AIConfigError,
    AIRequestError,
    OpenAIClient,
)
from backend.app.board_ops import BoardOperationError, apply_operations
from backend.app.storage import (
    DEFAULT_BOARD,
    BoardConflictError,
    get_or_create_board,
    init_db,
    update_board,
)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


app = FastAPI(title="PM MVP Backend", lifespan=lifespan)

AUTH_USERNAME = "user"
AUTH_PASSWORD = "password"
SESSION_COOKIE = "pm_session"
SESSION_SECONDS = 60 * 60 * 8
# Session id -> (username, expiry time)
SESSIONS: dict[str, tuple[str, float]] = {}
COLUMN_IDS = [column["id"] for column in DEFAULT_BOARD["columns"]]
openai_client = OpenAIClient()


class LoginRequest(BaseModel):
    username: str
    password: str


class CardPayload(BaseModel):
    id: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    details: str = Field(max_length=5000)


class ColumnPayload(BaseModel):
    id: str
    title: str = Field(min_length=1, max_length=100)
    cardIds: list[str]


class BoardPayload(BaseModel):
    columns: list[ColumnPayload]
    cards: dict[str, CardPayload]

    @model_validator(mode="after")
    def validate_references(self) -> "BoardPayload":
        for key, card in self.cards.items():
            if card.id != key:
                raise ValueError(f"Card key {key} must match card.id")

        if [column.id for column in self.columns] != COLUMN_IDS:
            raise ValueError("Board must contain exactly the fixed columns, in order")

        placed_ids = [card_id for column in self.columns for card_id in column.cardIds]
        if sorted(placed_ids) != sorted(self.cards):
            raise ValueError("Every card must be in exactly one column")

        return self


class BoardUpdateRequest(BoardPayload):
    version: int


class ChatHistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatOperationPayload(BaseModel):
    type: str
    column_id: str | None = None
    card: CardPayload | None = None
    card_id: str | None = None
    target_column_id: str | None = None
    target_index: int | None = None
    title: str | None = None
    details: str | None = None


class BoardChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    history: list[ChatHistoryMessage] = Field(default_factory=list)


class AIReply(BaseModel):
    assistant_message: str
    operations: list[ChatOperationPayload]


class BoardChatResponse(AIReply):
    board: dict


def get_session_user(request: Request) -> str | None:
    session_id = request.cookies.get(SESSION_COOKIE, "")
    username, expires_at = SESSIONS.get(session_id, (None, 0))
    if expires_at <= time.time():
        SESSIONS.pop(session_id, None)
        return None
    return username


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
def put_board(request: Request, payload: BoardUpdateRequest) -> dict:
    username = require_authenticated_user(request)
    board = payload.model_dump(exclude={"version"})
    try:
        return update_board(username, lambda _: board, expected_version=payload.version)
    except BoardConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.get("/api/ai/connectivity")
def ai_connectivity(request: Request) -> dict:
    require_authenticated_user(request)

    try:
        result = openai_client.connectivity_test("2+2")
    except AIConfigError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except (AIAuthError, AIRequestError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return {"ok": True, **result}


def _apply_ai_operations(board: dict, operations: list[dict]) -> dict:
    return BoardPayload.model_validate(apply_operations(board, operations)).model_dump()


@app.post("/api/ai/board-chat")
def ai_board_chat(request: Request, payload: BoardChatRequest) -> BoardChatResponse:
    username = require_authenticated_user(request)

    try:
        ai_result = openai_client.board_chat_response(
            board=get_or_create_board(username),
            question=payload.question,
            history=[message.model_dump() for message in payload.history],
        )
    except AIConfigError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except (AIAuthError, AIRequestError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    try:
        reply = AIReply.model_validate(ai_result)
    except ValidationError as exc:
        raise HTTPException(status_code=502, detail="Invalid structured AI response") from exc

    board = None
    if reply.operations:
        operations = [op.model_dump(exclude_none=True) for op in reply.operations]
        try:
            # The board may have changed while the model was replying, so the
            # operations are applied to the current board, not the one it saw.
            board = update_board(
                username, lambda current: _apply_ai_operations(current, operations)
            )
        except (BoardOperationError, ValidationError):
            reply = AIReply(
                assistant_message=(
                    "I could not safely translate that request into a valid board change. "
                    "Please try naming the card and the column, for example: "
                    "move \"Card title\" to Done."
                ),
                operations=[],
            )

    return BoardChatResponse(
        assistant_message=reply.assistant_message,
        operations=reply.operations,
        board=board or get_or_create_board(username),
    )


@app.post("/api/login")
def login(payload: LoginRequest, response: Response) -> dict[str, str | bool]:
    if payload.username != AUTH_USERNAME or payload.password != AUTH_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid username or password")

    now = time.time()
    for session_id in [key for key, (_, expires_at) in SESSIONS.items() if expires_at <= now]:
        SESSIONS.pop(session_id, None)

    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = (payload.username, now + SESSION_SECONDS)
    response.set_cookie(
        key=SESSION_COOKIE,
        value=session_id,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=SESSION_SECONDS,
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


static_dir = Path(__file__).resolve().parents[2] / "frontend_static"

if static_dir.exists():
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
else:
    @app.get("/", response_class=HTMLResponse)
    def root_fallback() -> str:
        return "<h1>Frontend build not found.</h1><p>Build frontend static assets first.</p>"
