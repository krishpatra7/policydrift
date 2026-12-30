# PolicyDrift API

Python FastAPI backend for PolicyDrift. It persists completed evaluation runs to PostgreSQL and is fully integrated with the TanStack Start frontend — every screen reads live data from this API. See the root [README](../README.md) for the end-to-end architecture, the verified demo, and the `Verification status` distinction between the deterministic stub provider and live OpenAI evaluation.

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

## PostgreSQL setup (Phase 6 persistence)

The API persists completed evaluation runs to PostgreSQL via SQLAlchemy 2.x + psycopg (v3), with Alembic managing schema migrations. See **Why this stack** below.

Start a local PostgreSQL with the provided compose file:

```bash
docker compose up -d
```

This runs `postgres:16` with database `policydrift`, user `policydrift`, password `policydrift` (LOCAL DEVELOPMENT ONLY — never used outside your machine), matching the default `DATABASE_URL` baked into `app/core/config.py` and documented in `.env.example`:

```
DATABASE_URL=postgresql+psycopg://policydrift:policydrift@localhost:5432/policydrift
```

Override `DATABASE_URL` in your own `.env` if you're pointing at a different database. `backend/.env` is never read or modified by tooling other than your own edits.

Apply migrations:

```bash
alembic upgrade head
```

Stop Postgres:

```bash
docker compose down
```

Add `-v` to also delete the local data volume (`docker compose down -v`).

### Why this stack

SQLAlchemy 2.x + Alembic + psycopg is the standard, well-supported combination for a FastAPI + PostgreSQL project — nothing in the existing Phase 1-5 code (plain Pydantic models, provider-pattern services) suggested a different fit. SQLAlchemy's dialect-agnostic `Uuid` and `JSON` column types are what let the same ORM models run against both PostgreSQL (native `UUID`/`JSONB`) in development/production and SQLite in tests, without a translation layer.

## Run the API

From `backend`:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health: `GET http://127.0.0.1:8000/health`
- Policy diff: `POST http://127.0.0.1:8000/api/policy-diff`
- Test-case generation: `POST http://127.0.0.1:8000/api/test-cases`
- Test execution: `POST http://127.0.0.1:8000/api/execute-tests`
- Regression classification: `POST http://127.0.0.1:8000/api/classify-regressions`
- Persist a run: `POST http://127.0.0.1:8000/api/runs`
- Run history: `GET http://127.0.0.1:8000/api/runs`
- Run detail: `GET http://127.0.0.1:8000/api/runs/{run_id}`
- Delete a run: `DELETE http://127.0.0.1:8000/api/runs/{run_id}`
- Interactive docs: `http://127.0.0.1:8000/docs`

## Tests

From `backend`:

```bash
pytest
```

