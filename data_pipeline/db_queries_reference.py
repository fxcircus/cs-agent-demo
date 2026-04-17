"""
Reference-only pseudo-SQL showing the *shape* of queries the production pipeline
runs, without exposing any real schema, column names, or multi-tenant layout.

The production app (`DB/db_queries.py`) executes these across FOUR MySQL
regions (EU, US, CA, AU, UK) in parallel, against two database clusters per
region (main + identity), and combines the results in Python. That code is
proprietary and not included here — but the pattern is illustrated below so a
reader understands the scope of the real system.

Nothing in this file executes. It's documentation that happens to live in a
`.py` for syntax highlighting.
"""

# ---------------------------------------------------------------------------
# Vendor resolution (run against each region until the vendor is found)
# ---------------------------------------------------------------------------
GET_VENDOR_FROM_TENANT = """
    /* Resolve which region + vendor_id corresponds to a given tenant UUID. */
    /* Real schema names redacted — treat these as illustrative placeholders. */
    SELECT v.vendor_id, v.environment
      FROM <vendors_table> v
     WHERE v.tenant_id = %(tenant_id)s
     LIMIT 1;
"""


# ---------------------------------------------------------------------------
# Usage metrics — run against the "main" database of the resolved region
# ---------------------------------------------------------------------------
MAIN_DB_QUERIES = {
    "monthly_active_users": """
        /* Distinct users who authenticated in the last 30 days. */
        SELECT COUNT(DISTINCT <user_id_col>) AS mau
          FROM <auth_events>
         WHERE vendor_id = %(vendor_id)s
           AND event_ts >= NOW() - INTERVAL 30 DAY
           AND event_type = 'LOGIN_SUCCESS';
    """,
    "monthly_active_tenants": """
        /* Distinct tenants with at least one active user in the last 30 days. */
        SELECT COUNT(DISTINCT <tenant_col>) AS mat
          FROM <auth_events>
         WHERE vendor_id = %(vendor_id)s
           AND event_ts >= NOW() - INTERVAL 30 DAY;
    """,
    "seats": """
        SELECT COUNT(*) AS seats
          FROM <users_table>
         WHERE vendor_id = %(vendor_id)s
           AND status = 'active';
    """,
    "custom_roles": """
        SELECT COUNT(*) AS roles
          FROM <roles_table>
         WHERE vendor_id = %(vendor_id)s
           AND is_system = 0;
    """,
    "feature_flags_in_use": """
        SELECT COUNT(DISTINCT flag_id) AS feature_flags
          FROM <feature_flag_evaluations>
         WHERE vendor_id = %(vendor_id)s
           AND eval_ts >= NOW() - INTERVAL 30 DAY;
    """,
    "multi_apps": """
        SELECT COUNT(*) AS apps FROM <apps_table> WHERE vendor_id = %(vendor_id)s;
    """,
    # ... ~20 more queries covering sub-organizations, groups, invite_links,
    #     the plan catalog, concurrent_sessions, and a boolean check per
    #     security feature.
}


# ---------------------------------------------------------------------------
# Identity / auth metrics — run against the "identity" database of the region
# ---------------------------------------------------------------------------
IDENTITY_DB_QUERIES = {
    "sso_connections": """
        SELECT COUNT(*) AS sso
          FROM <sso_configs>
         WHERE vendor_id = %(vendor_id)s
           AND is_active = 1;
    """,
    "scim_connections": """
        SELECT COUNT(*) AS scim
          FROM <scim_configs>
         WHERE vendor_id = %(vendor_id)s
           AND is_active = 1;
    """,
    "mfa_users": """
        SELECT COUNT(DISTINCT user_id) AS mfa
          FROM <mfa_enrollments>
         WHERE vendor_id = %(vendor_id)s;
    """,
    "bot_detection_enabled": """
        SELECT enabled
          FROM <security_settings>
         WHERE vendor_id = %(vendor_id)s
           AND feature = 'BOT_DETECTION';
    """,
    # ... per-feature boolean queries for each security feature
}


# ---------------------------------------------------------------------------
# Snowflake queries for long-range trend data (MAU / MAT 12-month history)
# ---------------------------------------------------------------------------
SNOWFLAKE_TREND_QUERY = """
    /* Monthly distinct-user rollup for the last 13 months. */
    /* Current month is filtered out client-side because it's partial. */
    SELECT DATE_TRUNC('MONTH', event_ts)::DATE AS month_key,
           vendor_id,
           COUNT(DISTINCT user_id)              AS mau
      FROM <warehouse>.<schema>.<auth_events_fact>
     WHERE vendor_id IN (%(vendor_ids)s)        /* list of vendor_ids from CSV */
       AND event_ts >= DATEADD(MONTH, -13, CURRENT_DATE)
     GROUP BY 1, 2
     ORDER BY 1;
"""
