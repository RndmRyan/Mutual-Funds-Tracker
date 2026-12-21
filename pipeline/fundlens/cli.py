"""
Command line entry point - each sub-command is one step of the daily job.

    python -m fundlens migrate                 create/upgrade schemas
    python -m fundlens ingest-imap             fetch + land new price emails
    python -m fundlens ingest-files a.pdf ...  land saved printouts / parsed CSVs
    python -m fundlens dbt build               run dbt with credentials taken from DATABASE_URL
    python -m fundlens forecast                retrain + write forecasts (after dbt)
    python -m fundlens alerts                  freshness + movement alerts (after dbt)
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

import pandas as pd

from . import alerts, db, forecast
from .config import REPO_ROOT, ImapConfig, database_url
from .extract_imap import fetch_statements
from .load import StatementRejected, check, load_statement, record_failure
from .parse_email_html import parse_html, statement_date_from_subject
from .parse_gmail_pdf import parse_pdf

log = logging.getLogger("fundlens")


def _finish(conn, run_id: int, status: str, detail: dict) -> None:
    conn.execute(
        "update raw.pipeline_runs set finished_at = now(), status = %s, detail = %s where run_id = %s",
        (status, json.dumps(detail, default=str), run_id),
    )
    conn.commit()


def _start(conn, job: str) -> int:
    run_id = conn.execute(
        "insert into raw.pipeline_runs (job) values (%s) returning run_id", (job,)
    ).fetchone()[0]
    conn.commit()
    return run_id


def cmd_migrate(args) -> int:
    with db.connect() as conn:
        print("applied:", ", ".join(db.migrate(conn)))
    return 0


def ingest_since(last_loaded: date | None, today: date, days: int) -> date:
    """Read back to the last statement that loaded, or `days`, whichever is earlier.

    After an outage (a new email layout the parser rejects for weeks), the first run with a
    fixed parser picks up every missed day without anyone asking for a backfill."""
    window = today - timedelta(days=days)
    return min(window, last_loaded - timedelta(days=1)) if last_loaded else window


def cmd_ingest_imap(args) -> int:
    cfg = ImapConfig.from_env()
    with db.connect() as conn:
        db.migrate(conn)
        last_loaded = conn.execute(
            "select max(statement_date) from raw.statements where parse_status = 'ok' and source = 'gmail_imap'"
        ).fetchone()[0]
        since = date(2000, 1, 1) if args.backfill else ingest_since(last_loaded, date.today(), args.days)
        run_id = _start(conn, "ingest-imap")
        known = {
            r[0] for r in conn.execute(
                "select message_id from raw.statements where message_id is not null and parse_status = 'ok'"
            )
        }
        loaded = skipped = failed = 0
        try:
            for mail in fetch_statements(cfg, since, known):
                raw = mail.html.encode("utf-8")
                try:
                    df = parse_html(mail.html, statement_date_from_subject(mail.subject), mail.subject)
                    check(df, mail.subject)
                except (StatementRejected, ValueError) as exc:
                    failed += 1
                    record_failure(conn, raw, "gmail_imap", str(exc), mail.message_id, mail.received_at)
                    alerts.send(f"InvestOptics: could not read the price sheet '{mail.subject}': {exc}")
                    continue
                if load_statement(conn, df, raw, "gmail_imap", mail.message_id, mail.received_at):
                    loaded += 1
                else:
                    skipped += 1
        except Exception as exc:
            _finish(conn, run_id, "failed", {"error": type(exc).__name__})
            alerts.send(f"InvestOptics: email ingestion failed ({type(exc).__name__}).")
            raise
        detail = {"loaded": loaded, "already_loaded": skipped, "failed": failed, "since": since}
        _finish(conn, run_id, "failed" if failed else "ok", detail)
        print(detail)
    return 1 if failed else 0


def _read_file(path: Path) -> tuple[pd.DataFrame, str]:
    if path.suffix.lower() == ".pdf":
        return parse_pdf(path), "gmail_pdf"
    if path.suffix.lower() == ".csv":
        df = pd.read_csv(path, dtype={"load_marker": str, "fund_note_marker": str, "fund_group": str})
        for col in ("category", "fund_group", "load_marker", "fund_note_marker"):
            df[col] = df[col].fillna("")
        return df.astype(object).where(df.notna(), None), "csv"
    raise SystemExit(f"unsupported file type: {path.name}")


def cmd_ingest_files(args) -> int:
    failed = 0
    with db.connect() as conn:
        db.migrate(conn)
        for name in args.paths:
            path = Path(name)
            raw = path.read_bytes()
            try:
                df, source = _read_file(path)
                check(df, path.name)
            except (StatementRejected, ValueError) as exc:
                failed += 1
                record_failure(conn, raw, "file", str(exc))
                print(f"REJECTED {path.name}: {exc}")
                continue
            state = "loaded" if load_statement(conn, df, raw, source) else "already loaded"
            print(f"{state}: {path.name} ({len(df)} funds)")
    return 1 if failed else 0


def dbt_env() -> dict[str, str]:
    """Translate DATABASE_URL into the DBT_* variables profiles.yml reads."""
    url = urlparse(database_url())
    query = parse_qs(url.query)
    env = dict(os.environ)
    env.update(
        DBT_HOST=query.get("host", [url.hostname or "localhost"])[0],
        DBT_PORT=str(url.port or 5432),
        DBT_USER=unquote(url.username or ""),
        DBT_PASSWORD=unquote(url.password or ""),
        DBT_DBNAME=url.path.lstrip("/") or "postgres",
        DBT_SSLMODE=query.get("sslmode", ["prefer"])[0],
    )
    return env


def cmd_dbt(args) -> int:
    dbt_dir = str(REPO_ROOT / "dbt")
    dbt_bin = str(Path(sys.executable).with_name("dbt"))
    cmd = [dbt_bin, *args.dbt_args, "--project-dir", dbt_dir, "--profiles-dir", dbt_dir]
    code = subprocess.run(cmd, env=dbt_env()).returncode
    if code != 0 and args.dbt_args and args.dbt_args[0] == "build":
        alerts.send("InvestOptics: dbt build failed - a model or data-quality test did not pass.")
    return code


def cmd_forecast(args) -> int:
    with db.connect() as conn:
        for r in forecast.run(conn):
            print(r)
    return 0


def cmd_alerts(args) -> int:
    with db.connect() as conn:
        messages = alerts.evaluate(conn)
    for message in messages:
        alerts.send(message)
    print(f"{len(messages)} alert(s)")
    return 0


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(prog="fundlens")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("migrate").set_defaults(func=cmd_migrate)

    p = sub.add_parser("ingest-imap")
    p.add_argument("--days", type=int, default=10, help="look-back window; re-reads are harmless")
    p.add_argument("--backfill", action="store_true", help="read the whole mailbox history")
    p.set_defaults(func=cmd_ingest_imap)

    p = sub.add_parser("ingest-files")
    p.add_argument("paths", nargs="+")
    p.set_defaults(func=cmd_ingest_files)

    p = sub.add_parser("dbt")
    p.add_argument("dbt_args", nargs=argparse.REMAINDER)
    p.set_defaults(func=cmd_dbt)

    sub.add_parser("forecast").set_defaults(func=cmd_forecast)
    sub.add_parser("alerts").set_defaults(func=cmd_alerts)

    args = parser.parse_args(argv)
    return args.func(args)
