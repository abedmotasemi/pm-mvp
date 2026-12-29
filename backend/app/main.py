import secrets
import re
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator

from backend.app.ai_client import (
    AIAuthError,
    AIConfigError,
    AIRequestError,
    OpenAIClient,
)
from backend.app.board_ops import BoardOperationError, apply_operations
from backend.app.storage import get_or_create_board, init_db, upsert_board

app = FastAPI(title="PM MVP Backend")

AUTH_USERNAME = "user"
AUTH_PASSWORD = "password"
SESSION_COOKIE = "pm_session"
SESSIONS: dict[str, str] = {}
openai_client = OpenAIClient()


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


class ChatHistoryMessage(BaseModel):
    role: str
    content: str


class ChatCardPayload(BaseModel):
    id: str
    title: str
    details: str


class ChatOperationPayload(BaseModel):
    type: str
    column_id: str | None = None
    card: ChatCardPayload | None = None
    card_id: str | None = None
    target_column_id: str | None = None
    target_index: int | None = None
    title: str | None = None
    details: str | None = None


class BoardChatRequest(BaseModel):
    question: str
    history: list[ChatHistoryMessage] = Field(default_factory=list)


class BoardChatResponse(BaseModel):
    assistant_message: str
    operations: list[ChatOperationPayload]
    board: dict


def _column_alias_map(board: dict) -> dict[str, str]:
    aliases: dict[str, str] = {}
    todo_id: str | None = None
    doing_id: str | None = None
    done_id: str | None = None

    for column in board.get("columns", []):
        column_id = column.get("id", "")
        title = str(column.get("title", "")).lower()
        aliases[column_id.lower()] = column_id
        aliases[title] = column_id

        if "to do" in title or "todo" in title or "backlog" in title:
            todo_id = column_id
        if "doing" in title or "in progress" in title or "progress" in title:
            doing_id = column_id
        if "done" in title or "complete" in title:
            done_id = column_id

    # Common PM terms.
    if todo_id:
        aliases["todo"] = todo_id
        aliases["to do"] = todo_id
        aliases["backlog"] = todo_id
    if doing_id:
        aliases["doing"] = doing_id
        aliases["in progress"] = doing_id
        aliases["progress"] = doing_id
    if done_id:
        aliases["done"] = done_id
        aliases["complete"] = done_id
        aliases["completed"] = done_id

    return aliases


def _find_target_column(question: str, board: dict) -> str | None:
    aliases = _column_alias_map(board)
    q = question.lower()

    # Prefer longest alias first to avoid partial matches.
    for alias in sorted(aliases.keys(), key=len, reverse=True):
        if alias and alias in q:
            return aliases[alias]
    return None


def _find_card_id_from_question(question: str, board: dict) -> str | None:
    q = question.lower()

    for card_id, card in board.get("cards", {}).items():
        title = str(card.get("title", "")).lower()
        if card_id.lower() in q or title in q:
            return card_id

    match = re.search(r"task\s+(\d+)", q)
    if match:
        token = match.group(1)
        for card_id, card in board.get("cards", {}).items():
            title = str(card.get("title", "")).lower()
            if card_id == token or token in title:
                return card_id

        # If user references ordinal style like "task 1", resolve by board order.
        try:
            ordinal = int(token)
            if ordinal >= 1:
                ordered: list[str] = []
                for column in board.get("columns", []):
                    ordered.extend(column.get("cardIds", []))
                unique_ordered = [cid for i, cid in enumerate(ordered) if cid in board.get("cards", {}) and cid not in ordered[:i]]
                if ordinal <= len(unique_ordered):
                    return unique_ordered[ordinal - 1]
        except ValueError:
            pass

    return None


