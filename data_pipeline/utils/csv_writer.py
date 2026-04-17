"""
Write the demo CSV with the full metric column set.

Header order is load-bearing — DataProcessor in the React app iterates columns
ending in `_PAID` / `_USE` / `_DIFF`, so new metrics slot in cleanly, but if
you reorder or rename an existing prefix you must update the frontend's
`metricDisplayOrder` lists in ClientView.tsx and CSMView.tsx to match.
"""

from __future__ import annotations

import csv
from pathlib import Path
from typing import Iterable, Dict

BASE_HEADERS = [
    "Name", "HubSpotID", "CSM", "Company Status", "accountTenantId", "Region",
    "vendorId", "Environment", "Plan", "Industry", "Notes", "Renewal", "ARR",
    "Breach",
]

METRIC_PREFIXES = [
    "MAU", "MAT", "SSO", "SCIM",
    "Applications", "Sub_organizations", "Entitlements", "Plan_catalog",
    "Feature_flags",
    "Bot_detection", "Device_fingerprint", "Brute_force", "Breached_password",
    "Impossible_travel", "Suspicious_IPs", "Stale_user", "Email_verification",
    "Whitelabel", "User_federation", "MFA", "Custom_roles", "Seats",
    "Force_relogin", "Concurrent_sessions", "Tenant_session_policies",
    "Invite_links", "Groups", "Custom_login_UI", "IP_Domain_Restrictions",
]

TRAILING_HEADERS = ["Emails", "MAU_TREND", "MAT_TREND"]


def full_headers() -> list[str]:
    headers = list(BASE_HEADERS)
    for prefix in METRIC_PREFIXES:
        headers += [f"{prefix}_PAID", f"{prefix}_USE", f"{prefix}_DIFF"]
    headers += TRAILING_HEADERS
    return headers


def write_csv(rows: Iterable[Dict[str, str]], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    headers = full_headers()
    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=headers, extrasaction="ignore")
        writer.writeheader()
        for r in rows:
            writer.writerow({h: r.get(h, "") for h in headers})
