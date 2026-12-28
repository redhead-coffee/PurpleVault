
from pathlib import Path
import sqlite3

DB_PATH = Path(__file__).resolve().parent.parent / "purplevault.db"


def get_connection():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    connection = get_connection()
    try:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS files (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        # Migrate databases created with the older schema.
        columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(files)"
            ).fetchall()
        }

        if "filename" not in columns:
            connection.execute(
                "ALTER TABLE files ADD COLUMN filename TEXT"
            )

            # Older uploads have no recorded original filename.
            connection.execute("""
                UPDATE files
                SET filename = id || '.bin'
                WHERE filename IS NULL
            """)

        connection.commit()
    finally:
        connection.close()
