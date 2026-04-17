# Mock Backend (FastAPI)

Stand-in for the production App Runner Node service. Serves the demo CSV and
mock HubSpot endpoints on `http://localhost:8080`.

```bash
cd mock_backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8080
```

Then open http://localhost:8080/docs for the auto-generated Swagger UI.

The React app (`web/`) will auto-detect the backend; if it's not running, the
frontend falls back to reading `public/demo_data.csv` directly.
