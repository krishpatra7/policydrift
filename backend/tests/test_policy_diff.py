from fastapi.testclient import TestClient

from app.main import app
from app.models.policy import ChangeType, ImpactLevel
from app.services.policy_diff import StubPolicyDiffService

client = TestClient(app)

VALID_PAYLOAD = {
    "old_policy": "Customers may return eligible items within 30 days of delivery.",
    "new_policy": "Customers may return eligible items within 14 days of delivery.",
}

ALLOWED_CHANGE_TYPES = {item.value for item in ChangeType}
ALLOWED_IMPACT = {item.value for item in ImpactLevel}


def test_policy_diff_returns_structured_changes() -> None:
    response = client.post("/api/policy-diff", json=VALID_PAYLOAD)
    assert response.status_code == 200
    body = response.json()
    assert "changes" in body
    assert isinstance(body["changes"], list)
    assert len(body["changes"]) > 0

    for change in body["changes"]:
        assert set(change.keys()) >= {
            "rule_name",
            "change_type",
            "old_text",
            "new_text",
            "expected_affected_behaviors",
            "impact",
        }
        assert change["change_type"] in ALLOWED_CHANGE_TYPES
        assert change["impact"] in ALLOWED_IMPACT
        assert isinstance(change["expected_affected_behaviors"], list)


def test_policy_diff_is_deterministic() -> None:
    first = client.post("/api/policy-diff", json=VALID_PAYLOAD).json()
    second = client.post("/api/policy-diff", json=VALID_PAYLOAD).json()
    assert first == second


def test_identical_policies_return_no_changes() -> None:
    response = client.post(
        "/api/policy-diff",
        json={"old_policy": "Same policy text.", "new_policy": "Same policy text."},
    )
    assert response.status_code == 200
    assert response.json() == {"changes": []}


def test_policy_diff_rejects_missing_fields() -> None:
    response = client.post("/api/policy-diff", json={"old_policy": "only one side"})
    assert response.status_code == 422


def test_policy_diff_rejects_whitespace_only_input() -> None:
    response = client.post(
        "/api/policy-diff",
        json={"old_policy": "   ", "new_policy": "A new policy."},
    )
    assert response.status_code == 422


def test_stub_service_matches_api_contract() -> None:
    service = StubPolicyDiffService()
    [change] = service.diff(VALID_PAYLOAD["old_policy"], VALID_PAYLOAD["new_policy"])
    assert change.change_type is ChangeType.MODIFIED
    assert change.old_text == VALID_PAYLOAD["old_policy"]
    assert change.new_text == VALID_PAYLOAD["new_policy"]
