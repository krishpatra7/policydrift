# PolicyDrift API (Phase 1)

Python FastAPI backend for PolicyDrift. Phase 1 exposes health checking and a stub policy-diff endpoint. It does not yet call an LLM, persist to PostgreSQL, or connect to the React frontend.

## Setup

From the `backend` directory:

```bash
python -m venv .venv
```

Activate the virtual environment:

- Windows PowerShell: `.\.venv\Scripts\Activate.ps1`
- macOS / Linux: `source .venv/bin/activate`

Install dependencies:

```bash
pip install -r requirements.txt
```

Copy environment defaults (optional; the app also has built-in defaults):

```bash
copy .env.example .env
```

On macOS / Linux:

```bash
cp .env.example .env
```

Do not put real credentials in `.env`. `.env` is gitignored.

## Run the API

From `backend`:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health: `GET http://127.0.0.1:8000/health`
- Policy diff: `POST http://127.0.0.1:8000/api/policy-diff`
- Interactive docs: `http://127.0.0.1:8000/docs`

Example:

```bash
curl -X POST http://127.0.0.1:8000/api/policy-diff ^
  -H "Content-Type: application/json" ^
  -d "{\"old_policy\": \"30-day returns\", \"new_policy\": \"14-day returns\"}"
```

## Tests

From `backend`:

```bash
pytest
```

## Phase 1 notes

- `POST /api/policy-diff` is served by `StubPolicyDiffService`. Identical policy texts return an empty change list; otherwise a small deterministic example is returned.
- Replace the stub in `app/services/policy_diff.py` with an LLM implementation in Phase 2 without changing the request/response models.
- Database code should later live under `app/db/`.
