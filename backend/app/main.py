from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.database import get_connection, init_db

STORAGE_DIR = Path(__file__).resolve().parent.parent / "storage"
MAX_FILE_SIZE = 5 * 1024 * 1024

FILE_CATEGORIES = {
    "Documents": {"pdf", "doc", "docx", "odt"},
    "Images": {"png", "jpg", "jpeg", "gif", "webp", "svg"},
    "Spreadsheets": {"xls", "xlsx", "csv"},
    "Archives": {"zip", "rar", "7z", "tar", "gz"},
    "Text": {"txt", "md", "log"},
}


def get_file_metadata(filename: str) -> dict:
    extension = Path(filename).suffix.lower().lstrip(".")

    category = "Other"

    for category_name, extensions in FILE_CATEGORIES.items():
        if extension in extensions:
            category = category_name
            break

    return {
        "extension": extension,
        "category": category,
    }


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
def list_files(
    search: str = Query(default="", max_length=255),
    category: str = Query(default="All"),
    sort: str = Query(default="date_newest"),
):
    valid_categories = {"All", "Other", *FILE_CATEGORIES.keys()}

    valid_sorts = {
        "name_asc",
        "name_desc",
        "date_newest",
        "date_oldest",
        "size_largest",
        "size_smallest",
    }

    if category not in valid_categories:
        raise HTTPException(
            status_code=400,
            detail="Invalid file category",
        )

    if sort not in valid_sorts:
        raise HTTPException(
            status_code=400,
            detail="Invalid sort option",
        )

    sort_options = {
        "name_asc": "filename COLLATE NOCASE ASC",
        "name_desc": "filename COLLATE NOCASE DESC",
        "date_newest": "created_at DESC",
        "date_oldest": "created_at ASC",
        "size_largest": "size_bytes DESC",
        "size_smallest": "size_bytes ASC",
    }

    connection = get_connection()
    try:
        rows = connection.execute(
            f"""
            SELECT id, filename, size_bytes, created_at
            FROM files
            WHERE filename LIKE ?
            ORDER BY {sort_options[sort]}
            """,
            (f"%{search.strip()}%",),
        ).fetchall()

        files = []

        for row in rows:
            file_data = dict(row)
            file_data.update(get_file_metadata(file_data["filename"]))

            if category == "All" or file_data["category"] == category:
                files.append(file_data)

        return {"files": files}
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
        **get_file_metadata(filename),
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