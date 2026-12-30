import sqlite3
from collections.abc import Callable
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import login_limit
from backend.app.main import app
from backend.tests.conftest import dump

Register = Callable[[str], TestClient]


def _login(client: TestClient, username: str, password: str) -> int:
    return client.post(
        "/api/login", json={"username": username, "password": password}
    ).status_code


def test_session_starts_unauthenticated(anonymous: TestClient) -> None:
    assert anonymous.get("/api/session").json() == {
        "authenticated": False,
        "user": None,
        "can_register": True,
    }


def test_login_and_logout(client: TestClient) -> None:
    session = client.get("/api/session").json()
    assert session["authenticated"] is True
    assert session["user"]["username"] == "user"
    assert session["user"]["is_admin"] is True
    assert "password_hash" not in session["user"]

    token = client.cookies["pm_session"]
    assert client.post("/api/logout").json()["authenticated"] is False
    client.cookies.set("pm_session", token)
    assert client.get("/api/session").json()["authenticated"] is False


@pytest.mark.parametrize(
    ("username", "password"), [("user", "wrong"), ("nobody", "password"), ("user", "")]
)
def test_login_rejects_bad_credentials(
    anonymous: TestClient, username: str, password: str
) -> None:
    response = anonymous.post("/api/login", json={"username": username, "password": password})
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid username or password"


def test_expired_session_is_rejected_and_later_removed(client: TestClient, test_db: Path) -> None:
    with closing(sqlite3.connect(test_db)) as conn, conn:
        conn.execute("UPDATE sessions SET expires_at = 1")
    assert client.get("/api/session").json()["authenticated"] is False
    assert client.get("/api/boards").status_code == 401

    assert _login(client, "user", "password") == 200
    with closing(sqlite3.connect(test_db)) as conn, conn:
        assert conn.execute("SELECT COUNT(*) FROM sessions").fetchone()[0] == 1


def test_database_holds_no_usable_secrets(client: TestClient, test_db: Path) -> None:
    contents = dump(test_db)
    assert client.cookies["pm_session"] not in contents
    assert "'password'" not in contents


def test_session_survives_a_restart(client: TestClient) -> None:
    with TestClient(app, cookies=dict(client.cookies)) as restarted:
        assert restarted.get("/api/session").json()["authenticated"] is True


def test_register_signs_in_with_a_sample_board(anonymous: TestClient) -> None:
    response = anonymous.post(
        "/api/register",
        json={"username": " Ann ", "password": "long-enough", "display_name": "Ann Lee"},
    )
    assert response.status_code == 201
    user = response.json()["user"]
    assert (user["username"], user["display_name"], user["is_admin"]) == ("ann", "Ann Lee", False)
    assert [board["card_count"] for board in anonymous.get("/api/boards").json()] == [8]


def test_display_name_defaults_to_the_username(register: Register) -> None:
    assert register("ann").get("/api/session").json()["user"]["display_name"] == "ann"


def test_username_is_unique_whatever_its_case(anonymous: TestClient, register: Register) -> None:
    register("ann")
    response = anonymous.post(
        "/api/register", json={"username": "ANN", "password": "long-enough"}
    )
    assert response.status_code == 409


@pytest.mark.parametrize(
    "changes",
    [{"username": "ab"}, {"username": "has space"}, {"password": "short"}, {"is_admin": True}],
)
def test_register_rejects_bad_input_and_never_makes_admins(
    anonymous: TestClient, changes: dict
) -> None:
    payload = {"username": "ann", "password": "long-enough", **changes}
    response = anonymous.post("/api/register", json=payload)
    if response.status_code == 201:
        assert response.json()["user"]["is_admin"] is False
    else:
        assert response.status_code == 422


def test_update_display_name(client: TestClient) -> None:
    assert client.patch("/api/account", json={"display_name": " Sam "}).status_code == 200
    assert client.get("/api/session").json()["user"]["display_name"] == "Sam"
    assert client.patch("/api/account", json={"display_name": " "}).status_code == 422


def test_change_password_signs_out_other_sessions(client: TestClient) -> None:
    other = TestClient(app)
    assert _login(other, "user", "password") == 200

    wrong = {"current_password": "wrong", "new_password": "new-password"}
    assert client.post("/api/account/password", json=wrong).status_code == 422
    right = {"current_password": "password", "new_password": "new-password"}
    assert client.post("/api/account/password", json=right).status_code == 204

    assert client.get("/api/session").json()["authenticated"] is True
    assert other.get("/api/session").json()["authenticated"] is False
    assert _login(other, "user", "password") == 401
    assert _login(other, "user", "new-password") == 200


def test_repeated_failures_block_only_that_username(
    anonymous: TestClient, register: Register, monkeypatch: pytest.MonkeyPatch
) -> None:
    register("ann")
    statuses = [_login(anonymous, "user", "wrong") for _ in range(11)]
    assert statuses == [401] * 10 + [429]
    assert _login(anonymous, " USER ", "password") == 429
    assert _login(anonymous, "ann", "long-enough") == 200

    monkeypatch.setattr(login_limit, "WINDOW_SECONDS", 0)
    assert _login(anonymous, "user", "password") == 200
    assert "user" not in login_limit.FAILURES


def test_success_resets_the_failure_count(anonymous: TestClient) -> None:
    for _ in range(2):
        for _ in range(9):
            assert _login(anonymous, "user", "wrong") == 401
        assert _login(anonymous, "user", "password") == 200


def test_old_failures_are_forgotten(
    anonymous: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    _login(anonymous, "someone", "wrong")
    monkeypatch.setattr(login_limit, "WINDOW_SECONDS", 0)
    _login(anonymous, "another", "wrong")
    assert list(login_limit.FAILURES) == ["another"]


def test_password_reset_lifts_a_block(client: TestClient, register: Register) -> None:
    ann = register("ann")
    for _ in range(10):
        _login(ann, "ann", "wrong")
    client.patch("/api/users/ann", json={"password": "reset-password"})
    assert _login(ann, "ann", "reset-password") == 200


def test_registration_can_be_turned_off(
    client: TestClient, anonymous: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("PM_ALLOW_REGISTRATION", "false")
    payload = {"username": "ann", "password": "long-enough"}
    assert anonymous.get("/api/session").json()["can_register"] is False
    assert anonymous.post("/api/register", json=payload).status_code == 403
    assert client.post("/api/users", json=payload).status_code == 201
