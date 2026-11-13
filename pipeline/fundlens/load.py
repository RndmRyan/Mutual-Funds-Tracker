"""
Load: land a statement in the raw zone.

Idempotent by construction: a statement's id is the sha256 of its raw bytes, so
loading the same email / file twice inserts nothing. The untouched original is
stored next to the parsed rows, which means a fixed parser can re-run history.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime

import pandas as pd
import psycopg

from .config import MAX_FUNDS, MIN_FUNDS
from .parse_gmail_pdf import validate

QUOTE_COLUMNS = [
    "statement_date", "category", "fund_group", "fund_name", "launch_date", "validity_date",
    "repurchase_rs", "offer_rs", "nav_rs", "nav_source", "load_marker", "fund_note_marker",
]


class StatementRejected(ValueError):
    """The parsed statement failed first-pass checks and must not reach the warehouse."""


def content_id(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def check(df: pd.DataFrame, origin: str) -> None:
    problems = validate(df, origin)
    if not MIN_FUNDS <= len(df) <= MAX_FUNDS:
        problems.append(f"{len(df)} funds parsed, expected {MIN_FUNDS}-{MAX_FUNDS}")
    # A single placeholder row (a plan printed with a 0.00 price before it starts
    # trading) is real source behaviour: it is landed as printed and filtered in dbt.
    # Many such rows means the columns were misread.
    bad = int((df["nav_rs"].dropna() <= 0).sum())
    if bad > max(1, len(df) // 10):
        problems.append(f"{bad} rows with a non-positive NAV")
    if problems:
        raise StatementRejected("; ".join(problems))


def _clean(value):
    if value is None or (isinstance(value, float) and pd.isna(value)) or value is pd.NA:
        return None
    return value


def statement_exists(conn: psycopg.Connection, statement_id: str) -> bool:
    row = conn.execute(
        "select 1 from raw.statements where statement_id = %s and parse_status = 'ok'",
        (statement_id,),
    ).fetchone()
    return row is not None


def record_failure(
    conn: psycopg.Connection, raw: bytes, source: str, error: str,
    message_id: str | None = None, received_at: datetime | None = None,
) -> None:
    """Keep the original of a statement we could not parse, so it can be replayed."""
    conn.execute(
        """
        insert into raw.statements (statement_id, source, message_id, received_at,
                                    raw_content, parse_status, parse_error)
        values (%s, %s, %s, %s, %s, 'failed', %s)
        on conflict (statement_id) do update
            set parse_error = excluded.parse_error, loaded_at = now()
            where raw.statements.parse_status = 'failed'
        """,
        (content_id(raw), source, message_id, received_at, raw, error[:2000]),
    )
    conn.commit()


def load_statement(
    conn: psycopg.Connection, df: pd.DataFrame, raw: bytes, source: str,
    message_id: str | None = None, received_at: datetime | None = None,
) -> bool:
    """Insert one statement atomically. Returns False if it was already loaded."""
    statement_id = content_id(raw)
    if statement_exists(conn, statement_id):
        return False

    return_cols = [c for c in df.columns if c.startswith("return_")]
    with conn.transaction():
        conn.execute("delete from raw.statements where statement_id = %s", (statement_id,))
        conn.execute(
            """
            insert into raw.statements (statement_id, source, statement_date, message_id,
                                        received_at, raw_content)
            values (%s, %s, %s, %s, %s, %s)
            """,
            (statement_id, source, _clean(df["statement_date"].iloc[0]), message_id, received_at, raw),
        )
        rows = []
        for row_num, rec in enumerate(df.to_dict("records"), start=1):
            returns = {c: rec[c] for c in return_cols if _clean(rec.get(c)) is not None}
            rows.append(
                (statement_id, row_num, *[_clean(rec.get(c)) for c in QUOTE_COLUMNS], json.dumps(returns))
            )
        with conn.cursor() as cur:
            cur.executemany(
                f"""
                insert into raw.nav_quotes (statement_id, row_num, {", ".join(QUOTE_COLUMNS)}, reported_returns)
                values ({", ".join(["%s"] * (len(QUOTE_COLUMNS) + 3))})
                """,
                rows,
            )
    return True
