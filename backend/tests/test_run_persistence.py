"""Phase 6 run-persistence tests. Every test wires the FastAPI `get_db`
dependency to a fresh in-memory SQLite database via the `db_session` fixture
(see conftest.py), so nothing here touches a real PostgreSQL server. Nothing
here constructs an LLMProvider either, so nothing can call OpenAI.
"""

import uuid

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session as OrmSession

from app.db import models as db_models
from app.main import app
from app.models.decision import Decision
from app.models.policy import ChangeType, ImpactLevel
from app.models.regression import RegressionClassification
from app.models.test_case import TestCaseType

client = TestClient(app)


# --- Payload builders --------------------------------------------------------


def make_policy_change(rule_name: str = "Refund Window") -> dict:
    return {
        "rule_name": rule_name,
        "change_type": ChangeType.MODIFIED.value,
        "old_text": "Refunds allowed within 30 days.",
        "new_text": "Refunds allowed within 14 days.",
        "expected_affected_behaviors": ["refund eligibility near the boundary"],
        "impact": ImpactLevel.HIGH.value,
    }


def make_test_case(
    test_case_id: str, test_type: TestCaseType, expected_old: Decision, expected_new: Decision
) -> dict:
    return {
        "id": test_case_id,
        "test_type": test_type.value,
        "title": f"title for {test_case_id}",
        "scenario": f"scenario for {test_case_id}",
        "source_rule": "Refund Window",
        "expected_old_behavior": "old behavior",
        "expected_new_behavior": "new behavior",
        "expected_old_decision": expected_old.value,
        "expected_new_decision": expected_new.value,
        "rationale": "rationale",
    }


def make_execution(test_case_id: str, old_decision: Decision, new_decision: Decision) -> dict:
    return {
        "test_case_id": test_case_id,
        "old_policy_result": {
            "decision": old_decision.value,
            "explanation": "old explanation",
            "policy_evidence": "old evidence",
        },
        "new_policy_result": {
            "decision": new_decision.value,
            "explanation": "new explanation",
            "policy_evidence": "new evidence",
        },
    }


def make_regression_result(
    test_case_id: str,
    test_type: TestCaseType,
    expected_old: Decision,
    expected_new: Decision,
    observed_old: Decision,
    observed_new: Decision,
    classification: RegressionClassification,
    passed: bool,
) -> dict:
    return {
        "test_case_id": test_case_id,
        "test_type": test_type.value,
        "expected_old_decision": expected_old.value,
        "expected_new_decision": expected_new.value,
        "observed_old_decision": observed_old.value,
        "observed_new_decision": observed_new.value,
        "classification": classification.value,
        "passed": passed,
        "reason": f"reason for {test_case_id}",
    }


