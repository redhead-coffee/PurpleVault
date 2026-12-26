import pytest
from fastapi.testclient import TestClient

from app import database, main


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "test.db")
    monkeypatch.setattr(main, "STORAGE_DIR", tmp_path / "storage")

    with TestClient(main.app) as test_client:
        yield test_client


def test_list_files(client):
    response = client.get("/api/files")

    assert response.status_code == 200
    assert response.json() == {"files": []}


def test_upload_file(client):
    content = b"Hello PurpleVault"
    response = client.post(
        "/api/files",
        files={"file": ("sample.txt", content, "text/plain")},
    )

    assert response.status_code == 201
    uploaded = response.json()
    assert uploaded["size_bytes"] == len(content)
    assert client.get("/api/files").json()["files"] == [uploaded]
    assert (main.STORAGE_DIR / uploaded["id"]).read_bytes() == content


def test_download_file(client):
    content = b"Hello PurpleVault"
    upload = client.post(
        "/api/files",
        files={"file": ("sample.txt", content, "text/plain")},
    )

    assert upload.status_code == 201
    file_id = upload.json()["id"]
    response = client.get(f"/api/files/{file_id}/download")

    assert response.status_code == 200
    assert response.content == content


def test_download_missing_file(client):
    response = client.get("/api/files/nonexistent/download")

    assert response.status_code == 404


def test_delete_file(client):
    upload = client.post(
        "/api/files",
        files={"file": ("sample.txt", b"Hello PurpleVault", "text/plain")},
    )

    assert upload.status_code == 201
    file_id = upload.json()["id"]

    response = client.delete(f"/api/files/{file_id}")

    assert response.status_code == 204
    assert not (main.STORAGE_DIR / file_id).exists()
    assert client.get("/api/files").json()["files"] == []
    assert client.get(f"/api/files/{file_id}/download").status_code == 404


def test_delete_missing_file(client):
    response = client.delete("/api/files/nonexistent")

    assert response.status_code == 404