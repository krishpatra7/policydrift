# PolicyDrift API

Python FastAPI backend for PolicyDrift. It does not yet persist to PostgreSQL or connect to the React frontend.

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
- Test-case generation: `POST http://127.0.0.1:8000/api/test-cases`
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

Set `LLM_PROVIDER`, `LLM_MODEL`, and `LLM_API_KEY` in `.env` only (never commit real keys; `.env` is gitignored). Automated tests force `LLM_PROVIDER=stub` for the whole test session (see `tests/conftest.py`) regardless of your local `.env`, so they never call OpenAI even if you have `.env` set to `openai` for manual testing.

## Test-case generation

`POST /api/test-cases` takes the same `{old_policy, new_policy}` shape as `/api/policy-diff` and returns generated evaluation test cases:

```json
{
  "test_cases": [
    {
      "id": "affected-1",
      "test_type": "AFFECTED",
      "title": "...",
      "scenario": "...",
      "source_rule": "...",
      "expected_old_behavior": "...",
      "expected_new_behavior": "...",
      "rationale": "..."
    }
  ]
}
```

- `AFFECTED` test cases describe behavior that should change between the old and new policy.
- `INVARIANT` test cases describe behavior that must stay the same despite the policy update.

Internally, `TestCaseGenerationService` first runs the same semantic policy diff used by `/api/policy-diff`, then passes the detected changes to the provider as grounding context for test-case generation. This reuses the `LLMProvider` interface: the stub provider returns a deterministic demo set with no network calls, and the OpenAI provider uses the Responses API's structured output (`text_format=TestCaseGenerationResponse`). Generated test cases are required to be grounded in the supplied policy text — the prompt explicitly forbids inventing SLAs, escalation procedures, refund processing, or other behavior not stated in the policies. A provider failure or output that fails schema validation raises an error rather than returning a fabricated result.
