#!/usr/bin/env python3
"""
Generate the demo CSV the React app consumes.

Replaces the production `app.py` orchestrator which fetches HubSpot, queries
multi-region MySQL, and enhances the result with Snowflake trend data. This
simpler version reads everything from `fixtures/fictional_companies.json`.

Usage:
    python3 data_pipeline/generate_demo_csv.py                # → ./web/public/demo_data.csv
    python3 data_pipeline/generate_demo_csv.py --out path.csv # → custom path
"""

from __future__ import annotations

import argparse
import json
from datetime import date
from pathlib import Path
from typing import Dict, List

from utils.breach_calculator import compute_company_row, load_plan_defaults
from utils.csv_writer import full_headers, write_csv
from utils.mock_trend_generator import generate_trend


ROOT = Path(__file__).resolve().parent
DEFAULT_OUT = ROOT.parent / "web" / "public" / "demo_data.csv"
FIXTURE_PATH = ROOT / "fixtures" / "fictional_companies.json"


def _format_arr(arr: int) -> str:
    return f"${arr:,}"


def _format_renewal(iso: str) -> str:
    """Turn '2026-11-15' into 'Q4 November 15 (2026)' — matches production format."""
    y, m, d = iso.split("-")
    mi = int(m)
    quarter = (mi - 1) // 3 + 1
    month_names = ["January", "February", "March", "April", "May", "June",
                   "July", "August", "September", "October", "November", "December"]
    return f"Q{quarter} {month_names[mi - 1]} {int(d):02d} ({y})"


def _build_row(company: dict, plan_defaults: dict, seed: int) -> Dict[str, str]:
    base, breach_flag = compute_company_row(company, plan_defaults)

    mau_trend = generate_trend(
        base=company["trend"]["mau"]["base"],
        growth_pct=company["trend"]["mau"]["growth_pct"],
        volatility=company["trend"]["mau"]["volatility"],
        months=12,
        metric_key="mau",
        seed=seed,
    )
    mat_trend = generate_trend(
        base=company["trend"]["mat"]["base"],
        growth_pct=company["trend"]["mat"]["growth_pct"],
        volatility=company["trend"]["mat"]["volatility"],
        months=12,
        metric_key="mat",
        seed=seed + 1,
    )

    row: Dict[str, str] = {
        "Name": company["name"],
        "HubSpotID": company["hubspot_id"],
        "CSM": company["csm"],
        "Company Status": company.get("company_status", "Production"),
        "accountTenantId": company["account_tenant_id"],
        "Region": company["region"],
        "vendorId": company["vendor_id"],
        "Environment": company.get("environment", "production"),
        "Plan": company["plan"],
        "Industry": company.get("industry", "Unknown"),
        "Notes": "",
        "Renewal": _format_renewal(company["renewal_date"]),
        "ARR": _format_arr(company["arr"]),
        "Breach": str(breach_flag),
        "Emails": ", ".join(company.get("emails", [])),
        "MAU_TREND": json.dumps(mau_trend, separators=(",", ":")),
        "MAT_TREND": json.dumps(mat_trend, separators=(",", ":")),
    }
    row.update(base)
    return row


def build_rows(fixture: dict, plan_defaults: dict) -> List[Dict[str, str]]:
    rows: List[Dict[str, str]] = []
    for i, company in enumerate(fixture["companies"]):
        rows.append(_build_row(company, plan_defaults, seed=42 + i))

        # Support multi-environment companies (matches real system behavior
        # where one HubSpot account can have prod + staging environments that
        # each become their own CSV row).
        extra = company.get("extra_environment")
        if extra:
            clone = dict(company)
            clone["environment"] = extra.get("environment", "staging")
            clone["account_tenant_id"] = extra.get("account_tenant_id", company["account_tenant_id"])
            clone["vendor_id"] = extra.get("vendor_id", company["vendor_id"])
            clone["region"] = extra.get("region", company["region"])
            # Extra envs typically have lower usage
            clone["usage"] = {k: int(v * 0.35) for k, v in company["usage"].items()}
            rows.append(_build_row(clone, plan_defaults, seed=100 + i))
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT,
                        help=f"Output path (default: {DEFAULT_OUT})")
    args = parser.parse_args()

    with open(FIXTURE_PATH) as f:
        fixture = json.load(f)
    plan_defaults = load_plan_defaults()

    rows = build_rows(fixture, plan_defaults)
    write_csv(rows, args.out)

    print(f"✓ Wrote {len(rows)} rows ({len(full_headers())} columns) to {args.out}")
    print(f"  Generated on {date.today().isoformat()}")
    breaches = sum(1 for r in rows if r.get("Breach") == "1")
    print(f"  Breaching rows: {breaches}/{len(rows)}")


if __name__ == "__main__":
    main()
