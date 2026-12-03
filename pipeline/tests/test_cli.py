from datetime import date

from fundlens.cli import ingest_since

TODAY = date(2026, 12, 3)


def test_normal_day_uses_the_lookback_window():
    assert ingest_since(date(2026, 12, 2), TODAY, 10) == date(2026, 11, 23)


def test_after_an_outage_reads_back_to_the_last_loaded_statement():
    assert ingest_since(date(2026, 9, 17), TODAY, 10) == date(2026, 9, 16)


def test_empty_mailbox_history_uses_the_window():
    assert ingest_since(None, TODAY, 10) == date(2026, 11, 23)
