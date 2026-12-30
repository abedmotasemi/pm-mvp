import pytest
from fastapi.testclient import TestClient

from backend.app.ai.client import openai_client


def _url(board: dict, path: str = "") -> str:
    return f"/api/boards/{board['id']}{path}"


def _reply(monkeypatch: pytest.MonkeyPatch, *operations: dict) -> list[dict]:
    """Make the model reply with these operations. Returns the requests it gets."""
    requests: list[dict] = []

    def fake(**request: object) -> dict:
        requests.append(request)
        return {"assistant_message": "Done", "operations": list(operations)}

    monkeypatch.setattr(openai_client, "board_chat_response", fake)
    return requests


def test_board_chat_applies_operations_and_persists(
    client: TestClient, board: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = {
        "id": "card-ai-1",
        "title": "AI card",
        "details": "Created by AI",
        "priority": "high",
        "due_date": "2027-01-31",
        "labels": ["ai"],
        "assignee": "user",
    }
    requests = _reply(
        monkeypatch,
        {"type": "create", "column_id": "col-backlog", "card": card},
        {"type": "edit", "card_id": "card-1", "priority": "low"},
    )

    response = client.post(_url(board, "/chat"), json={"question": "add a card"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["assistant_message"] == "Done"
    assert payload["board"] == client.get(_url(board)).json()
    assert payload["board"]["cards"]["card-ai-1"] == {**card, "checklist": []}
    assert payload["board"]["cards"]["card-1"]["priority"] == "low"
    assert requests[0]["board"]["members"][0]["username"] == "user"


@pytest.mark.parametrize(
    "operation",
    [
        {"type": "move", "card_id": "missing", "target_column_id": "col-backlog"},
        {"type": "edit", "card_id": "card-1", "due_date": "next week"},
        {"type": "edit", "card_id": "card-1", "assignee": "stranger"},
    ],
)
def test_board_chat_applies_nothing_if_one_operation_is_invalid(
    client: TestClient, board: dict, monkeypatch: pytest.MonkeyPatch, operation: dict
) -> None:
    _reply(monkeypatch, {"type": "delete", "card_id": "card-2"}, operation)

    response = client.post(_url(board, "/chat"), json={"question": "change it"})

    assert response.status_code == 200
    payload = response.json()
    assert "could not safely translate" in payload["assistant_message"]
    assert payload["operations"] == []
    assert payload["board"] == board == client.get(_url(board)).json()


def test_board_chat_keeps_edits_made_while_the_model_replies(
    client: TestClient, board: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake(**_: object) -> dict:
        board["columns"][0]["title"] = "Edited meanwhile"
        assert client.put(_url(board), json=board).status_code == 200
        return {
            "assistant_message": "Moved",
            "operations": [
                {"type": "move", "card_id": "card-1", "target_column_id": "col-done"}
            ],
        }

    monkeypatch.setattr(openai_client, "board_chat_response", fake)
    client.post(_url(board, "/chat"), json={"question": "Move card-1 to Done"})

    saved = client.get(_url(board)).json()
    assert saved["columns"][0]["title"] == "Edited meanwhile"
    assert "card-1" in saved["columns"][4]["cardIds"]


def test_board_chat_reports_an_unusable_model_reply(
    client: TestClient, board: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(openai_client, "board_chat_response", lambda **_: {"operations": "none"})
    response = client.post(_url(board, "/chat"), json={"question": "Hi"})
    assert response.status_code == 502
    assert response.json() == {"detail": "Invalid structured AI response"}
