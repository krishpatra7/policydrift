# Development guidelines

Quick orientation for anyone (human or AI agent) working in this repo. See
`README.md` for architecture and `backend/README.md` for backend design
rationale — this file is just the operating constraints.

## Cost and network safety

- The backend defaults to `LLM_PROVIDER=stub` (deterministic, no network
  calls). **Never switch a test run or CI to `LLM_PROVIDER=openai` without
  explicit approval** — that provider makes real, billed OpenAI calls.
- `backend/tests/` always run against the stub provider and a temporary
  SQLite database; they never need Docker, Postgres, or a network connection.

## Key invariant

Regression classification (`app/services/regression_classification.py`) must
never call an LLM. It only compares already-structured `ALLOW`/`DENY`/`UNKNOWN`
values produced by earlier pipeline stages. If a change makes this step call
a model, that's a design regression, not a feature.

## Before committing

```sh
cd backend && python -m pytest -q   # 95 tests (virtualenv active)
cd .. && npx tsc --noEmit && npm run build
```

## Secrets

`backend/.env` is gitignored and holds the OpenAI key when `LLM_PROVIDER=openai`
is used locally. Never commit it, never log it, never expose it to the
frontend — the API key is server-side only.

## Keeping the README's "Verification status" table honest

The root README distinguishes what's actually been run end-to-end (the stub
demo path) from what's only unit-tested (the live OpenAI path). If you change
what's verified, update that table — don't let it drift from reality.
