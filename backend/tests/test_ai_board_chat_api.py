from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.ai.client import openai_client
from backend.app.main import app
from backend.app.sessions import SESSIONS
from backend.app.storage import reset_db_for_tests, set_db_path


client = TestClient(app)


@pytest.fixture(autouse=True)
def configure_test_db(tmp_path: Path) -> None:
    db_path = tmp_path / "test_db.sqlite3"
    set_db_path(db_path)
    reset_db_for_tests()
    SESSIONS.clear()


def _login() -> None:
    response = client.post(
        "/api/login",
        json={"username": "user", "password": "password"},
    )
    assert response.status_code == 200


def test_board_chat_requires_authentication() -> None:
    response = client.post("/api/ai/board-chat", json={"question": "hello", "history": []})
    assert response.status_code == 401


def test_board_chat_applies_operation_and_persists(monkeypatch: pytest.MonkeyPatch) -> None:
    _login()

    def fake_board_chat_response(**_: object) -> dict:
        return {
            "assistant_message": "Added a card",
            "operations": [
                {
                    "type": "create",
                    "column_id": "col-backlog",
                    "card": {
                        "id": "card-ai-1",
                        "title": "AI card",
                        "details": "Created by AI",
                    },
                }
            ],
        }

    monkeypatch.setattr(openai_client, "board_chat_response", fake_board_chat_response)

    response = client.post(
        "/api/ai/board-chat",
        json={"question": "add a card", "history": []},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["assistant_message"] == "Added a card"
    assert payload["board"]["cards"]["card-ai-1"]["title"] == "AI card"

    board_response = client.get("/api/board")
    assert board_response.status_code == 200
    board_payload = board_response.json()
    assert "card-ai-1" in board_payload["cards"]


@pytest.mark.parametrize("question", ["move unknown", "Don't delete card-2"])
def test_board_chat_rejects_invalid_operation_without_persisting(
    question: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _login()

    original_board = client.get("/api/board").json()

    def fake_board_chat_response(**_: object) -> dict:
        return {
            "assistant_message": "Trying invalid update",
            "operations": [
                {
                    "type": "move",
                    "card_id": "missing-card",
                    "target_column_id": "col-backlog",
                }
            ],
        }

    monkeypatch.setattr(openai_client, "board_chat_response", fake_board_chat_response)

    response = client.post(
        "/api/ai/board-chat",
        json={"question": question, "history": []},
    )
    assert response.status_code == 200
    payload = response.json()
    assert "could not safely translate" in payload["assistant_message"]
    assert payload["operations"] == []
    assert payload["board"] == original_board

    board_response = client.get("/api/board")
    assert board_response.status_code == 200
    assert board_response.json() == original_board


def test_board_chat_keeps_edits_made_while_the_model_replies(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _login()

    def fake_board_chat_response(**_: object) -> dict:
        board = client.get("/api/board").json()
        board["columns"][0]["title"] = "Edited meanwhile"
        assert client.put("/api/board", json=board).status_code == 200
        return {
            "assistant_message": "Moved",
            "operations": [
                {"type": "move", "card_id": "card-1", "target_column_id": "col-done"}
            ],
        }

    monkeypatch.setattr(openai_client, "board_chat_response", fake_board_chat_response)

    response = client.post("/api/ai/board-chat", json={"question": "Move card-1 to Done"})

    saved = client.get("/api/board").json()
    assert response.json()["board"] == saved
    assert saved["columns"][0]["title"] == "Edited meanwhile"
    assert "card-1" in saved["columns"][4]["cardIds"]


def test_board_chat_reports_an_unusable_model_reply(monkeypatch: pytest.MonkeyPatch) -> None:
    _login()
    monkeypatch.setattr(openai_client, "board_chat_response", lambda **_: {"operations": "none"})

    response = client.post("/api/ai/board-chat", json={"question": "Hi"})

    assert response.status_code == 502
    assert response.json() == {"detail": "Invalid structured AI response"}
