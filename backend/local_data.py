"""Persistent storage for the local prototype, separate from its sample CSV."""

import json
import sqlite3
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATABASE_PATH = DATA_DIR / "elevate_local.sqlite3"


@contextmanager
def connect():
    with closing(sqlite3.connect(DATABASE_PATH)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)")
        db.execute("CREATE TABLE IF NOT EXISTS jumps (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)")
        yield db


def get_profile():
    with connect() as db:
        row = db.execute("SELECT payload FROM profile WHERE id = 1").fetchone()
    if row:
        return json.loads(row[0])
    # Reuse the local athlete profile if setup was already completed.
    profile_path = DATA_DIR / "athlete_profile.json"
    return json.loads(profile_path.read_text(encoding="utf-8")) if profile_path.is_file() else None


def save_profile(data):
    with connect() as db:
        db.execute("INSERT OR REPLACE INTO profile (id, payload) VALUES (1, ?)", (json.dumps(data),))
    return [data]


def save_result(data):
    row = {**data, "timestamp": datetime.now(timezone.utc).isoformat()}
    with connect() as db:
        db.execute("INSERT INTO jumps (payload) VALUES (?)", (json.dumps(row, allow_nan=False),))
    return [row]


def get_recent_history():
    with connect() as db:
        rows = db.execute("SELECT payload FROM jumps ORDER BY id").fetchall()
    return [json.loads(payload) for (payload,) in rows]
