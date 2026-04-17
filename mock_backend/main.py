"""
Mock FastAPI backend for CS_AGENT_DEMO.

Stands in for the production Node.js service (deployed on AWS App Runner
in the real system) which handles:
  - Serving the latest CSV from a private S3 bucket (Frontegg-auth gated)
  - HubSpot OAuth 2.0 callback + token refresh
  - Notes/Tasks CRUD proxied to the real HubSpot CRM

The mock version:
  - Reads the CSV straight from `web/public/demo_data.csv` on disk
  - Accepts any Bearer token (shows where auth would plug in)
  - Stores notes/tasks in a module-level dict (per-process; localStorage in
    the browser is the real persistence layer for the demo)

Run:
    cd mock_backend && pip install -r requirements.txt
    uvicorn main:app --reload --port 8080
"""

from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel


ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "web" / "public" / "demo_data.csv"

app = FastAPI(title="CS Agent Demo — Mock Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Auth stub — production uses Frontegg JWT validation; here we accept any
# Bearer token and simply log it. The real server rejects requests without
# a valid Frontegg-issued token whose claims include the tenant.
# ---------------------------------------------------------------------------
def require_auth(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token")
    return authorization.split(" ", 1)[1]


# ---------------------------------------------------------------------------
# CSV endpoints
# ---------------------------------------------------------------------------
@app.get("/api/csv/latest")
def csv_latest(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    require_auth(authorization)
    if not CSV_PATH.exists():
        raise HTTPException(status_code=404, detail="No CSV available — run data_pipeline/generate_demo_csv.py")
    stat = CSV_PATH.stat()
    return {
        "filename": CSV_PATH.name,
        "lastModified": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
        "size": stat.st_size,
    }


@app.get("/api/csv/download", response_class=PlainTextResponse)
def csv_download(authorization: Optional[str] = Header(None)) -> str:
    require_auth(authorization)
    if not CSV_PATH.exists():
        raise HTTPException(status_code=404, detail="No CSV available")
    return CSV_PATH.read_text(encoding="utf-8")


@app.get("/api/csv/check-update")
def csv_check_update(
    lastTimestamp: str = Query(default=""),
    authorization: Optional[str] = Header(None),
) -> Dict[str, Any]:
    require_auth(authorization)
    if not CSV_PATH.exists():
        return {"hasUpdate": False}
    stat = CSV_PATH.stat()
    current = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
    return {
        "hasUpdate": bool(lastTimestamp and lastTimestamp != current),
        "metadata": {"filename": CSV_PATH.name, "lastModified": current, "size": stat.st_size},
    }


# ---------------------------------------------------------------------------
# Mock HubSpot endpoints — in-memory store, per-process only.
# The React app mainly uses the localStorage-backed `mockHubspotService`; these
# endpoints exist so you can demo the "what the backend looks like" side too.
# ---------------------------------------------------------------------------
NOTES_STORE: Dict[str, List[Dict[str, Any]]] = {}


class NoteIn(BaseModel):
    companyId: str
    content: str
    category: str


@app.get("/hubspot/status")
def hubspot_status(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    require_auth(authorization)
    return {"connected": True, "accountName": "Demo Workspace (mock)", "portalId": "demo-portal"}


@app.get("/notes")
def get_notes(
    companyId: Optional[str] = Query(default=None),
    authorization: Optional[str] = Header(None),
) -> Dict[str, Any]:
    require_auth(authorization)
    if companyId:
        return {"notes": NOTES_STORE.get(companyId, [])}
    return {cid: {"notes": notes} for cid, notes in NOTES_STORE.items()}


@app.post("/notes")
def create_note(payload: NoteIn, authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    require_auth(authorization)
    note = {
        "id": f"mock-{datetime.now().timestamp():.0f}",
        "content": payload.content,
        "category": payload.category,
        "createdAt": datetime.now(tz=timezone.utc).isoformat(),
        "updatedAt": datetime.now(tz=timezone.utc).isoformat(),
        "createdBy": "Demo User",
    }
    NOTES_STORE.setdefault(payload.companyId, []).insert(0, note)
    return note


@app.get("/tasks-optimized")
def tasks_optimized(
    companyIds: str = Query(default=""),
    authorization: Optional[str] = Header(None),
) -> Dict[str, List[Dict[str, Any]]]:
    require_auth(authorization)
    ids = [cid.strip() for cid in companyIds.split(",") if cid.strip()]
    out: Dict[str, List[Dict[str, Any]]] = {}
    for cid in ids:
        tasks = [n for n in NOTES_STORE.get(cid, []) if n["category"] == "task"]
        if tasks:
            out[cid] = tasks
    return out


@app.get("/")
def root() -> Dict[str, str]:
    return {
        "name": "CS Agent Demo — Mock Backend",
        "csv": "/api/csv/latest",
        "docs": "/docs",
        "note": "All endpoints accept any Bearer token. See README for real-system auth details.",
    }


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", "8080"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
