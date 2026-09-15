# PolicyDrift API

Python FastAPI backend for PolicyDrift. It does not yet persist to PostgreSQL, generate tests, or connect to the React frontend.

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

Keep `LLM_PROVIDER=stub` for local development. Leave `LLM_API_KEY` empty. Do not commit `.env` or real credentials.

## Run the API

From `backend`:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health: `GET http://127.0.0.1:8000/health`
- Policy diff: `POST http://127.0.0.1:8000/api/policy-diff`
- Interactive docs: `http://127.0.0.1:8000/docs`

## Tests

From `backend`:

```bash
pytest
```

Tests mock any non-stub provider and must not call a paid API.

## Policy diff providers

`POST /api/policy-diff` validates input, then `PolicyDiffService` calls an `LLMProvider`.

- `LLM_PROVIDER=stub` (default): deterministic local example. No paid calls.
- `LLM_PROVIDER=openai`: calls the OpenAI Responses API with structured output (`text_format=PolicyDiffResponse`), so replies are schema-validated by the SDK rather than parsed from prose. Requires `LLM_MODEL` and `LLM_API_KEY`. A provider failure or a response that doesn't parse into `PolicyDiffResponse` raises an error — it never fabricates a successful diff.
- Other provider names are rejected with a configuration error.

Set `LLM_PROVIDER`, `LLM_MODEL`, and `LLM_API_KEY` in `.env` only (never commit real keys; `.env` is gitignored). Automated tests always use the stub or a fake provider and never call OpenAI.
