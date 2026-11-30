"""The HTML parser is checked by rebuilding an email-like table from a parsed fixture."""

from html import escape

import pandas as pd
import pytest
from conftest import FIXTURES
from fundlens.parse_email_html import parse_html, statement_date_from_subject
from fundlens.parse_gmail_pdf import parse_date, parse_pct, parse_price, split_markers, validate

HEADERS = ["Funds Category", "Launch Date", "Validity Date", "Repurchase (Rs.)", "Offer (Rs.)",
           "NAV (Rs.)", "MTD", "FYTD", "CYTD", "FY26", "FY25", "Since Inception"]
RETURNS = ["return_mtd_pct", "return_fytd_pct", "return_cytd_pct", "return_fy26_pct",
           "return_fy25_pct", "return_since_inception_pct"]


def _num(value, suffix=""):
    return "" if pd.isna(value) else f"{value:,.4f}".rstrip("0").rstrip(".") + suffix


PURPLE_ROW = "color: white; background-color: #7030a0; font-weight: bold;"


def build_email(df: pd.DataFrame, layout: str = "simple") -> str:
    """An email-like table. Layouts mirror what Al Meezan has actually sent:

    simple     bold category headings, the original (Rs.) headers
    live_2025  categories on a purple band, unstyled sub-group rows, and category <tr>s
               left unclosed (the following rows end up nested inside them)
    live_2026  "Funds" / "NAV" / "Offer" / "Repurchase" headers, "15 Jun 2009" dates and
               bold sub-group rows on a light grey band
    """
    headers = list(HEADERS)
    date_fmt = "%b %d, %Y"
    if layout == "live_2026":
        headers[:6] = ["Funds", "Launch Date", "Validity Date", "Repurchase", "Offer", "NAV"]
        date_fmt = "%d %b %Y"
    rows = ["<tr><td colspan='12'>Dear Investor, please find today's prices.</td></tr>",
            "<tr><td></td><td colspan='6'>Returns ^</td></tr>",
            "<tr>" + "".join(f"<th>{h}</th>" for h in headers) + "</tr>"]
    category = group = None
    for rec in df.to_dict("records"):
        if rec["category"] != category:
            category, group = rec["category"], None
            if layout == "simple":
                rows.append(f"<tr><td colspan='12'><b><font color='#ABABAB'>{escape(category)}</font></b></td></tr>")
            else:
                close = "" if layout == "live_2025" else "</tr>"
                rows.append(f"<tr style='{PURPLE_ROW}'><td>{escape(category)}</td>"
                            f"<td colspan='11' bgcolor='White'>&nbsp;</td>{close}")
        if rec["fund_group"] and rec["fund_group"] != group:
            group = rec["fund_group"]
            if layout == "live_2026":
                rows.append(f"<tr style='background:#EFEFEF;font-weight:bold'><td>{escape(group)}</td>"
                            "<td colspan='11'></td></tr>")
            else:
                rows.append(f"<tr><td>{escape(group)}</td>" + "<td></td>" * 11 + "</tr>")
        printed_nav = rec["nav_rs"] if rec["nav_source"] == "NAV (Rs.)" else float("nan")
        cells = [escape(rec["fund_name"]) + (rec["fund_note_marker"] or ""),
                 pd.Timestamp(rec["launch_date"]).strftime(date_fmt),
                 pd.Timestamp(rec["validity_date"]).strftime(date_fmt),
                 _num(rec["repurchase_rs"]), _num(rec["offer_rs"]), _num(printed_nav),
                 *[_num(rec[c], "%") for c in RETURNS]]
        rows.append("<tr>" + "".join(f"<td>\n  {c}\n</td>" for c in cells) + "</tr>")
    rows.append("<tr><td colspan='12'>(*) Front end load applies. Past performance is not indicative.</td></tr>")
    return "<html><body><table><tr><td><table>" + "".join(rows) + "</table></td></tr></table></body></html>"


@pytest.fixture()
def fixture_frame():
    df = pd.read_csv(FIXTURES / "fund_prices_2026-07-16.csv")
    for col in ("fund_group", "fund_note_marker", "load_marker"):
        df[col] = df[col].fillna("")
    return df


@pytest.mark.parametrize("layout", ["simple", "live_2025", "live_2026"])
def test_html_round_trip(fixture_frame, layout):
    parsed = parse_html(build_email(fixture_frame, layout), "2026-07-16")
    assert len(parsed) == len(fixture_frame)
    assert validate(parsed, "test") == []
    for col in ("category", "fund_group", "fund_name", "launch_date", "validity_date", "nav_source"):
        assert parsed[col].tolist() == fixture_frame[col].tolist(), col
    for col in ("nav_rs", "repurchase_rs", "offer_rs", "return_fytd_pct"):
        pd.testing.assert_series_equal(
            parsed[col].astype(float), fixture_frame[col].astype(float), check_names=False, atol=1e-4
        )


def test_html_without_price_table_is_an_error():
    with pytest.raises(ValueError):
        parse_html("<html><body><p>Out of office</p></body></html>", "2026-07-16")


def test_missing_expected_column_is_an_error(fixture_frame):
    html = build_email(fixture_frame).replace("Validity Date", "Some Other Header")
    with pytest.raises(ValueError, match="missing expected columns"):
        parse_html(html, "2026-07-16")


def test_subject_date():
    assert statement_date_from_subject("Fund Prices and Performance- April 01, 2026") == "2026-04-01"
    assert statement_date_from_subject("Fwd: hello") is None


def test_cell_helpers():
    assert parse_price("1,816.8838*") == (1816.8838, "*")
    assert parse_price("") == (None, "")
    assert parse_pct("-12.28%") == -12.28
    assert parse_pct("N/A") is None
    assert parse_date("28 Aug, 2024") == "2024-08-28"
    assert split_markers("Meezan Cash Fund***") == ("Meezan Cash Fund", "***")
    with pytest.raises(ValueError):
        parse_pct("12.5")
