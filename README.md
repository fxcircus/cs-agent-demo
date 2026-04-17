# CS Agent Demo

A full-stack Customer Success analytics dashboard that compares contract entitlements against actual product usage and surfaces breaches, churn signals, and renewal risk.

This repo is a **demo/portfolio** version of a production system I built. All companies, usage numbers, CSMs, and trend data are fictional. See [ARCHITECTURE.md](ARCHITECTURE.md) for how the demo maps to the real system.

---

## Screenshots

![Dashboard](docs/screenshots/dashboard.png)
![Client View](docs/screenshots/client_view.png)
![Client Detail](docs/screenshots/client_detail.png)
![CSM View](docs/screenshots/csm_view.png)

---

## Run it in 60 seconds

```bash
# 1. Install frontend deps
cd web && npm install && cd ..

# 2. Start the React app (reads web/public/demo_data.csv directly)
cd web && npm start
```

Open http://localhost:3000. The dashboard auto-loads the demo CSV and shows the 10 fictional companies with deliberately seeded CS scenarios.

**Optional — start the mock backend too:**

```bash
cd mock_backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8080
```

The frontend will prefer the backend when it's running (and fall back to the static CSV when it isn't).

---

## Regenerate the demo data

```bash
python3 data_pipeline/generate_demo_csv.py
# → writes to web/public/demo_data.csv
```

The fictional companies, scenarios, and trend seeds live in [`data_pipeline/fixtures/fictional_companies.json`](data_pipeline/fixtures/fictional_companies.json). Edit that file to reshape the demo.

---

## What the dashboard shows

**Three views:**
- **Dashboard** — breach summary, ARR-by-plan, regional distribution, top overages. Every chart is clickable and filters the Client View.
- **Client View** — per-company breakdown with contract vs usage triplets, notes, tasks, and 12-month MAU/MAT trend charts with breach-line overlays.
- **CSM View** — customer-success-manager-scoped portfolio with quarterly grouping, renewal calendar, and tasks.

**The 10 fictional companies** (all names are real-world-movie/TV fiction):

| Company                 | Plan       | CSM            | What the dashboard will say |
| ----------------------- | ---------- | -------------- | --------------------------- |
| Acme Cloud              | Enterprise | Ellen Ripley   | 50% MAU overage — upsell conversation |
| Hooli                   | Enterprise | Ellen Ripley   | Using white-label + federation without entitlement |
| Initech Software        | Enterprise | Roy Daniel     | Clean account, renewal in Q3 |
| Pied Piper              | Scale      | Ellen Ripley   | MAT breach + 5%/mo growth (expansion opportunity) |
| Dunder Mifflin Digital  | Enterprise | Roy Daniel     | SSO + SCIM over contract |
| Globex Corporation      | Scale      | Don Draper     | MAU down 12% MoM — churn risk |
| Massive Dynamic         | Enterprise | Don Draper     | Renewal in 30 days, multi-env |
| Stark Industries        | Enterprise | Roy Daniel     | Seat breach (+32%) |
| Cyberdyne Systems       | Scale      | Roy Daniel     | White-label UI without entitlement |
| Wonka Industries        | Growth     | Don Draper     | Under-utilizing — downsell candidate |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  data_pipeline/                                             │
│  generate_demo_csv.py  →  web/public/demo_data.csv          │
│    ├ fixtures/fictional_companies.json                      │
│    ├ utils/breach_calculator.py                             │
│    ├ utils/mock_trend_generator.py                          │
│    └ utils/csv_writer.py                                    │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│  mock_backend/   (FastAPI, port 8080, optional)             │
│    /api/csv/latest, /api/csv/download                       │
│    /hubspot/status, /notes, /tasks-optimized                │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│  web/   (React + TypeScript, port 3000)                     │
│    Dashboard  ClientView  CSMView                           │
│    MAUTrend / MATTrend (Recharts)                           │
│    NotesTab / TaskCard / PersonalTasks (localStorage)       │
│    MockAuthProvider  (stands in for Frontegg SSO)           │
└─────────────────────────────────────────────────────────────┘
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the mapping between each demo component and its production counterpart (HubSpot, MySQL, Snowflake, S3, App Runner, CloudFront, Frontegg).

---

## What's fictional vs. real

| Demo feature                  | Real implementation (not in this repo)                          |
| ----------------------------- | --------------------------------------------------------------- |
| CSV from fixture JSON         | HubSpot REST API + 4-region MySQL cluster + Snowflake           |
| FastAPI mock backend          | Node.js/Express on AWS App Runner, S3-backed CSV hosting        |
| `MockAuthProvider`            | Frontegg SSO (OAuth, tenant management, Admin Portal)           |
| `mockHubspotService` (localStorage) | Real HubSpot CRM notes & tasks with OAuth 2.0 token refresh |
| Static React hosting (npm start) | S3 + CloudFront, HTTPS, cache invalidation on deploy         |

The CSV schema, breach-calculation logic, UI components, and interaction model are **identical** to the production system. Only the data sources and auth/deploy plumbing are stubbed.

---

## Stack

- **Frontend**: React 18, TypeScript, Recharts, Papaparse, react-router, react-toastify
- **Pipeline**: Python 3.11+ (stdlib only — zero runtime deps)
- **Mock backend**: FastAPI + Uvicorn

---

## License

MIT — see [LICENSE](LICENSE).
