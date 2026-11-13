"""
DEV ONLY: fill a *local* database with made-up daily prices so the dashboard and
the forecast model can be exercised without a year of real emails.

The numbers are random walks, not real fund prices. The script refuses to run
against anything but a local Postgres, and rows are tagged source='synthetic'.

    python scripts/dev_synthetic_history.py [days]
"""

import os
import sys
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlparse

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))

from fundlens import db  # noqa: E402
from fundlens.load import load_statement  # noqa: E402

url = os.environ.get("DATABASE_URL", "")
host = urlparse(url).hostname
if not url or (host not in (None, "localhost", "127.0.0.1", "::1")):
    raise SystemExit("refusing to write synthetic data to a non-local database")

days = int(sys.argv[1]) if len(sys.argv) > 1 else 520
fixture = Path(__file__).resolve().parents[1] / "pipeline/tests/fixtures/fund_prices_2026-07-16.csv"
base = pd.read_csv(fixture).query("nav_rs > 0").reset_index(drop=True)
rng = np.random.default_rng(42)

def params(category: str) -> tuple[float, float]:
    c = category.lower()
    if "equity" in c or "exchange" in c:
        return 0.0006, 0.012
    if "commodity" in c:
        return 0.0005, 0.009
    if "money" in c or "income" in c or "circular" in c:
        return 0.0004, 0.0003
    return 0.0005, 0.006

end = date.today()
dates = [d for d in (end - timedelta(days=n) for n in range(days, -1, -1)) if d.weekday() < 5]
paths = {}
for i, row in base.iterrows():
    mu, sigma = params(row["category"])
    steps = rng.normal(mu, sigma, len(dates))
    paths[i] = float(row["nav_rs"]) * np.exp(np.cumsum(steps) - np.sum(steps))  # ends at the real price

with db.connect() as conn:
    db.migrate(conn)
    loaded = 0
    for k, d in enumerate(dates):
        df = base.copy()
        iso = d.isoformat()
        df["statement_date"] = iso
        df["validity_date"] = iso
        nav = np.array([paths[i][k] for i in range(len(base))]).round(4)
        has_load = df["offer_rs"].notna() & (df["offer_rs"] > df["nav_rs"])
        load = np.where(has_load, df["offer_rs"] / df["nav_rs"], 1.0)
        df["nav_rs"] = nav
        df["repurchase_rs"] = np.where(df["repurchase_rs"].notna(), nav, np.nan)
        df["offer_rs"] = np.where(df["offer_rs"].notna(), (nav * load).round(4), np.nan)
        df = df[[c for c in df.columns if not c.startswith("return_")]]
        df = df.astype(object).where(df.notna(), None)
        raw = f"synthetic:{iso}".encode()
        loaded += load_statement(conn, df, raw, "synthetic")
    print(f"{loaded} synthetic statements loaded ({dates[0]} to {dates[-1]})")
