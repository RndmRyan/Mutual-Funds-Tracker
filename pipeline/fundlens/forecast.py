"""
ML forecast: a range of plausible future NAVs per fund, with an honest scorecard.

Model
    One pooled gradient-boosted quantile regressor per horizon and quantile
    (10th / 50th / 90th percentile) predicting the forward log return from
    trailing momentum and volatility features.

Guard rails
    * A fund is only used when its history is dense enough - forward-filled gaps
      are not real observations and would teach the model that prices never move.
    * Every horizon is back-tested on a hold-out period the model never saw and
      scored against a "price stays the same" baseline. The scorecard is stored
      and shown in the app next to the forecast, including when the model loses.
    * With too little history a horizon is skipped and the reason is recorded.

This is a statistical illustration, not a prediction anyone should trade on.
"""

from __future__ import annotations

import logging
from datetime import timedelta

import numpy as np
import pandas as pd
import psycopg

log = logging.getLogger("fundlens.forecast")

MODEL_VERSION = "gbr-quantile-v1"
HORIZONS = (30, 90, 180)            # calendar days ahead
QUANTILES = (0.10, 0.50, 0.90)
FEATURES = ["ret_7", "ret_30", "ret_90", "vol_30", "vol_90"]
MIN_HISTORY_DAYS = 120              # per fund, before it is used at all
MIN_OBSERVED_SHARE = 0.55           # observed days / calendar days (weekdays ~ 0.69)
MIN_TRAIN_ROWS = 400
SAMPLE_EVERY = 5                    # thin overlapping windows


def load_history(conn: psycopg.Connection) -> pd.DataFrame:
    rows = conn.execute(
        "select fund_key, nav_date, nav_rs, is_observed from analytics.fct_nav_daily order by 1, 2"
    ).fetchall()
    df = pd.DataFrame(rows, columns=["fund_key", "nav_date", "nav_rs", "is_observed"])
    df["nav_rs"] = df["nav_rs"].astype(float)
    df["nav_date"] = pd.to_datetime(df["nav_date"])
    return df


def build_features(history: pd.DataFrame) -> pd.DataFrame:
    """One row per (fund, day) with trailing features; dense funds only."""
    frames = []
    for fund_key, g in history.groupby("fund_key"):
        g = g.sort_values("nav_date").reset_index(drop=True)
        if len(g) < MIN_HISTORY_DAYS or g["is_observed"].mean() < MIN_OBSERVED_SHARE:
            continue
        log_nav = np.log(g["nav_rs"])
        daily = log_nav.diff()
        f = pd.DataFrame({
            "fund_key": fund_key,
            "nav_date": g["nav_date"],
            "nav_rs": g["nav_rs"],
            "log_nav": log_nav,
            "ret_7": log_nav.diff(7),
            "ret_30": log_nav.diff(30),
            "ret_90": log_nav.diff(90),
            "vol_30": daily.rolling(30).std(),
            "vol_90": daily.rolling(90).std(),
        })
        frames.append(f.dropna(subset=FEATURES))
    if not frames:
        return pd.DataFrame(columns=["fund_key", "nav_date", "nav_rs", "log_nav", *FEATURES])
    return pd.concat(frames, ignore_index=True)


def add_target(features: pd.DataFrame, horizon: int) -> pd.DataFrame:
    out = []
    for _, g in features.groupby("fund_key"):
        g = g.sort_values("nav_date").set_index("nav_date")
        future = g["log_nav"].reindex(g.index + pd.Timedelta(days=horizon)).to_numpy()
        g = g.assign(target=future - g["log_nav"].to_numpy()).reset_index()
        out.append(g)
    return pd.concat(out, ignore_index=True) if out else features.assign(target=np.nan)


def _fit(train: pd.DataFrame) -> dict:
    from sklearn.ensemble import GradientBoostingRegressor

    models = {}
    for q in QUANTILES:
        model = GradientBoostingRegressor(
            loss="quantile", alpha=q, n_estimators=150, max_depth=3,
            learning_rate=0.05, subsample=0.8, random_state=7,
        )
        models[q] = model.fit(train[FEATURES], train["target"])
    return models


