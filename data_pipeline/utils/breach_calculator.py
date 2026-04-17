"""
Compute per-metric PAID / USE / DIFF triplets and aggregate breach status.

Production: `utils/data_processor.py` pulls usage from MySQL (one query per metric
per region) and contract limits from HubSpot properties, then builds the same
triplets. Here we read both from `fictional_companies.json` directly.

A company is "breaching" if ANY numeric metric has USE > PAID, OR any feature
is marked paid=false but used=true (i.e. a paid-feature is being used without
entitlement).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, Tuple, List

CONFIG_DIR = Path(__file__).resolve().parents[2] / "config"


def load_plan_defaults() -> dict:
    with open(CONFIG_DIR / "plan_defaults.json") as f:
        return json.load(f)["plans"]


# CSV column order for features. Each entry: (csv_prefix, plan_defaults_key, numeric_default_if_true)
# - If numeric_default_if_true is not None, "true" in plan_defaults means that numeric limit.
# - For pure booleans, PAID becomes 1 or 0.
FEATURE_COLUMNS: List[Tuple[str, str | None, bool]] = [
    # csv prefix, plan_defaults key (None means always 0), is_boolean
    ("MultiApps",                        None,                         False),
    ("Hierarchies",                      "hierarchies",                False),
    ("Features",                         "features",                   False),
    ("Plans",                            "plans",                      False),
    ("Feature_flags",                    "featureFlags",               False),
    ("Bot_detection",                    "botDetection",               True),
    ("Device_fingerprint",               "deviceFingerprint",          True),
    ("Brute_force",                      "bruteForceProtection",       True),
    ("Breached_password",                "breachedPassword",           True),
    ("Impossible_travel",                "impossibleTravel",           True),
    ("Suspicious_IPs",                   "suspiciousIPs",              True),
    ("Stale_user",                       "staleUsers",                 True),
    ("Email_credibility",                "emailCredibilityCheck",      True),
    ("Whitelabel",                       "whiteLabelMode",             True),
    ("Federation_User_Pool",             "federationUserPool",         True),
    ("MFA",                              "mfa",                        False),
    ("Custom_roles",                     "customRoles",                False),
    ("Seats",                            None,                         False),
    ("Force_relogin",                    None,                         True),
    ("Concurrent_sessions",              None,                         False),
    ("Session_management_per_tenant",    "sessionManagementPerTenant", True),
    ("Invite_links",                     "inviteLinks",                False),
    ("Groups",                           "userGroups",                 False),
    ("Custom_loginBox",                  "customLoginBox",             True),
    ("IP_Domain_Restrictions",           "ipDomainRestrictions",       True),
]

# Numeric metrics appear as their own top-level block before the feature columns.
NUMERIC_HEADER_METRICS = [
    ("MAU",  "mau"),
    ("MAT",  "mat"),
    ("SSO",  "sso"),
    ("SCIM", "scim"),
]


def _resolve_paid(
    plan: str,
    plan_defaults: dict,
    defaults_key: str | None,
    is_boolean: bool,
    contract_numeric: int | None,
    override_paid: bool | int | None,
) -> int:
    """Resolve the PAID value for a feature column."""
    if override_paid is not None:
        if isinstance(override_paid, bool):
            return 1 if override_paid else 0
        return int(override_paid)

    if is_boolean:
        if defaults_key is None:
            return 0
        val = plan_defaults.get(plan, {}).get(defaults_key, False)
        return 1 if val else 0

    # Numeric column: prefer explicit contract_numeric if given.
    if contract_numeric is not None:
        return int(contract_numeric)
    if defaults_key is None:
        return 0
    val = plan_defaults.get(plan, {}).get(defaults_key, 0)
    if val == "unlimited":
        # For "unlimited" plans we represent as a large integer so DIFF stays negative.
        return 99999
    if isinstance(val, bool):
        return 1 if val else 0
    return int(val or 0)


def compute_company_row(company: dict, plan_defaults: dict) -> Tuple[Dict[str, str], int]:
    """
    Build a dict of all CSV columns (minus Name/HubSpotID/etc header block)
    for one company, plus the overall Breach flag (1 or 0).
    """
    plan = company["plan"]
    contract = company.get("contract", {})
    usage = company.get("usage", {})
    feature_overrides = company.get("feature_overrides", {})

    row: Dict[str, str] = {}
    is_breaching = False

    # Numeric top-level metrics
    for prefix, key in NUMERIC_HEADER_METRICS:
        paid = int(contract.get(key, 0))
        used = int(usage.get(key, 0))
        diff = used - paid
        row[f"{prefix}_PAID"] = str(paid)
        row[f"{prefix}_USE"] = str(used)
        row[f"{prefix}_DIFF"] = str(diff)
        if diff > 0 and paid > 0:
            is_breaching = True

    # Map CSV prefix -> contract/usage key for numeric feature columns
    numeric_key_map = {
        "MultiApps": "multi_apps",
        "Hierarchies": "hierarchies",
        "Features": "features",
        "Plans": "plans",
        "Feature_flags": "feature_flags",
        "MFA": "mfa",
        "Custom_roles": "custom_roles",
        "Seats": "seats",
        "Concurrent_sessions": "concurrent_sessions",
        "Invite_links": "invite_links",
        "Groups": "groups",
    }

    for prefix, defaults_key, is_boolean in FEATURE_COLUMNS:
        override = feature_overrides.get(_override_key(prefix))
        override_paid = override.get("paid") if override else None
        override_used = override.get("used") if override else None

        if is_boolean:
            paid = _resolve_paid(plan, plan_defaults, defaults_key, True, None, override_paid)
            if override_used is not None:
                used = 1 if override_used else 0
            else:
                # Boolean features are "used" if paid (assume customer exercises what they pay for)
                used = paid
            diff = used - paid
        else:
            contract_numeric = contract.get(numeric_key_map.get(prefix))
            paid = _resolve_paid(plan, plan_defaults, defaults_key, False, contract_numeric, override_paid)
            used = int(usage.get(numeric_key_map.get(prefix), 0)) if override_used is None else int(override_used)
            diff = used - paid

        row[f"{prefix}_PAID"] = str(paid)
        row[f"{prefix}_USE"] = str(used)
        row[f"{prefix}_DIFF"] = str(diff)

        # Any feature used without entitlement, OR numeric usage exceeds paid (excluding unlimited)
        if is_boolean and used == 1 and paid == 0:
            is_breaching = True
        elif not is_boolean and paid > 0 and paid < 99999 and diff > 0:
            is_breaching = True

    return row, (1 if is_breaching else 0)


def _override_key(prefix: str) -> str:
    """Map a CSV prefix to the key used in feature_overrides JSON."""
    mapping = {
        "Whitelabel": "whitelabel",
        "Federation_User_Pool": "federationUserPool",
        "Custom_loginBox": "customLoginBox",
        "Bot_detection": "botDetection",
        "Device_fingerprint": "deviceFingerprint",
        "Brute_force": "bruteForceProtection",
        "Breached_password": "breachedPassword",
        "Impossible_travel": "impossibleTravel",
        "Suspicious_IPs": "suspiciousIPs",
        "Stale_user": "staleUsers",
        "Email_credibility": "emailCredibilityCheck",
        "Session_management_per_tenant": "sessionManagementPerTenant",
        "IP_Domain_Restrictions": "ipDomainRestrictions",
        "Force_relogin": "forceRelogin",
    }
    return mapping.get(prefix, prefix.lower())
