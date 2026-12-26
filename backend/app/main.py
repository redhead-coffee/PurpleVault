from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import get_connection, init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="PurpleVault API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET"],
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
            "SELECT id, size_bytes, created_at FROM files "
            "ORDER BY created_at DESC"
        ).fetchall()
        return {"files": [dict(row) for row in rows]}
    finally:
        connection.close()