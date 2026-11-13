"""
Parse the HTML body of an Al Meezan "Fund Prices and Performance" email.

Same table as the Gmail PDF printout (see parse_gmail_pdf.py) but read straight
from the email, so there is no PDF layout to reverse-engineer. Columns are found
by header text rather than position, so reordered or added columns do not break it.
"""

from __future__ import annotations

import re
from datetime import datetime

import pandas as pd
from bs4 import BeautifulSoup, Tag

from .parse_gmail_pdf import (
    PRICE_COLS,
    build_column_map,
    parse_date,
    parse_pct,
    parse_price,
    records_to_frame,
    split_markers,
    squash,
)

BOLD_STYLE = re.compile(r"font-weight\s*:\s*(bold|[6-9]00)", re.I)
SUBJECT_DATE = re.compile(r"([A-Za-z]+ \d{1,2}, \d{4})")


def statement_date_from_subject(subject: str) -> str | None:
    """'Fund Prices and Performance- April 01, 2026' -> '2026-04-01'."""
    m = SUBJECT_DATE.search(subject or "")
    if not m:
        return None
    for fmt in ("%B %d, %Y", "%b %d, %Y"):
        try:
            return datetime.strptime(m.group(1), fmt).date().isoformat()
        except ValueError:
            continue
    return None


def _cells(row: Tag) -> list[Tag]:
    return row.find_all(["td", "th"], recursive=False)


def _expand(cells: list[Tag]) -> list[str]:
    """Cell texts with colspans padded out so indexes line up with the header."""
    out: list[str] = []
    for cell in cells:
        out.append(squash(cell.get_text(" ")))
        try:
            span = int(cell.get("colspan", 1))
        except (TypeError, ValueError):
            span = 1
        out.extend([""] * (span - 1))
    return out


def _is_bold(cell: Tag) -> bool:
    if cell.name == "th" or cell.find(["b", "strong"]):
        return True
    return any(BOLD_STYLE.search(t.get("style", "")) for t in [cell, *cell.find_all(True)])


def parse_html(html: str, statement_date: str | None, origin: str = "email") -> pd.DataFrame:
    soup = BeautifulSoup(html, "html.parser")
    records: list[dict] = []
    category = fund_group = ""
    columns: dict[int, str] | None = None

    for row in soup.find_all("tr"):
        if row.find("tr"):
            continue  # layout wrapper around a nested table; its inner rows come later
        cells = _cells(row)
        texts = _expand(cells)
        if not texts:
            continue

        if texts[0].lower() == "funds category":
            columns = build_column_map(texts)
            continue
        if columns is None:
            continue  # greeting above the price table

        label = texts[0]
        if not any(texts[1:]):
            if not label:
                continue
            if _is_bold(cells[0]):
                category, fund_group = label, ""
            elif len(label) < 80 and not label.startswith("("):
                fund_group = label
            continue  # footnotes and disclaimers fall through here

        name, name_marker = split_markers(label)
        record: dict = {
            "statement_date": statement_date,
            "category": category,
            "fund_group": fund_group,
            "fund_name": name,
            "fund_note_marker": name_marker,
        }
        price_markers: list[str] = []
        for idx, column in columns.items():
            raw = texts[idx] if idx < len(texts) else ""
            if column == "fund_name":
                continue
            if column.endswith("_date"):
                record[column] = parse_date(raw)
            elif column in PRICE_COLS:
                value, marker = parse_price(raw)
                record[column] = value
                if marker:
                    price_markers.append(f"{column}{marker}")
            else:
                record[column] = parse_pct(raw)

        if record.get("nav_rs") is not None:
            record["nav_source"] = "NAV (Rs.)"
        elif record.get("repurchase_rs") is not None:
            record["nav_rs"] = record["repurchase_rs"]
            record["nav_source"] = "Repurchase (Rs.)"
        else:
            record["nav_source"] = None
        record["load_marker"] = ";".join(price_markers)
        records.append(record)

    return records_to_frame(records, origin)
