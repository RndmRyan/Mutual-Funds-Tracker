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
BACKGROUND_STYLE = re.compile(r"background(?:-color)?\s*:\s*(#[0-9a-f]{3,6}\b|[a-z]+)", re.I)
NAMED_DARK = {"black", "purple", "navy", "maroon", "indigo", "darkblue", "darkgreen", "teal"}
SUBJECT_DATE = re.compile(r"([A-Za-z]+ \d{1,2}, \d{4})")
# First header cell; the table was relabelled from "Funds Category" to "Funds" in Sep 2026.
TABLE_HEADER = {"funds category", "funds"}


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


def _is_dark(colour: str) -> bool:
    colour = colour.lower()
    if not colour.startswith("#"):
        return colour in NAMED_DARK
    hexes = colour[1:]
    if len(hexes) == 3:
        hexes = "".join(c * 2 for c in hexes)
    if len(hexes) != 6:
        return False
    r, g, b = (int(hexes[i : i + 2], 16) for i in (0, 2, 4))
    return 0.299 * r + 0.587 * g + 0.114 * b < 128


def _has_dark_background(row: Tag, cell: Tag) -> bool:
    for el in (row, cell):
        colours = [m.group(1) for m in BACKGROUND_STYLE.finditer(el.get("style", ""))]
        colours += [el["bgcolor"]] if el.get("bgcolor") else []
        if any(_is_dark(c) for c in colours):
            return True
    return False


def _is_category(row: Tag, cell: Tag) -> bool:
    """Category headings: white text on a dark (purple) band in the live emails, bold text in
    simpler layouts. Fund sub-groups are on a light grey band or unstyled. The row-level
    font-weight is deliberately ignored: the live emails set it on both kinds of row."""
    return _has_dark_background(row, cell) or _is_bold(cell)


def parse_html(html: str, statement_date: str | None, origin: str = "email") -> pd.DataFrame:
    soup = BeautifulSoup(html, "html.parser")
    records: list[dict] = []
    category = fund_group = ""
    columns: dict[int, str] | None = None

    for row in soup.find_all("tr"):
        cells = _cells(row)
        if any(cell.find("table") for cell in cells):
            continue  # layout wrapper around a nested table; its inner rows come later
        # A row can also contain <tr>s without being a wrapper: some emails leave a heading's
        # <tr> unclosed, so the parser nests the following rows inside it. Only the row's own
        # cells are read here, and the nested rows are visited on their own afterwards.
        texts = _expand(cells)
        if not texts:
            continue

        if texts[0].lower() in TABLE_HEADER:
            columns = build_column_map(texts)
            continue
        if columns is None:
            continue  # greeting above the price table

        label = texts[0]
        if not any(texts[1:]):
            if not label:
                continue
            if _is_category(row, cells[0]):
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
