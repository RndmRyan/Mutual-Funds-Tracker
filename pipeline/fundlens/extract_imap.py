"""
Extract: pull the daily price emails from the owner's mailbox over IMAP.

Read-only (the mailbox is opened with readonly=True, nothing is flagged, moved or
deleted). Authentication uses a Gmail *app password* supplied via environment
variables - it is never written to disk or logged.
"""

from __future__ import annotations

import email
import imaplib
from dataclasses import dataclass
from datetime import date, datetime, timezone
from email.header import decode_header, make_header
from email.message import Message
from email.utils import parsedate_to_datetime
from typing import Iterator

from .config import ImapConfig


@dataclass
class EmailStatement:
    message_id: str
    subject: str
    received_at: datetime | None
    html: str


def _html_body(msg: Message) -> str | None:
    for part in msg.walk():
        if part.get_content_type() == "text/html" and not part.get_filename():
            payload = part.get_payload(decode=True)
            if payload:
                return payload.decode(part.get_content_charset() or "utf-8", errors="replace")
    return None


def fetch_statements(
    cfg: ImapConfig, since: date, skip_message_ids: set[str] | None = None
) -> Iterator[EmailStatement]:
    """Yield price emails received on/after `since`, oldest first, skipping known ones."""
    skip = skip_message_ids or set()
    criteria = ["SINCE", since.strftime("%d-%b-%Y"), "SUBJECT", f'"{cfg.subject}"']
    if cfg.sender:
        criteria += ["FROM", f'"{cfg.sender}"']

    client = imaplib.IMAP4_SSL(cfg.host)
    try:
        client.login(cfg.user, cfg.password)
        client.select(cfg.mailbox, readonly=True)
        status, data = client.search(None, *criteria)
        if status != "OK":
            raise RuntimeError(f"IMAP search failed: {status}")

        for num in data[0].split():
            # Cheap header fetch first so already-loaded mails are not downloaded again.
            _, head = client.fetch(num, "(BODY.PEEK[HEADER.FIELDS (MESSAGE-ID)])")
            header = email.message_from_bytes(head[0][1])
            message_id = (header.get("Message-ID") or "").strip()
            if message_id and message_id in skip:
                continue

            _, full = client.fetch(num, "(BODY.PEEK[])")
            msg = email.message_from_bytes(full[0][1])
            html = _html_body(msg)
            if html is None:
                continue
            received = None
            if msg.get("Date"):
                try:
                    received = parsedate_to_datetime(msg["Date"]).astimezone(timezone.utc)
                except (TypeError, ValueError):
                    received = None
            yield EmailStatement(
                message_id=message_id,
                subject=str(make_header(decode_header(msg.get("Subject", "")))),
                received_at=received,
                html=html,
            )
    finally:
        try:
            client.logout()
        except Exception:
            pass
