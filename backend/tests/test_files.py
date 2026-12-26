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

    listing = client.get("/api/files")

    assert listing.status_code == 200
    assert listing.json()["files"] == [uploaded]

    stored_file = main.STORAGE_DIR / uploaded["id"]
    assert stored_file.read_bytes() == content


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