def full_run_payload(name: str | None = "Refund policy update") -> dict:
    return {
        "name": name,
        "old_policy": "Old policy text.",
        "new_policy": "New policy text.",
        "policy_changes": [make_policy_change()],
        "test_cases": [
            make_test_case("affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY),
            make_test_case("invariant-1", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW),
        ],
        "executions": [
            make_execution("affected-1", Decision.ALLOW, Decision.DENY),
            make_execution("invariant-1", Decision.ALLOW, Decision.ALLOW),
        ],
        "regression": {
            "results": [
                make_regression_result(
                    "affected-1",
                    TestCaseType.AFFECTED,
                    Decision.ALLOW,
                    Decision.DENY,
                    Decision.ALLOW,
                    Decision.DENY,
                    RegressionClassification.EXPECTED_CHANGE,
                    True,
                ),
                make_regression_result(
                    "invariant-1",
                    TestCaseType.INVARIANT,
                    Decision.ALLOW,
                    Decision.ALLOW,
                    Decision.ALLOW,
                    Decision.ALLOW,
                    RegressionClassification.STABLE,
                    True,
                ),
            ],
            "summary": {
                "total_tests": 2,
                "passed_tests": 2,
                "failed_tests": 0,
                "expected_changes": 1,
                "stable_behaviors": 1,
                "unexpected_regressions": 0,
                "pre_existing_failures": 0,
                "unresolved": 0,
                "regression_rate": 0.0,
            },
        },
    }


# --- Create + full round trip -----------------------------------------------


def test_create_run_returns_id_created_at_and_summary(db_session) -> None:
    response = client.post("/api/runs", json=full_run_payload())

    assert response.status_code == 201
    body = response.json()
    assert uuid.UUID(body["id"])
    assert body["created_at"]
    assert body["status"] == "completed"
    assert body["summary"]["total_tests"] == 2
    assert body["summary"]["passed_tests"] == 2
    assert body["summary"]["unexpected_regressions"] == 0


def test_get_run_round_trips_every_nested_record(db_session) -> None:
    create_response = client.post("/api/runs", json=full_run_payload(name="Round trip run"))
    run_id = create_response.json()["id"]

    detail_response = client.get(f"/api/runs/{run_id}")
    assert detail_response.status_code == 200
    detail = detail_response.json()

    # Run-level fields.
    assert detail["id"] == run_id
    assert detail["name"] == "Round trip run"
    assert detail["old_policy"] == "Old policy text."
    assert detail["new_policy"] == "New policy text."

    # Nested policy changes.
    assert len(detail["policy_changes"]) == 1
    change = detail["policy_changes"][0]
    assert change["rule_name"] == "Refund Window"
    assert change["change_type"] == ChangeType.MODIFIED.value
    assert change["expected_affected_behaviors"] == ["refund eligibility near the boundary"]

    # Nested test cases + expected decisions.
    test_cases_by_id = {tc["id"]: tc for tc in detail["test_cases"]}
    assert set(test_cases_by_id) == {"affected-1", "invariant-1"}
    affected = test_cases_by_id["affected-1"]
    assert affected["test_type"] == TestCaseType.AFFECTED.value
    assert affected["expected_old_decision"] == Decision.ALLOW.value
    assert affected["expected_new_decision"] == Decision.DENY.value

    # Execution records.
    executions_by_id = {e["test_case_id"]: e for e in detail["executions"]}
    assert executions_by_id["affected-1"]["old_policy_result"]["decision"] == Decision.ALLOW.value
    assert executions_by_id["affected-1"]["new_policy_result"]["decision"] == Decision.DENY.value
    assert executions_by_id["affected-1"]["old_policy_result"]["policy_evidence"] == "old evidence"

    # Regression classification + summary metrics.
    results_by_id = {r["test_case_id"]: r for r in detail["regression"]["results"]}
    assert results_by_id["affected-1"]["classification"] == RegressionClassification.EXPECTED_CHANGE.value
    assert results_by_id["invariant-1"]["classification"] == RegressionClassification.STABLE.value
    summary = detail["regression"]["summary"]
    assert summary["total_tests"] == 2
    assert summary["passed_tests"] == 2
    assert summary["expected_changes"] == 1
    assert summary["stable_behaviors"] == 1
    assert summary["regression_rate"] == 0.0


def test_get_run_unknown_id_returns_404(db_session) -> None:
    response = client.get(f"/api/runs/{uuid.uuid4()}")
    assert response.status_code == 404


# --- List history -------------------------------------------------------------


def test_list_runs_newest_first_and_lightweight(db_session) -> None:
    from datetime import datetime, timedelta, timezone

    session = db_session()
    try:
        older = db_models.EvaluationRun(
            name="older run",
            old_policy="old",
            new_policy="new",
            status="completed",
            created_at=datetime.now(timezone.utc) - timedelta(hours=1),
        )
        newer = db_models.EvaluationRun(
            name="newer run",
            old_policy="old",
            new_policy="new",
            status="completed",
            created_at=datetime.now(timezone.utc),
        )
        session.add_all([older, newer])
        session.commit()
    finally:
        session.close()

    response = client.get("/api/runs")
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 2
    assert [row["name"] for row in body] == ["newer run", "older run"]

    # Lightweight: no policy documents or nested records.
    assert "old_policy" not in body[0]
    assert "test_cases" not in body[0]


# --- Validation ----------------------------------------------------------------


def test_duplicate_test_case_ids_rejected(db_session) -> None:
    payload = full_run_payload()
    payload["test_cases"][1]["id"] = payload["test_cases"][0]["id"]

    response = client.post("/api/runs", json=payload)

    assert response.status_code == 422
    assert "Duplicate test_case id" in response.text


def test_missing_execution_for_a_test_case_rejected(db_session) -> None:
    payload = full_run_payload()
    payload["executions"] = payload["executions"][:1]

    response = client.post("/api/runs", json=payload)

    assert response.status_code == 422
    assert "missing an execution" in response.text


def test_regression_result_referencing_unknown_test_case_rejected(db_session) -> None:
    payload = full_run_payload()
    payload["regression"]["results"][0]["test_case_id"] = "does-not-exist"

    response = client.post("/api/runs", json=payload)

    assert response.status_code == 422


# --- Transactional behavior -----------------------------------------------------


def test_create_run_is_transactional_on_db_failure(db_session, monkeypatch) -> None:
    def _boom(self) -> None:
        raise SQLAlchemyError("simulated commit failure")

    monkeypatch.setattr(OrmSession, "commit", _boom)

    response = client.post("/api/runs", json=full_run_payload())
    assert response.status_code == 500

    monkeypatch.undo()

    session = db_session()
    try:
        assert session.query(db_models.EvaluationRun).count() == 0
        assert session.query(db_models.TestCaseRecord).count() == 0
    finally:
        session.close()


# --- Delete (optional) -----------------------------------------------------------


def test_delete_run_then_get_returns_404(db_session) -> None:
    run_id = client.post("/api/runs", json=full_run_payload()).json()["id"]

    delete_response = client.delete(f"/api/runs/{run_id}")
    assert delete_response.status_code == 204

    assert client.get(f"/api/runs/{run_id}").status_code == 404


def test_delete_unknown_run_returns_404(db_session) -> None:
    assert client.delete(f"/api/runs/{uuid.uuid4()}").status_code == 404


# --- No OpenAI calls -------------------------------------------------------------


def test_run_endpoints_never_construct_an_openai_client(db_session, monkeypatch) -> None:
    def _boom(*args, **kwargs):
        raise AssertionError("Run persistence endpoints must never construct an OpenAI client")

    monkeypatch.setattr("openai.OpenAI", _boom)

    create_response = client.post("/api/runs", json=full_run_payload())
    assert create_response.status_code == 201
    run_id = create_response.json()["id"]

    assert client.get("/api/runs").status_code == 200
    assert client.get(f"/api/runs/{run_id}").status_code == 200
    assert client.delete(f"/api/runs/{run_id}").status_code == 204