Tests mock any non-stub provider and must not call a paid API. Run-persistence tests use a fresh in-memory SQLite database per test (see `tests/conftest.py`'s `db_session` fixture) instead of a real PostgreSQL server — see **Test database behavior** below.

## Policy diff providers

`POST /api/policy-diff` validates input, then `PolicyDiffService` calls an `LLMProvider`.

- `LLM_PROVIDER=stub` (default): deterministic demo, no paid calls. It parses a small closed grammar for returns policies and derives every change from the supplied text. Text it cannot parse, or a change whose intent it cannot judge, raises `LLMUnsupportedInputError` (`422`) rather than returning a guess. Equivalent rewordings return no changes.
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
      "expected_old_decision": "ALLOW",
      "expected_new_decision": "DENY",
      "rationale": "..."
    }
  ]
}
```

- `AFFECTED` test cases describe a scenario whose expected **decision** (`ALLOW`/`DENY`/`UNKNOWN`) should change between the old and new policy: `expected_old_decision != expected_new_decision`.
- `INVARIANT` test cases describe a scenario whose expected **decision** must stay the same despite the policy update: `expected_old_decision == expected_new_decision`. This holds even when the underlying rule text changed or gained a new exception — what matters is whether the observable decision moved, not whether the source rule did. `TestCase` validates this invariant and rejects a mismatched combination (e.g. an `AFFECTED` case whose two expected decisions are identical).
- `expected_old_behavior` / `expected_new_behavior` are free-form explanatory strings (useful for a UI). `expected_old_decision` / `expected_new_decision` are the structured `ALLOW` | `DENY` | `UNKNOWN` counterpart of those strings, generated directly by the model alongside them. Phase 5's regression classifier compares these structured fields against Phase 4's observed decisions — it never parses the free-form strings.

Internally, `TestCaseGenerationService` first runs the same semantic policy diff used by `/api/policy-diff`, then passes the detected changes to the provider as grounding context for test-case generation. This reuses the `LLMProvider` interface: the stub provider derives its cases from the parsed day-count windows with no network calls, and the OpenAI provider uses the Responses API's structured output (`text_format=TestCaseGenerationResponse`). Generated test cases are required to be grounded in the supplied policy text — the prompt explicitly forbids inventing SLAs, escalation procedures, refund processing, or other behavior not stated in the policies. A provider failure or output that fails schema validation raises an error rather than returning a fabricated result.

## Test execution

`POST /api/execute-tests` takes an old/new policy pair plus a caller-supplied list of test cases (in the same shape `/api/test-cases` returns — this endpoint does not regenerate them) and executes each test case's scenario against a minimal **Policy Agent** abstraction, once under the old policy and once under the new policy:

```json
{
  "old_policy": "...",
  "new_policy": "...",
  "test_cases": [ { "id": "affected-1", "scenario": "...", "...": "..." } ]
}
```

Response:

```json
{
  "executions": [
    {
      "test_case_id": "affected-1",
      "old_policy_result": {
        "decision": "ALLOW",
        "explanation": "...",
        "policy_evidence": "..."
      },
      "new_policy_result": {
        "decision": "DENY",
        "explanation": "...",
        "policy_evidence": "..."
      }
    }
  ]
}
```

`decision` is one of `ALLOW`, `DENY`, or `UNKNOWN`. The policy agent is instructed to use **only** the supplied policy text — it must not invent company procedures, refund mechanics, SLAs, or customer-service rules — and must return `UNKNOWN` rather than guess when the policy does not determine an answer.

This phase only produces **observed** behavior under each policy version; it does not compare that behavior to the test case's `expected_old_behavior` / `expected_new_behavior` or classify regressions. That comparison is Phase 5.

`TestExecutionService` reuses the `LLMProvider` interface via a new `execute_policy_scenario(policy, scenario)` method: the stub provider applies the day-count windows it parsed from the policy text and returns `UNKNOWN` if the policy or scenario falls outside its grammar (no network calls), and the OpenAI provider uses the Responses API's structured output (`text_format=PolicyExecutionResult`). A provider failure or output that fails schema validation raises an error rather than returning a fabricated result. Execution runs sequentially, one provider call per policy version per test case.

## Regression classification

`POST /api/classify-regressions` takes caller-supplied test cases (Phase 3 shape, including `expected_old_decision` / `expected_new_decision`) and caller-supplied executions (Phase 4 shape). **It makes zero LLM calls.** It does not regenerate policies, test cases, or executions — it purely compares structured values already produced by earlier phases:

```json
{
  "test_cases": [ { "id": "affected-1", "expected_old_decision": "ALLOW", "expected_new_decision": "DENY", "...": "..." } ],
  "executions": [ { "test_case_id": "affected-1", "old_policy_result": { "decision": "ALLOW", "...": "..." }, "new_policy_result": { "decision": "DENY", "...": "..." } } ]
}
```

Response:

```json
{
  "results": [
    {
      "test_case_id": "affected-1",
      "test_type": "AFFECTED",
      "expected_old_decision": "ALLOW",
      "expected_new_decision": "DENY",
      "observed_old_decision": "ALLOW",
      "observed_new_decision": "DENY",
      "classification": "EXPECTED_CHANGE",
      "passed": true,
      "reason": "Observed behavior matched the expected policy transition."
    }
  ],
  "summary": {
    "total_tests": 1,
    "passed_tests": 1,
    "failed_tests": 0,
    "expected_changes": 1,
    "stable_behaviors": 0,
    "unexpected_regressions": 0,
    "pre_existing_failures": 0,
    "unresolved": 0,
    "regression_rate": 0.0
  }
}
```

### Why this step needs no LLM

By the time this endpoint runs, all of the reasoning has already happened upstream: the policy diff determined *what* changed semantically, test-case generation determined the *expected* old/new decision, and test execution determined the *observed* old/new decision under each policy version. Comparing those four already-structured `ALLOW`/`DENY`/`UNKNOWN` values is deterministic application logic — `RegressionClassificationService` (`app/services/regression_classification.py`) does it with plain conditionals, no model call, no network call. This is the architectural point of Phase 5: **LLMs handle semantic interpretation and scenario generation; regression classification is deterministic once PolicyDrift has structured expected and observed decisions.**

### Classification rules

`RegressionClassification` is one of `EXPECTED_CHANGE`, `STABLE`, `UNEXPECTED_REGRESSION`, `PRE_EXISTING_FAILURE`, or `UNRESOLVED`. For each test case, the rules are applied in this order:

1. **UNRESOLVED** — the observed old-policy or new-policy decision is `UNKNOWN`. The policy agent could not reach a grounded answer, so pass/fail is reported as indeterminate rather than guessed.
2. **PRE_EXISTING_FAILURE** — the observed old-policy decision does not match the expected old-policy decision. The agent was already wrong before the policy changed, so this is not blamed on the new policy.
3. **UNEXPECTED_REGRESSION** — (old side matched) but the observed new-policy decision does not match the expected new-policy decision.
4. **EXPECTED_CHANGE** — the test is `AFFECTED` and both observed decisions matched both expected decisions.
5. **STABLE** — the test is `INVARIANT` and both observed decisions matched both expected decisions.

Steps 4 and 5 apply the same match/match outcome under a different name depending on the test's declared intent (`AFFECTED` vs. `INVARIANT`).

`test_type` is defined by observable decision behavior, not by whether the underlying rule text changed, and `TestCase` enforces this: `AFFECTED` requires `expected_old_decision != expected_new_decision`, and `INVARIANT` requires `expected_old_decision == expected_new_decision` (violating either raises a validation error). A rule can gain new wording, or an entirely new exception, while still resolving to the same decision — that scenario is `INVARIANT`, not `AFFECTED`. For example, if premium customers were `ALLOW` under the old policy and the new policy adds an explicit premium-customer exception that still resolves to `ALLOW`, that test case is `INVARIANT`: the rule text changed, but the decision an AI policy agent should reach did not, so PolicyDrift must guard against that decision drifting — which is exactly what an `INVARIANT` case is for.

### Summary metrics

- `total_tests`, `passed_tests`, `failed_tests` — `passed` is true only for `EXPECTED_CHANGE` and `STABLE`.
- `expected_changes`, `stable_behaviors`, `unexpected_regressions`, `pre_existing_failures`, `unresolved` — per-classification counts.
- `regression_rate` = `unexpected_regressions / total_tests` (`0.0` when there are no tests). This denominator is deliberately *all* tests, not just failed ones, so the rate reads as "share of all tested behaviors that regressed," not "share of failures that were regressions."

### Request validation

`ClassifyRegressionsRequest` validates the supplied `test_cases` and `executions` together and rejects (`422`) rather than silently dropping or mismatching data when:

- a `test_case` id is duplicated,
- an execution's `test_case_id` is duplicated,
- an execution references a `test_case_id` that is not in `test_cases`,
- a `test_case` has no matching execution.

## Run persistence (Phase 6)

Everything above disappears after the HTTP response — Phase 6 adds a durable concept of a PolicyDrift **run**: one complete comparison/evaluation session (old/new policy, detected changes, generated test cases, executions, and regression results), persisted relationally in PostgreSQL.

This phase does **not** invoke the OpenAI pipeline automatically. It persists results the caller already produced from `/api/policy-diff`, `/api/test-cases`, `/api/execute-tests`, and `/api/classify-regressions`.

### Data model

```
EvaluationRun (1) ──< (N) PolicyChangeRecord
EvaluationRun (1) ──< (N) TestCaseRecord ──1:1── ExecutionRecord
                                          └─1:1── RegressionResultRecord
