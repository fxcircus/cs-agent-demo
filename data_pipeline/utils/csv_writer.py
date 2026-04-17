"""
Write the demo CSV with the exact same header set as the production app,
so the React frontend needs no changes.
"""

from __future__ import annotations

import csv
from pathlib import Path
from typing import Iterable, Dict

# Header order is load-bearing — DataProcessor in the React app reads these
# column names verbatim. Do not reorder without updating the frontend.
BASE_HEADERS = [
    "Name", "HubSpotID", "CSM", "Company Status", "accountTenantId", "Region",
    "vendorId", "Environment", "Plan", "Industry", "Notes", "Renewal", "ARR",
    "Breach",
]

METRIC_PREFIXES = [
    "MAU", "MAT", "SSO", "SCIM",
    "MultiApps", "Hierarchies", "Features", "Plans", "Feature_flags",
    "Bot_detection", "Device_fingerprint", "Brute_force", "Breached_password",
    "Impossible_travel", "Suspicious_IPs", "Stale_user", "Email_credibility",
    "Whitelabel", "Federation_User_Pool", "MFA", "Custom_roles", "Seats",
    "Force_relogin", "Concurrent_sessions", "Session_management_per_tenant",
    "Invite_links", "Groups", "Custom_loginBox", "IP_Domain_Restrictions",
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
            # Make sure every header is present, default empty string.
            writer.writerow({h: r.get(h, "") for h in headers})
