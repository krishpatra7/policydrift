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
- Test execution: `POST http://127.0.0.1:8000/api/execute-tests`
- Regression classification: `POST http://127.0.0.1:8000/api/classify-regressions`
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

Internally, `TestCaseGenerationService` first runs the same semantic policy diff used by `/api/policy-diff`, then passes the detected changes to the provider as grounding context for test-case generation. This reuses the `LLMProvider` interface: the stub provider returns a deterministic demo set with no network calls, and the OpenAI provider uses the Responses API's structured output (`text_format=TestCaseGenerationResponse`). Generated test cases are required to be grounded in the supplied policy text — the prompt explicitly forbids inventing SLAs, escalation procedures, refund processing, or other behavior not stated in the policies. A provider failure or output that fails schema validation raises an error rather than returning a fabricated result.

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

`TestExecutionService` reuses the `LLMProvider` interface via a new `execute_policy_scenario(policy, scenario)` method: the stub provider extracts day-window rules from the policy text with a small deterministic heuristic (no network calls), and the OpenAI provider uses the Responses API's structured output (`text_format=PolicyExecutionResult`). A provider failure or output that fails schema validation raises an error rather than returning a fabricated result. Execution runs sequentially, one provider call per policy version per test case — see the note on call volume below.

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
