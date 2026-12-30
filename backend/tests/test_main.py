from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.storage.db import get_db_path, set_db_path


def test_startup_creates_the_database(tmp_path: Path) -> None:
    set_db_path(tmp_path / "new" / "app.sqlite3")
    with TestClient(app) as client:
        assert client.get("/api/health").json() == {"status": "ok"}
    assert get_db_path().exists()


def test_root_explains_a_missing_frontend_build(anonymous: TestClient) -> None:
    assert "Frontend build not found" in anonymous.get("/").text
