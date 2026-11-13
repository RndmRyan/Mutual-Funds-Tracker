import pandas as pd
import pytest
from conftest import FIXTURES
from fundlens.load import StatementRejected, check, content_id


def frame(name="fund_prices_2026-07-16.csv"):
    df = pd.read_csv(FIXTURES / name)
    for col in ("category", "fund_group"):
        df[col] = df[col].fillna("")
    return df


@pytest.mark.parametrize("name", sorted(p.name for p in FIXTURES.glob("*.csv")))
def test_real_statements_pass(name):
    check(frame(name), name)


def test_partial_parse_is_rejected():
    with pytest.raises(StatementRejected, match="funds parsed"):
        check(frame().head(10), "partial")


def test_shifted_columns_are_rejected():
    df = frame()
    df["nav_rs"] = 0.0
    with pytest.raises(StatementRejected, match="non-positive"):
        check(df, "shifted")


def test_single_placeholder_row_is_tolerated():
    df = frame()
    df.loc[0, "nav_rs"] = 0.0
    df.loc[0, ["repurchase_rs", "offer_rs"]] = None
    check(df, "placeholder")


def test_duplicate_fund_is_rejected():
    df = frame()
    df.loc[1, "fund_name"] = df.loc[0, "fund_name"]
    with pytest.raises(StatementRejected, match="duplicate"):
        check(df, "dupes")


def test_content_id_is_stable():
    assert content_id(b"abc") == content_id(b"abc") != content_id(b"abd")
