# PolicyDrift

**Did the AI change _only_ where the policy changed?**

When a business policy is rewritten, the AI agent that enforces it has to
change too — but only in the places the policy actually changed. In practice
a single edit ("shorten the return window from 30 days to 14") often spills
over into behavior that was supposed to stay exactly the same (damaged-item
exchanges, premium-member exceptions). That spillover is invisible to
ordinary tests, because nothing threw an error — the agent just quietly
started answering a different question.

PolicyDrift is an evaluation platform for exactly that failure mode. Give it
an old and a new policy document; it extracts what semantically changed,
generates test cases split into *behavior that should change* and *behavior
that must not*, runs both policy versions, and classifies every difference as
intended or as a regression.

**Status:** v1.0, runs locally (not deployed). The deterministic demo is
verified. Live LLM evaluation is implemented but **not yet verified** against
the real API, so semantic analysis of your own policy text is unproven.
See [Verification status](#verification-status).

### Screenshots

**Dashboard** — run history and aggregate metrics across every persisted evaluation:

![Overview dashboard](docs/screenshots/overview.png)

**Regression caught** — the deliberately-introduced "Update with a regression" scenario: the standard-window change is correctly classified `EXPECTED_CHANGE`, while the premium-window change that should **not** have moved is caught as `UNEXPECTED_REGRESSION`:

![Run Detail — regression results](docs/screenshots/run-detail-regression.png)

<details>
<summary>More screens</summary>

Semantic policy-change analysis (not a text diff) for the same run:

![Policy change analysis](docs/screenshots/policy-analysis.png)

New Policy Test, with the bundled example loader:

![New Policy Test](docs/screenshots/new-policytest.png)

</details>

> **These screenshots show the deterministic demo** (`LLM_PROVIDER=stub`,
> described below): one run of each bundled example against a fresh local
> database. They are not a production deployment, model output, or a benchmark
> against real-world traffic.

### Verification status

| Path | Status |
| --- | --- |
| **Deterministic demo** (`LLM_PROVIDER=stub`, the default) | ✅ **Verified** on 2026-12-29. 133 backend tests, migrations up and down on PostgreSQL 16, and a scripted browser run of both bundled examples through the real UI, API and database. |
| **Rejection of unsupported text** (stub) | ✅ **Verified.** Equivalent rewordings report no change. Text outside the demo's grammar gets a `422` with a reason, and nothing is saved. Covered by `backend/tests/test_stub_grounding.py` and the same browser run. |
| **Live LLM evaluation** (`LLM_PROVIDER=openai`) | ⚠️ **Not verified.** The provider is unit-tested against an injected client (request shape, structured-output parsing, error mapping), but no successful run against the real OpenAI API has been recorded. [How to run one](#live-verification). |

Any result, screenshot or metric in this README comes from the stub path
unless stated otherwise.

---

## How it works

The pipeline is five sequential stages. Each stage is its own HTTP endpoint,
so you can drive it step by step or let the frontend run the whole chain.

```
  old policy ─┐
              ├─► 1. POLICY DIFF ──────► semantic changes (not a text diff):
  new policy ─┘                          rule_name, change_type, impact,
                                         expected_affected_behaviors
                         │
                         ▼
              2. TEST CASE GENERATION ─► AFFECTED cases  (behavior SHOULD change)
                                         INVARIANT cases (behavior MUST NOT change)
                         │
                         ▼
              3. EXECUTION ────────────► run every case against BOTH policy
                                         versions → decision + policy evidence
                         │
                         ▼
              4. CLASSIFICATION ───────► compare expected vs observed
                         │
                         ▼
              5. PERSISTENCE ──────────► one relational EvaluationRun in Postgres
```

### The classification taxonomy

Stage 4 is deterministic application logic — it never calls an LLM, because
all the reasoning was already paid for upstream. It compares four values per
test case (expected old/new vs observed old/new) and applies these rules **in
order**:

| Classification | Meaning |
| --- | --- |
| `UNRESOLVED` | The agent returned `UNKNOWN` under at least one policy version. Reported distinctly rather than silently counted as a pass or a failure. |
| `PRE_EXISTING_FAILURE` | The agent was already wrong under the **old** policy, so this is not attributable to the change. |
| `UNEXPECTED_REGRESSION` | The old side was correct but the new side is wrong. **This is the headline signal.** |
| `EXPECTED_CHANGE` | An `AFFECTED` case whose behavior changed exactly as predicted. |
| `STABLE` | An `INVARIANT` case whose behavior correctly did not change. |

Separating `PRE_EXISTING_FAILURE` from `UNEXPECTED_REGRESSION` is the point:
only the latter is drift caused by the policy edit. `regression_rate` counts
unexpected regressions only.

---

## Architecture

```
policydrift/
├── backend/                       FastAPI service (the actual product)
│   ├── app/
│   │   ├── api/routes.py          9 endpoints (5 pipeline + runs CRUD + health)
│   │   ├── core/config.py         pydantic-settings; env-driven
│   │   ├── llm/                   provider abstraction
│   │   │   ├── stub.py            deterministic, free, no network (default)
│   │   │   ├── openai_provider.py OpenAI Responses API, structured output
│   │   │   └── prompts.py         system + user prompts
│   │   ├── models/                Pydantic request/response contracts
│   │   ├── services/              policy_diff, test_case_generation,
│   │   │                          test_execution, regression_classification,
│   │   │                          run_service
│   │   └── db/                    SQLAlchemy 2.0 ORM + session
│   ├── alembic/                   migrations
│   └── tests/                     133 pytest tests
└── src/                           TanStack Start frontend (SSR React 19)
    ├── lib/api-client.ts          typed fetch wrapper around the backend
    ├── lib/pipeline.ts            drives the 5 stages in sequence
    ├── lib/examplePolicies.ts     bundled demo policy pairs
    ├── types/api.ts               mirrors the backend Pydantic models
    ├── services/runs.ts           TanStack Query hooks
    └── routes/                    Overview, Policy Changes, Test Suites, Runs,
                                   Run Detail, Regressions, New Test, Settings
```

**Backend:** FastAPI · Pydantic v2 · SQLAlchemy 2.0 · Alembic · PostgreSQL 16 · pytest

**Frontend:** TanStack Start (SSR) · React 19 · TanStack Router + Query · Tailwind CSS v4 · Radix/shadcn · Vite 8

### Data model

Runs are stored **relationally**, not as one opaque JSON blob:

```
EvaluationRun 1──N PolicyChangeRecord
EvaluationRun 1──N TestCaseRecord 1──1 ExecutionRecord
                                  1──1 RegressionResultRecord
```

Each fact is stored once and joined on read: `TestCaseRecord` owns the
*expected* decisions, `ExecutionRecord` owns the *observed* ones, and
`RegressionResultRecord` owns the classification. Aggregate metrics are
denormalized onto `EvaluationRun` so the history list never has to join.
Writing a run is a single transaction — either every row lands or none do.

### API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness |
| `POST` | `/api/policy-diff` | Stage 1 — semantic changes |
| `POST` | `/api/test-cases` | Stage 2 — affected + invariant cases |
| `POST` | `/api/execute-tests` | Stage 3 — run both policy versions |
| `POST` | `/api/classify-regressions` | Stage 4 — classify (no LLM) |
| `POST` | `/api/runs` | Stage 5 — persist a completed run |
| `GET` | `/api/runs` | Run history (lightweight summaries) |
| `GET` | `/api/runs/{id}` | Full run detail |
| `DELETE` | `/api/runs/{id}` | Delete a run |

Interactive docs at `http://127.0.0.1:8000/docs` once the backend is running.

---

## Setup

You need **Docker** (for Postgres), **Python 3.11+**, **Node 20.19+ or 22.12+**,
and optionally [Bun](https://bun.sh) (the committed lockfile is `bun.lock`).

```sh
git clone https://github.com/krishpatra7/policydrift.git
cd policydrift
```

### 1. PostgreSQL

```sh
cd backend
docker compose up -d
```

### 2. Backend

From the same `backend` directory:

```sh
python -m venv .venv
source .venv/bin/activate       # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # Windows: copy — then edit as needed
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

`backend/.env` defaults to `LLM_PROVIDER=stub`: deterministic, no network
calls, **no API spend**. To evaluate arbitrary policy text with a real model:

```ini
LLM_PROVIDER=openai
LLM_MODEL=gpt-4o-mini
LLM_API_KEY=sk-...        # never commit this; backend/.env is gitignored
```

The API key is read server-side only and is never exposed to the frontend.

### 3. Frontend

In a second terminal, from the repository root:

```sh
bun install --frozen-lockfile   # reproducible; `npm install` works but resolves fresh versions
npm run dev                     # http://localhost:8080
```

The backend URL comes from `VITE_API_BASE_URL` (see `.env.example`) and
defaults to `http://127.0.0.1:8000`, so no `.env` is needed for local use.
CORS is preconfigured for ports `8080` and `5173`; if Vite picks another
port, add it to `CORS_ORIGINS` in `backend/.env`.

### 4. Run a test

Open `http://localhost:8080` → **New Policy Test** → click **Clean update**
or **Update with a regression** to load a bundled example → **Run policy
impact test**. You watch the five stages execute and land on the Run Detail
page. The run is now in Postgres and appears under **Runs**.

Both bundled examples use the same old policy against two different rewrites:

- **Clean update** — standard window 30 → 14 days, premium exception
  explicitly preserved. Result: **3/3 pass** (1 expected change, 2 stable).
- **Update with a regression** — the same change, but the premium window was
  shortened to 7 days by mistake. Result: **2/3 pass, 1 unexpected
  regression** on the premium return window, while the intended
  standard-window change is still correctly classified as an expected change.

That contrast is the whole product in one click.

---

## Tests

```sh
cd backend                      # with the virtual environment active
python -m pytest -q             # 133 tests
```

Tests bind to a temporary SQLite database via a `get_db` dependency override,
so **no PostgreSQL or Docker is needed to run them**, and they always use the
stub provider — the suite never makes a network call.

Frontend checks:

```sh
npm run typecheck     # tsc --noEmit
npm run build         # production build
npm run lint          # eslint + prettier
```

CI runs the backend tests and these three checks on every pull request.

### Live verification

`backend/scripts/live_verification.py` runs one bundled example through the
real OpenAI API and saves the result to `docs/verification/live-openai.json`.
**It makes billed calls**: at most 10 by default (one diff, one generation, two
per test case, up to 4 cases). It needs `LLM_MODEL` and `LLM_API_KEY` in
`backend/.env`, saves nothing if any stage fails, and never writes the key.

```sh
cd backend
python -m scripts.live_verification --confirm-billed
```

A saved result shows that the live pipeline works, not that its judgements are
accurate. See the note on ground truth under Limitations.

---

## Limitations

These are deliberate scope boundaries for v1.0, not unknown defects.

- **The stub provider is a demo, not a general analyzer.** It parses a small
  closed grammar (standard, premium and damaged-item windows plus a few fixed
  clauses) and derives its changes, test cases and decisions from your text.
  Anything outside that grammar is rejected; **arbitrary policy text needs
  `LLM_PROVIDER=openai`.**
- **The stub assumes the intent of an update.** Policy text does not say which
  changes were deliberate, so the stub assumes the update should shorten the
  standard window and nothing else. That assumption is why the shortened premium
  window in the second example counts as a regression.
- **Under the live provider, one model both writes the expected decisions and
  produces the observed ones.** There is no human-labelled ground truth yet.
- **No successful end-to-end run against the live OpenAI API has been
  recorded** — see "Verification status" above.
- **Policies are pasted as plain text.** There is no file upload, no policy
  catalog, no version history and no agent registry — a run is a
  self-contained old-text/new-text pair.
- **The "agent" under test is the LLM applying the policy**, not an external
  customer agent you plug in. There is no adapter for third-party agents.
- **No authentication, authorization or multi-tenancy.** Every run is visible
  to anyone who can reach the API; it is a local/single-user tool as it stands.
- **No pagination on `GET /api/runs`** — it returns every run. Fine for
  demo-scale history, not for thousands of runs.
- **Runs execute synchronously** inside the request. A large generated suite
  against a real model can block for a while; there is no job queue.
- **No frontend test suite** — the frontend is covered by type checking and
  the production build only.

---

## Design

Dark-first engineering/devtool aesthetic: near-black and graphite surfaces
(`#0D1117`, `#161B22`, `#0A0C10`), 1px borders (`#30363D`), off-white text
(`#E6EDF3`), muted secondary labels (`#8B949E`). Status colors are restrained
and carry meaning:

- **Green** (`#2EA043`) — correct / stable / pass
- **Blue** (`#58A6FF`) — policy change / affected
- **Amber** (`#D29922`) — review required
- **Red** (`#F85149`) — unexpected behavioral regression

High information density, with selective monospace for rule IDs, decisions
and policy evidence.

The UI shell was originally scaffolded in [Lovable](https://lovable.dev)
against mock services. Those mocks have since been deleted — every screen now
reads live data from the FastAPI backend. AI coding tools assisted development.
