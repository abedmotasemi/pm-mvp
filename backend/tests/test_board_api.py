from collections.abc import Callable
from copy import deepcopy
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.sessions import SESSIONS
from backend.app.storage import get_db_path, reset_db_for_tests, set_db_path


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


def test_db_is_created_on_init() -> None:
    assert get_db_path().exists()


def test_board_requires_authentication() -> None:
    response = client.get("/api/board")
    assert response.status_code == 401


def test_get_board_returns_default_board_when_missing() -> None:
    _login()

    response = client.get("/api/board")
    assert response.status_code == 200
    payload = response.json()

    assert "columns" in payload
    assert "cards" in payload
    assert len(payload["columns"]) == 5
    assert "card-1" in payload["cards"]


def test_put_board_persists_updates() -> None:
    _login()

    board = client.get("/api/board").json()
    board["columns"][0]["title"] = "Planned"

    put_response = client.put("/api/board", json=board)
    assert put_response.status_code == 200

    get_response = client.get("/api/board")
    assert get_response.status_code == 200
    assert get_response.json()["columns"][0]["title"] == "Planned"


def test_put_board_rejects_invalid_card_references() -> None:
    _login()

    board = client.get("/api/board").json()
    board["columns"][0]["cardIds"].append("card-does-not-exist")

    response = client.put("/api/board", json=board)
    assert response.status_code == 422


def _in_two_columns(board: dict) -> None:
    board["columns"][1]["cardIds"].append("card-1")


def _duplicate_in_column(board: dict) -> None:
    board["columns"][0]["cardIds"].append("card-1")


def _orphan_card(board: dict) -> None:
    board["columns"][0]["cardIds"].remove("card-1")


def _missing_column(board: dict) -> None:
    board["cards"] = {}
    board["columns"] = []


def _duplicate_column_id(board: dict) -> None:
    board["columns"][1]["id"] = "col-backlog"


def _mismatched_card_id(board: dict) -> None:
    board["cards"]["card-1"]["id"] = "card-9"


def _long_title(board: dict) -> None:
    board["cards"]["card-1"]["title"] = "x" * 201


@pytest.mark.parametrize(
    "corrupt",
    [
        _in_two_columns,
        _duplicate_in_column,
        _orphan_card,
        _missing_column,
        _duplicate_column_id,
        _mismatched_card_id,
        _long_title,
    ],
)
def test_put_board_rejects_inconsistent_boards(corrupt: Callable[[dict], None]) -> None:
    _login()
    original = client.get("/api/board").json()
    board = deepcopy(original)
    corrupt(board)

    assert client.put("/api/board", json=board).status_code == 422
    assert client.get("/api/board").json() == original


def test_put_board_rejects_stale_version() -> None:
    _login()
    board = client.get("/api/board").json()

    first = client.put("/api/board", json=board)
    assert first.json()["version"] == board["version"] + 1

    assert client.put("/api/board", json=board).status_code == 409
    assert client.put("/api/board", json=first.json()).status_code == 200
