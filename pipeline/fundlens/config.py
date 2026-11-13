"""Runtime configuration. Everything comes from environment variables (never from code)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS_DIR = REPO_ROOT / "db" / "migrations"

# A statement listing fewer/more funds than this is treated as a broken parse.
MIN_FUNDS = int(os.getenv("FUNDLENS_MIN_FUNDS", "30"))
MAX_FUNDS = int(os.getenv("FUNDLENS_MAX_FUNDS", "80"))


def database_url() -> str:
    url = os.getenv("DATABASE_URL")
    if not url:
        raise SystemExit("DATABASE_URL is not set")
    return url


@dataclass(frozen=True)
class ImapConfig:
    host: str
    user: str
    password: str
    mailbox: str
    subject: str
    sender: str | None

    @classmethod
    def from_env(cls) -> ImapConfig:
        user = os.getenv("FUNDLENS_IMAP_USER")
        password = os.getenv("FUNDLENS_IMAP_APP_PASSWORD")
        if not user or not password:
            raise SystemExit("FUNDLENS_IMAP_USER and FUNDLENS_IMAP_APP_PASSWORD must be set")
        return cls(
            host=os.getenv("FUNDLENS_IMAP_HOST", "imap.gmail.com"),
            user=user,
            password=password,
            mailbox=os.getenv("FUNDLENS_IMAP_MAILBOX", "INBOX"),
            subject=os.getenv("FUNDLENS_IMAP_SUBJECT", "Fund Prices and Performance"),
            sender=os.getenv("FUNDLENS_IMAP_SENDER") or None,
        )
