"""
Synthesize realistic 12-month MAU/MAT trend series.

Production: this data comes from Snowflake via `snowflake/batch_snowflake_update.py`,
which queries historical monthly aggregates per vendor_id.

Demo: we synthesize a plausible series from three knobs per metric:
  - base:          starting value 12 months ago
  - growth_pct:    month-over-month growth percentage (negative = churning)
  - volatility:    stddev of the multiplicative noise applied each month

Output shape matches what the React MAU/MAT trend components expect.
"""

from __future__ import annotations

import random
from datetime import date
from typing import List, Dict


def _month_key(year: int, month: int) -> str:
    return f"{year:04d}-{month:02d}"


def _previous_months(n: int, today: date | None = None) -> List[str]:
    """Return the N most recent completed months (oldest first), excluding current."""
    if today is None:
        today = date.today()
    months: List[str] = []
    y, m = today.year, today.month
    # Skip current month (partial data) — start from previous month
    for _ in range(n):
        m -= 1
        if m == 0:
            m = 12
            y -= 1
        months.append(_month_key(y, m))
    months.reverse()
    return months


def generate_trend(
    base: float,
    growth_pct: float,
    volatility: float,
    months: int = 12,
    metric_key: str = "mau",
    seed: int | None = None,
) -> List[Dict[str, int | str]]:
    """
    Generate a 12-month time series.

    growth_pct is monthly compounding (e.g. 2.5 => +2.5%/month).
    volatility is stddev of a multiplicative noise factor per month.
    """
    rng = random.Random(seed)
    keys = _previous_months(months)
    series: List[Dict[str, int | str]] = []
    value = float(base)
    for k in keys:
        noisy = value * (1 + rng.gauss(0, volatility))
        noisy = max(0.0, noisy)
        series.append({"month": k, metric_key: int(round(noisy))})
        value = value * (1 + growth_pct / 100.0)
    return series
