from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import main as main_module
from backend.app.ai_client import AIAuthError
from backend.app.main import SESSIONS, app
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


def test_ai_connectivity_requires_authentication() -> None:
    response = client.get("/api/ai/connectivity")
    assert response.status_code == 401


def test_ai_connectivity_missing_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    _login()
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    response = client.get("/api/ai/connectivity")

    assert response.status_code == 500
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_ai_connectivity_invalid_api_key_error_path(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _login()

    def fake_connectivity_test(prompt: str) -> dict:
        raise AIAuthError("OpenAI authentication failed")

    monkeypatch.setattr(main_module.openai_client, "connectivity_test", fake_connectivity_test)

    response = client.get("/api/ai/connectivity")

    assert response.status_code == 502
    assert response.json()["detail"] == "OpenAI authentication failed"


def test_ai_connectivity_success_path(monkeypatch: pytest.MonkeyPatch) -> None:
    _login()

    def fake_connectivity_test(prompt: str) -> dict:
        assert prompt == "2+2"
        return {
            "model": "openai/gpt-oss-120b",
            "prompt": prompt,
            "response_text": "4",
        }

    monkeypatch.setattr(main_module.openai_client, "connectivity_test", fake_connectivity_test)

    response = client.get("/api/ai/connectivity")

    assert response.status_code == 200
    payload = response.json()
    assert payload["ok"] is True
    assert payload["response_text"] == "4"
