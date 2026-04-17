# Architecture — Demo vs. Production

This document maps every component in the demo to its production equivalent in the real CS Agent system, and explains what was deliberately simplified.

---

## Production architecture (reference)

```mermaid
flowchart LR
    subgraph "Data sources"
      HS[HubSpot CRM<br/>companies, contracts, CSMs]
      SF[Snowflake<br/>13-month MAU/MAT rollup]
      MYSQLEU[(MySQL EU<br/>main + identity)]
      MYSQLUS[(MySQL US<br/>main + identity)]
      MYSQLCA[(MySQL CA<br/>main + identity)]
      MYSQLAU[(MySQL AU<br/>main + identity)]
    end

    subgraph "Pipeline (Python, scheduled)"
      APP[app.py orchestrator]
      APP --> HSfetch[HubSpot pagination]
      APP --> DBfetch[Parallel vendor resolution<br/>+ per-region usage queries]
      APP --> SFfetch[Snowflake batch enhance]
      APP --> CSV[(CSV output)]
    end

    HS --> HSfetch
    MYSQLEU --> DBfetch
    MYSQLUS --> DBfetch
    MYSQLCA --> DBfetch
    MYSQLAU --> DBfetch
    SF --> SFfetch

    CSV --> S3[(Private S3 bucket)]

    subgraph "Runtime (AWS, Frontegg-gated)"
      APR[Node.js on App Runner<br/>HubSpot OAuth + CSV proxy]
      CF[CloudFront + S3<br/>React static hosting]
    end

    S3 --> APR
    APR --> CF
    FE[Frontegg SSO] --> CF
    CF --> USER((CSM user))
```

## Demo architecture

```mermaid
flowchart LR
    FIX[fixtures/fictional_companies.json]
    PIPE[data_pipeline/generate_demo_csv.py]
    FIX --> PIPE

    PIPE --> DEMOCSV[(web/public/demo_data.csv)]

    subgraph "Optional backend"
      MB[mock_backend/main.py<br/>FastAPI on :8080]
    end

    DEMOCSV --> MB
    DEMOCSV --> WEB

    subgraph "Frontend (React, :3000)"
      WEB[web/ — Dashboard, ClientView, CSMView]
      MOCKAUTH[MockAuthProvider]
      MOCKHS[mockHubspotService<br/>localStorage]
    end

    MB --> WEB
    MOCKAUTH --> WEB
    MOCKHS --> WEB
```

---

## Component-by-component mapping

| Production component                               | Demo replacement                                       | Notes |
| -------------------------------------------------- | ------------------------------------------------------ | ----- |
| `app.py` — orchestrates HubSpot → DB → Snowflake → CSV | `data_pipeline/generate_demo_csv.py`               | Same CSV schema, synthesized inputs |
| `hubspot/fetch_hubspot_data.py` (REST pagination + OAuth) | `fictional_companies.json` fixture              | One JSON file seeds 10 companies |
| `DB/db_queries.py` (~30 queries × 4 regions)       | `data_pipeline/db_queries_reference.py` (pseudo-SQL)   | Comments only — illustrates shape without exposing schema |
| `utils/data_processor.py` breach logic             | `data_pipeline/utils/breach_calculator.py`             | Same PAID/USE/DIFF triplet semantics |
| `snowflake/batch_snowflake_update.py` 12-month fetch | `data_pipeline/utils/mock_trend_generator.py`        | 3-knob synthesizer (base, growth%, volatility) with Gaussian noise |
| `scripts/upload_latest_csv.py` → S3                | *(removed)*                                            | Demo reads from local disk |
| `backend/apprunner/server.js` (Node/Express)       | `mock_backend/main.py` (FastAPI)                       | Same endpoint shapes, no real OAuth |
| Frontegg SSO (`@frontegg/react`)                   | `web/src/auth/MockAuthProvider.tsx`                    | Signature-compatible so swap-back is one import |
| HubSpot OAuth + token refresh                      | `web/src/services/hubspotService.ts` (localStorage)    | Same public API, no network |
| S3 + CloudFront + invalidation                     | `npm start` dev server                                 | Deploy-to-prod is out of scope for a demo |
| `scripts/deploy-production.sh`, `aws/*.yml`        | *(removed)*                                            | |

---

## What was *not* changed

The React UI components, the breach-detection semantics, the contract-vs-usage triplet logic, the per-plan feature entitlement matrix, and the MAU/MAT trend visualization are structurally identical to the production code. Metric **column names** have been renamed to generic CIAM terms (e.g. Frontegg's "MultiApps" → "Applications", "Custom loginBox" → "Custom login UI") so the schema reads as vendor-neutral, but the layout — base fields → per-metric `PAID`/`USE`/`DIFF` triplets → `Emails` / `MAU_TREND` / `MAT_TREND` trailing block — is unchanged. Interviewers looking at the frontend are looking at the real thing; only the data underneath, the metric terminology, and the auth wrapper around it are genericized or simulated.

---

## Why a mock backend at all?

A purely-static demo would work (the React app falls back to reading `public/demo_data.csv` directly if no backend is reachable), but the mock backend is there to:

1. Show the API-boundary design: CSV-download endpoint is separate from auth, metadata is separate from content.
2. Give interviewers an auto-generated Swagger UI at `/docs`.
3. Demonstrate that the frontend's CSV loader is real — it tries the backend first, then falls back — exactly as the production client does against S3-via-AppRunner.

---

## Known demo-mode behaviors

- **Current-month MAU trend is filtered out** (same as production) because partial-month data misleads the eye. The trend shows 12 most-recent *completed* months.
- **Notes and personal tasks persist per browser only**. Clear site data to reset to the seeded examples.
- **`MockAuthProvider` provides a single hardcoded user** (Roy Daniel). Real app has Frontegg tenant isolation.
- **No rate limiting, no audit logging, no sensitive-data redaction** on the mock backend — those live one layer up in the production stack.
