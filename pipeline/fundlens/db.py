from __future__ import annotations

import psycopg

from .config import MIGRATIONS_DIR, database_url


def connect() -> psycopg.Connection:
    return psycopg.connect(database_url())


def migrate(conn: psycopg.Connection) -> list[str]:
    """Apply every .sql file in db/migrations in name order. Files are idempotent."""
    applied = []
    for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
        conn.execute(path.read_text())
        applied.append(path.name)
    conn.commit()
    return applied
