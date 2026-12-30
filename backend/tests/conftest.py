import sqlite3
from collections.abc import Callable
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import login_limit, security
from backend.app.main import app
from backend.app.storage.db import init_db, set_db_path


def dump(path: Path) -> str:
    """The whole database as SQL."""
    with closing(sqlite3.connect(path)) as conn:
        return "\n".join(conn.iterdump())


@pytest.fixture(autouse=True)
def test_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A new database for every test, with cheap password hashing."""
    monkeypatch.setattr(security, "SCRYPT_N", 2)
    login_limit.FAILURES.clear()
    path = tmp_path / "test.sqlite3"
    set_db_path(path)
    init_db()
    return path


@pytest.fixture
def anonymous() -> TestClient:
    return TestClient(app)


@pytest.fixture
def client() -> TestClient:
    """Signed in as the built-in administrator."""
    client = TestClient(app)
    response = client.post("/api/login", json={"username": "user", "password": "password"})
    assert response.status_code == 200
    return client


@pytest.fixture
def register() -> Callable[[str], TestClient]:
    """Creates an account and returns a client that is signed in to it."""

    def _register(username: str) -> TestClient:
        client = TestClient(app)
        response = client.post(
            "/api/register", json={"username": username, "password": "long-enough"}
        )
        assert response.status_code == 201
        return client

    return _register


@pytest.fixture
def board(client: TestClient) -> dict:
    """The sample board of the built-in administrator."""
    return client.get(f"/api/boards/{client.get('/api/boards').json()[0]['id']}").json()