def _predict(models: dict, x: pd.DataFrame) -> np.ndarray:
    preds = np.column_stack([models[q].predict(x[FEATURES]) for q in QUANTILES])
    return np.sort(preds, axis=1)  # quantiles must not cross


def train_horizon(features: pd.DataFrame, horizon: int) -> tuple[dict | None, dict]:
    """Back-test on the most recent period, then refit on everything."""
    data = add_target(features, horizon)
    labelled = data.dropna(subset=["target"])
    labelled = labelled[labelled.groupby("fund_key").cumcount() % SAMPLE_EVERY == 0]
    result = {"horizon_days": horizon, "status": "skipped", "reason": None, "n_train": None,
              "n_test": None, "mae_model": None, "mae_naive": None, "coverage_80": None}
    if len(labelled) < MIN_TRAIN_ROWS:
        result["reason"] = (
            f"only {len(labelled)} usable training rows (need {MIN_TRAIN_ROWS}); more daily history is required"
        )
        return None, result

    # Hold out the latest slice. Training rows must have their outcome known before
    # the test period starts, otherwise the test would leak into training.
    last = labelled["nav_date"].max()
    test_start = last - timedelta(days=max(horizon, 60))
    test = labelled[labelled["nav_date"] > test_start]
    train = labelled[labelled["nav_date"] + pd.Timedelta(days=horizon) <= test_start]
    if len(train) >= MIN_TRAIN_ROWS // 2 and len(test) >= 30:
        preds = _predict(_fit(train), test)
        y = test["target"].to_numpy()
        result.update(
            n_train=len(train), n_test=len(test),
            mae_model=float(np.mean(np.abs(preds[:, 1] - y))),
            mae_naive=float(np.mean(np.abs(y))),
            coverage_80=float(np.mean((y >= preds[:, 0]) & (y <= preds[:, 2]))),
        )
    else:
        result["reason"] = "not enough history for an out-of-sample back-test yet"
        result["n_train"] = len(labelled)

    result["status"] = "trained"
    return _fit(labelled), result


def run(conn: psycopg.Connection) -> list[dict]:
    features = build_features(load_history(conn))
    results = []
    for horizon in HORIZONS:
        models, result = train_horizon(features, horizon)
        results.append(result)
        conn.execute(
            """
            insert into ml.forecast_backtests (model_version, horizon_days, status, reason,
                n_train, n_test, mae_model, mae_naive, coverage_80)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (MODEL_VERSION, horizon, result["status"], result["reason"], result["n_train"],
             result["n_test"], result["mae_model"], result["mae_naive"], result["coverage_80"]),
        )
        if models is None:
            log.info("horizon %sd skipped: %s", horizon, result["reason"])
            continue

        latest = features.sort_values("nav_date").groupby("fund_key").tail(1)
        preds = _predict(models, latest)
        rows = []
        for (_, row), (p10, p50, p90) in zip(latest.iterrows(), preds):
            nav = float(row["nav_rs"])
            as_of = row["nav_date"].date()
            rows.append((row["fund_key"], as_of, horizon, as_of + timedelta(days=horizon), nav,
                         nav * float(np.exp(p10)), nav * float(np.exp(p50)), nav * float(np.exp(p90)),
                         MODEL_VERSION))
        with conn.cursor() as cur:
            cur.executemany(
                """
                insert into ml.nav_forecasts (fund_key, as_of_date, horizon_days, target_date,
                    nav_as_of, nav_p10, nav_p50, nav_p90, model_version)
                values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                on conflict (fund_key, as_of_date, horizon_days) do update set
                    target_date = excluded.target_date, nav_as_of = excluded.nav_as_of,
                    nav_p10 = excluded.nav_p10, nav_p50 = excluded.nav_p50, nav_p90 = excluded.nav_p90,
                    model_version = excluded.model_version, created_at = now()
                """,
                rows,
            )
        log.info("horizon %sd: %s funds forecast", horizon, len(rows))
    conn.commit()
    return results