def _extract_create_title(question: str) -> str:
    quoted = re.search(r'"([^"]+)"|\'([^\']+)\'', question)
    if quoted:
        return (quoted.group(1) or quoted.group(2) or "").strip()

    titled = re.search(r"titled\s+(.+)$", question, re.IGNORECASE)
    if titled:
        return titled.group(1).strip(" .")

    cleaned = re.sub(r"^(add|create|new)\s+(a\s+)?(card|task|todo)\s*", "", question, flags=re.IGNORECASE).strip(" .")
    return cleaned or "New task"


def _heuristic_operations(question: str, board: dict) -> list[dict]:
    q = question.lower()
    aliases = _column_alias_map(board)
    target_column_id = _find_target_column(question, board) or aliases.get("todo")
    card_id = _find_card_id_from_question(question, board)

    if "move" in q and card_id and target_column_id:
        return [{"type": "move", "card_id": card_id, "target_column_id": target_column_id}]

    if any(token in q for token in ["add", "create", "new"]):
        if not target_column_id and board.get("columns"):
            target_column_id = board["columns"][0].get("id")
        if not target_column_id:
            return []

        title = _extract_create_title(question)
        new_id = f"card-{secrets.token_hex(4)}"
        return [
            {
                "type": "create",
                "column_id": target_column_id,
                "card": {"id": new_id, "title": title, "details": ""},
            }
        ]

    if any(token in q for token in ["delete", "remove"]) and card_id:
        return [{"type": "delete", "card_id": card_id}]

    if any(token in q for token in ["rename", "retitle"]) and card_id:
        quoted = re.search(r'"([^"]+)"|\'([^\']+)\'', question)
        if quoted:
            new_title = (quoted.group(1) or quoted.group(2) or "").strip()
            if new_title:
                return [{"type": "edit", "card_id": card_id, "title": new_title}]

    return []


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


@app.get("/api/ai/connectivity")
def ai_connectivity(request: Request) -> dict:
    require_authenticated_user(request)

    try:
        result = openai_client.connectivity_test("2+2")
    except AIConfigError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except AIAuthError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except AIRequestError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return {"ok": True, **result}


@app.post("/api/ai/board-chat")
def ai_board_chat(request: Request, payload: BoardChatRequest) -> BoardChatResponse:
    username = require_authenticated_user(request)
    current_board = get_or_create_board(username)

    try:
        ai_result = openai_client.board_chat_response(
            board=current_board,
            question=payload.question,
            history=[message.model_dump() for message in payload.history],
        )
    except AIConfigError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except AIAuthError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except AIRequestError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    try:
        response_payload = BoardChatResponse(**ai_result, board=current_board)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Invalid structured AI response") from exc

    operations_dict = [operation.model_dump(exclude_none=True) for operation in response_payload.operations]

    try:
        updated_board = apply_operations(current_board, operations_dict)
    except BoardOperationError as exc:
        fallback_ops = _heuristic_operations(payload.question, current_board)
        if not fallback_ops:
            return BoardChatResponse(
                assistant_message=(
                    "I could not safely translate that request into a valid board change. "
                    "Please try a direct action like: add card \"Title\" to todo, move <card> to done, rename <card>."
                ),
                operations=[],
                board=current_board,
            )

        try:
            updated_board = apply_operations(current_board, fallback_ops)
            operations_dict = fallback_ops
            response_payload = BoardChatResponse(
                assistant_message="Applied your request with fallback parsing because the model returned invalid operations.",
                operations=[ChatOperationPayload(**op) for op in fallback_ops],
                board=current_board,
            )
        except BoardOperationError as fallback_exc:
            return BoardChatResponse(
                assistant_message=(
                    "I understood the intent, but could not apply it safely to the current board state. "
                    f"Reason: {fallback_exc}"
                ),
                operations=[],
                board=current_board,
            )

    if operations_dict:
        saved_board = upsert_board(username, updated_board)
    else:
        saved_board = current_board

    return BoardChatResponse(
        assistant_message=response_payload.assistant_message,
        operations=response_payload.operations,
        board=saved_board,
    )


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
