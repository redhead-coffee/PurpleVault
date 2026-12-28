from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi.responses import FileResponse

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.database import get_connection, init_db

STORAGE_DIR = Path(__file__).resolve().parent.parent / "storage"
MAX_FILE_SIZE = 5 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(title="PurpleVault API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/files")
def list_files():
    connection = get_connection()
    try:
        rows = connection.execute(
            "SELECT id, filename, size_bytes, created_at FROM files "
            "ORDER BY created_at DESC"
        ).fetchall()
        return {"files": [dict(row) for row in rows]}
    finally:
        connection.close()



@app.post("/api/files", status_code=201)
async def upload_file(file: UploadFile = File(...)):
    original_filename = (file.filename or "").replace("\\", "/")
    filename = original_filename.split("/")[-1].strip()

    if not filename:
        filename = "unnamed-file"

    try:
        content = await file.read(MAX_FILE_SIZE + 1)
    finally:
        await file.close()

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File exceeds 5 MB")

    file_id = str(uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    file_path = STORAGE_DIR / file_id

    connection = get_connection()
    try:
        file_path.write_bytes(content)

        connection.execute(
            "INSERT INTO files (id, filename, size_bytes, created_at) "
            "VALUES (?, ?, ?, ?)",
            (file_id, filename, len(content), created_at),
        )
        connection.commit()
    except Exception:
        connection.rollback()
        file_path.unlink(missing_ok=True)
        raise
    finally:
        connection.close()

    return {
        "id": file_id,
        "filename": filename,
        "size_bytes": len(content),
        "created_at": created_at,
    }


@app.get("/api/files/{file_id}/download")
def download_file(file_id: str):
    connection = get_connection()
    try:
        row = connection.execute(
            "SELECT id, filename FROM files WHERE id = ?",
            (file_id,),
        ).fetchone()
    finally:
        connection.close()

    if row is None:
        raise HTTPException(status_code=404, detail="File not found")

    file_path = STORAGE_DIR / row["id"]

    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="File not found")

    return FileResponse(
    path=file_path,
    media_type="application/octet-stream",
    filename=row["filename"],
)

@app.delete("/api/files/{file_id}", status_code=204)
def delete_file(file_id: str):
    connection = get_connection()

    try:
        row = connection.execute(
            "SELECT id FROM files WHERE id = ?",
            (file_id,),
        ).fetchone()

        if row is None:
            raise HTTPException(status_code=404, detail="File not found")

        file_path = STORAGE_DIR / row["id"]
        file_path.unlink(missing_ok=True)

        connection.execute(
            "DELETE FROM files WHERE id = ?",
            (file_id,),
        )
        connection.commit()
    finally:
        connection.close()