```

- **EvaluationRun** — `id` (UUID), `name`, `old_policy`, `new_policy`, `status`, `created_at`/`updated_at`, and denormalized summary counters (`total_tests`, `passed_tests`, `unexpected_regressions`, `regression_rate`, etc.) copied from the regression summary at write time so the run-history list never has to join or aggregate.
- **PolicyChangeRecord** — one row per detected policy change (`rule_name`, `change_type`, `old_text`/`new_text`, `impact`). `expected_affected_behaviors` is the one naturally list-shaped field, stored as JSONB (JSON on SQLite).
- **TestCaseRecord** — one row per generated test case, carrying the *expected* old/new decisions. Unique on `(run_id, test_case_id)`.
- **ExecutionRecord** — 1:1 with `TestCaseRecord`; the *observed* old/new decisions, explanations, and policy evidence.
- **RegressionResultRecord** — 1:1 with `TestCaseRecord`; classification, `passed`, `reason`, and observed decisions. It does not re-store the expected decisions or `test_type` already owned by `TestCaseRecord` — each fact is stored once and joined on read.

In plain English: each run is one row with four kinds of children hanging off it — what changed in the policy, what tests were generated to probe those changes, what the AI agent actually did under each policy version, and how that observed behavior was judged. Nothing is duplicated between tables; the API layer (not the schema) reconstitutes a full run into the same shapes the live pipeline endpoints already return.

### Endpoints

- **`POST /api/runs`** — persists one complete run transactionally. Body: `{ name?, old_policy, new_policy, policy_changes, test_cases, executions, regression }` (the last four are the response shapes of the corresponding Phase 1-5 endpoints). Returns `{ id, created_at, status, summary }`.
- **`GET /api/runs`** — lightweight run history, newest first: `id`, `name`, `status`, timestamps, `policy_change_count`, and summary counters. No policy documents or nested records.
- **`GET /api/runs/{run_id}`** — full detail: `old_policy`, `new_policy`, `policy_changes`, `test_cases`, `executions`, and `regression` (results + summary) — the same Pydantic shapes as the live endpoints. `404` for an unknown ID.
- **`DELETE /api/runs/{run_id}`** — deletes a run and its children (cascade). `204` on success, `404` if not found.

### Transaction flow

`RunService.create_run` (`app/services/run_service.py`) builds the entire ORM object graph in memory — the `EvaluationRun` plus its `PolicyChangeRecord` and `TestCaseRecord` (with nested `ExecutionRecord`/`RegressionResultRecord`) children, wired via SQLAlchemy relationships — then calls `session.add(run)` once and `session.commit()` once. SQLAlchemy flushes every row for every table in that single transaction, so either all of it lands or none of it does: if `commit()` raises (any `SQLAlchemyError`), the service rolls back and raises `RunPersistenceError`, which a FastAPI exception handler in `app/main.py` turns into a `500` — no partial run is ever left behind. Before any of that, `RunCreateRequest` (Pydantic) validates cross-references between `test_cases`, `executions`, and `regression.results` (duplicate/unknown/missing IDs) and rejects with `422` before touching the database at all.

### Test database behavior

Automated tests never require a real PostgreSQL server. `tests/conftest.py`'s `db_session` fixture spins up a fresh **in-memory SQLite** database per test, creates all tables from the same SQLAlchemy models used against PostgreSQL, and overrides the `get_db` FastAPI dependency for the duration of that test. This is possible because the ORM models use SQLAlchemy's dialect-agnostic `Uuid` and `JSON`/`JSONB`-with-SQLite-variant column types rather than PostgreSQL-only types. SQLite-backed tests verify the relational structure, transaction rollback, and API contract; they do not prove PostgreSQL-specific behavior (e.g. native `UUID`/`JSONB` storage, `ON DELETE CASCADE` enforced by the database itself rather than by the ORM). Run `alembic upgrade head` against a real PostgreSQL instance to validate the migration itself.

### Local development commands

```bash
# start Postgres
docker compose up -d

# run migrations
alembic upgrade head

# start the API
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# stop Postgres
docker compose down
```
