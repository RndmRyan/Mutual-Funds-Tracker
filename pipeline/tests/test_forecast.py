import numpy as np
import pandas as pd
from fundlens import forecast


def history(n_funds=8, days=420, observed=True, seed=1):
    rng = np.random.default_rng(seed)
    dates = pd.date_range("2025-01-01", periods=days, freq="D")
    frames = []
    for i in range(n_funds):
        nav = 100 * np.exp(np.cumsum(rng.normal(0.0004, 0.008, days)))
        frames.append(pd.DataFrame({
            "fund_key": f"fund-{i}", "nav_date": dates, "nav_rs": nav,
            "is_observed": observed if observed is not True else dates.dayofweek < 5,
        }))
    return pd.concat(frames, ignore_index=True)


def test_quantiles_are_ordered_and_backtested():
    features = forecast.build_features(history())
    models, result = forecast.train_horizon(features, 30)
    assert result["status"] == "trained"
    assert result["n_test"] > 0 and 0 <= result["coverage_80"] <= 1
    preds = forecast._predict(models, features.tail(50))
    assert (preds[:, 0] <= preds[:, 1]).all() and (preds[:, 1] <= preds[:, 2]).all()


def test_sparse_history_is_not_used():
    # forward-filled rows only: 4 real observations must not train a model
    sparse = history(observed=False)
    features = forecast.build_features(sparse)
    assert features.empty
    models, result = forecast.train_horizon(features, 30)
    assert models is None and result["status"] == "skipped" and "history" in result["reason"]


def test_target_is_forward_log_return():
    features = forecast.build_features(history(n_funds=1))
    data = forecast.add_target(features, 30).dropna(subset=["target"])
    row = data.iloc[0]
    later = features[features["nav_date"] == row["nav_date"] + pd.Timedelta(days=30)].iloc[0]
    assert np.isclose(row["target"], later["log_nav"] - row["log_nav"])
