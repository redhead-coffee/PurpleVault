from fastapi.testclient import TestClient

from app.main import app


def test_list_files():
    with TestClient(app) as client:
        response = client.get("/api/files")

    assert response.status_code == 200
    assert isinstance(response.json()["files"], list)