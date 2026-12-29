import time

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.sessions import SESSIONS


client = TestClient(app)


def setup_function() -> None:
    SESSIONS.clear()


def test_session_starts_unauthenticated() -> None:
    response = client.get("/api/session")
    assert response.status_code == 200
    assert response.json() == {"authenticated": False}


def test_login_creates_cookie_and_session() -> None:
    response = client.post(
        "/api/login",
        json={"username": "user", "password": "password"},
    )

    assert response.status_code == 200
    assert response.json() == {"authenticated": True, "username": "user"}
    assert "pm_session" in response.cookies

    session_response = client.get("/api/session")
    assert session_response.status_code == 200
    assert session_response.json() == {"authenticated": True, "username": "user"}


def test_login_rejects_bad_credentials() -> None:
    response = client.post(
        "/api/login",
        json={"username": "user", "password": "wrong"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid username or password"


def test_logout_invalidates_session() -> None:
    login_response = client.post(
        "/api/login",
        json={"username": "user", "password": "password"},
    )
    assert login_response.status_code == 200

    logout_response = client.post("/api/logout")
    assert logout_response.status_code == 200
    assert logout_response.json() == {"authenticated": False}

    session_response = client.get("/api/session")
    assert session_response.status_code == 200
    assert session_response.json() == {"authenticated": False}


def test_expired_session_is_rejected() -> None:
    client.post("/api/login", json={"username": "user", "password": "password"})
    session_id = next(iter(SESSIONS))
    SESSIONS[session_id] = ("user", time.time() - 1)

    assert client.get("/api/session").json() == {"authenticated": False}
    assert SESSIONS == {}


def test_login_removes_expired_sessions() -> None:
    SESSIONS["old"] = ("user", time.time() - 1)
    client.post("/api/login", json={"username": "user", "password": "password"})
    assert "old" not in SESSIONS
    assert len(SESSIONS) == 1
