"""
Alerts: factual notifications, never advice.

Sent to Telegram when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are configured;
otherwise they are only logged (so the pipeline works without any bot set up).
"""

from __future__ import annotations

import logging
import os

import psycopg
import requests

log = logging.getLogger("fundlens.alerts")


def send(text: str) -> bool:
    log.warning("ALERT: %s", text)
    token, chat_id = os.getenv("TELEGRAM_BOT_TOKEN"), os.getenv("TELEGRAM_CHAT_ID")
    if not token or not chat_id:
        return False
    try:
        resp = requests.post(
            f"https://api.telegram.org/bot{token}/sendMessage",
            json={"chat_id": chat_id, "text": text},
            timeout=15,
        )
        resp.raise_for_status()
        return True
    except requests.RequestException as exc:  # an alert failure must not fail the run
        log.error("could not deliver alert: %s", type(exc).__name__)
        return False


def evaluate(conn: psycopg.Connection) -> list[str]:
    """Read the dbt marts and return the alert messages that apply right now."""
    messages: list[str] = []

    health = conn.execute(
        "select latest_nav_date, business_days_stale, is_fresh from analytics.mart_data_health"
    ).fetchone()
    if health is None:
        messages.append("InvestOptics: the warehouse has no price data yet.")
    elif not health[2]:
        messages.append(
            f"InvestOptics freshness: no new price sheet for {health[1]} business day(s). "
            f"Latest prices are dated {health[0]}."
        )

    moves = conn.execute(
        """
        select fund_name, nav_date, daily_return, z_score
        from analytics.mart_movement_flags
        where is_unusual and nav_date = (select max(nav_date) from analytics.mart_movement_flags)
        order by abs(z_score) desc
        limit 10
        """
    ).fetchall()
    for name, nav_date, ret, z in moves:
        messages.append(
            f"InvestOptics movement: {name} moved {float(ret) * 100:+.2f}% on {nav_date}, "
            f"about {abs(float(z)):.1f}x its usual daily range. This is a notification, not advice."
        )
    return messages
