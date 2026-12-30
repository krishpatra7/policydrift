"""The stub must never report a change or regression the text does not support.

Runs the real diff -> generate -> execute -> classify chain over HTTP with the
stub provider. The bundled examples are read from the frontend source so the
demo users click is the demo tested here.
"""

import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.llm.stub import StubLLMProvider
from app.main import app

client = TestClient(app)

_EXAMPLES = (
    Path(__file__).resolve().parents[2] / "src" / "lib" / "examplePolicies.ts"
).read_text(encoding="utf-8")
OLD = re.search(r"const OLD_POLICY = `(.*?)`", _EXAMPLES, re.S).group(1)
CLEAN, REGRESSION = re.findall(r"newPolicy: `(.*?)`", _EXAMPLES, re.S)


def post(path: str, **body):
    return client.post(f"/api/{path}", json=body)


def run_pipeline(old: str, new: str) -> tuple[list[dict], list[dict], dict]:
    pair = {"old_policy": old, "new_policy": new}
    changes = post("policy-diff", **pair).json()["changes"]
    cases = post("test-cases", **pair).json()["test_cases"]
    executions = post("execute-tests", **pair, test_cases=cases).json()["executions"]
    result = post("classify-regressions", test_cases=cases, executions=executions).json()
    return changes, cases, result


def outcomes(result: dict) -> dict[str, str]:
    return {r["test_case_id"]: r["classification"] for r in result["results"]}


# --- Supported ---------------------------------------------------------------


def test_bundled_clean_update() -> None:
    changes, _, result = run_pipeline(OLD, CLEAN)
    assert [c["rule_name"] for c in changes] == [
        "Standard Return Window",
        "Fraud-flagged Account Escalation",
    ]
    assert outcomes(result) == {
        "affected-1": "EXPECTED_CHANGE",
        "invariant-2": "STABLE",
        "invariant-1": "STABLE",
    }


def test_bundled_regression_update() -> None:
    changes, _, result = run_pipeline(OLD, REGRESSION)
    assert [c["rule_name"] for c in changes] == [
        "Standard Return Window",
        "Premium Customer Return Window",
        "Fraud-flagged Account Escalation",
    ]
    assert outcomes(result) == {
        "affected-1": "EXPECTED_CHANGE",
        "invariant-2": "UNEXPECTED_REGRESSION",
        "invariant-1": "STABLE",
    }


@pytest.mark.parametrize("new", [CLEAN, REGRESSION])
def test_every_quoted_rule_comes_from_the_supplied_policies(new: str) -> None:
    changes, _, _ = run_pipeline(OLD, new)
    for change in changes:
        assert change["old_text"] is None or change["old_text"] in OLD
        assert change["new_text"] in new


def test_other_day_counts_are_read_from_the_text() -> None:
    new = CLEAN.replace("within 14 days", "within 21 days")
    changes, cases, result = run_pipeline(OLD, new)
    assert "21 days" in changes[0]["new_text"]
    assert "day 27" in cases[0]["scenario"]
    assert result["summary"]["passed_tests"] == 3


@pytest.mark.parametrize("premium_days", [1, 7, 19, 20, 25, 29])
def test_any_shortened_premium_window_is_caught(premium_days: int) -> None:
    new = REGRESSION.replace("within 7 days", f"within {premium_days} days")
    _, _, result = run_pipeline(OLD, new)
    assert outcomes(result)["invariant-2"] == "UNEXPECTED_REGRESSION"
    assert result["summary"]["unexpected_regressions"] == 1


# --- Semantically equivalent -------------------------------------------------


@pytest.mark.parametrize(
    "new",
    [
        OLD.replace("full refund", "complete refund"),
        OLD.replace("Premium members", "Premium customers"),
        OLD.replace("30 days", "30  days").replace("\n", "\r\n"),
        OLD.replace("v1.4 (effective 1 January 2026)", "v1.5 (effective 1 March 2026)"),
        "\n".join(reversed(OLD.strip().splitlines()[2:])),
    ],
    ids=["synonym", "members", "whitespace", "version-line", "reordered"],
)
def test_equivalent_policies_report_no_change(new: str) -> None:
    assert new != OLD
    pair = {"old_policy": OLD, "new_policy": new}
    assert post("policy-diff", **pair).json() == {"changes": []}
    assert post("test-cases", **pair).json() == {"test_cases": []}


def test_equivalent_rewording_does_not_disturb_a_real_change() -> None:
    expected = outcomes(run_pipeline(OLD, CLEAN)[2])
    reworded = CLEAN.replace("full refund", "complete refund")
    assert outcomes(run_pipeline(OLD, reworded)[2]) == expected


# --- Unsupported -------------------------------------------------------------


@pytest.mark.parametrize(
    ("old", "new"),
    [
        ("Employees file expenses monthly.", "Employees file expenses weekly."),
        (OLD, CLEAN + "7. All sales are final.\n"),
        (OLD + "6. All sales are final.\n", CLEAN + "7. All sales are final.\n"),
        (OLD, OLD.replace("for a full refund", "for store credit")),
        (OLD, OLD.replace(" for a full refund", "")),
        (OLD, OLD.replace("eligible items", "items")),
        (OLD, OLD.replace("Standard customers", "Customers")),
        (OLD, OLD.replace("may return", "may not return")),
        (OLD, OLD.replace("4. Items must be unused and in their original packaging.\n", "")),
        (OLD, OLD.replace("3. Items damaged on arrival may be exchanged within 60 days of delivery.\n", "")),
        (OLD, OLD.replace("within 30 days", "within 45 days")),
        (OLD, OLD.replace("within 60 days", "within 30 days")),
        (OLD, CLEAN + "7. Standard customers may return eligible items within 5 days.\n"),
    ],
    ids=[
        "other-domain",
        "unknown-clause-added",
        "unknown-clause-in-both",
        "refund-terms",
        "refund-terms-dropped",
        "eligibility",
        "customer-scope",
        "negated",
        "condition-removed",
        "rule-removed",
        "windows-lengthened",
        "only-protected-window-changed",
        "conflicting-rules",
    ],
)
def test_unsupported_pairs_are_rejected_not_guessed(old: str, new: str) -> None:
    assert old != new
    for path in ("policy-diff", "test-cases"):
        response = post(path, old_policy=old, new_policy=new)
        assert response.status_code == 422
        assert set(response.json()) == {"detail"}
        assert "No result was produced" in response.json()["detail"]


@pytest.mark.parametrize(
    ("policy", "scenario"),
    [
        (OLD + "All sales are final.", "A standard customer requests a return on day 5 after delivery."),
        (OLD, "A standard customer requests a return of a used item on day 5 after delivery."),
        ("Damaged items may be exchanged within 60 days.", "A premium customer requests a return on day 5 after delivery."),
    ],
    ids=["unrecognized-clause", "unrecognized-scenario", "no-matching-rule"],
)
def test_execution_returns_unknown_when_not_grounded(policy: str, scenario: str) -> None:
    assert StubLLMProvider().execute_policy_scenario(policy, scenario)["decision"] == "UNKNOWN"
