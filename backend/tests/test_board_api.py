from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.main import SESSIONS, app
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
