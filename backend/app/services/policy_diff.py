from abc import ABC, abstractmethod

from app.core.config import Settings, get_settings
from app.models.policy import ChangeType, ImpactLevel, PolicyChange


class PolicyDiffService(ABC):
    """Compare two policy documents and return structured rule-level changes.

    Phase 1 uses a deterministic stub. Phase 2 can add an LLM-backed
    implementation of this interface without changing the HTTP contract.
    """

    @abstractmethod
    def diff(self, old_policy: str, new_policy: str) -> list[PolicyChange]:
        raise NotImplementedError


class StubPolicyDiffService(PolicyDiffService):
    """Development stub: deterministic example changes, no LLM calls."""

    def diff(self, old_policy: str, new_policy: str) -> list[PolicyChange]:
        if old_policy == new_policy:
            return []

        return [
            PolicyChange(
                rule_name="Standard Return Window",
                change_type=ChangeType.MODIFIED,
                old_text="Customers may return eligible items within 30 days of delivery.",
                new_text="Customers may return eligible items within 14 days of delivery.",
                expected_affected_behaviors=[
                    "Standard returns requested on days 15–30",
                    "Refund eligibility checks after day 14",
                    "Return-window explanations given to customers",
                ],
                impact=ImpactLevel.HIGH,
            ),
            PolicyChange(
                rule_name="Premium Customer Return Window",
                change_type=ChangeType.EXCEPTION_ADDED,
                old_text=None,
                new_text="Premium members retain a 30-day standard return window.",
                expected_affected_behaviors=[
                    "Premium-member returns on days 15–30",
                    "Membership tier detection before window evaluation",
                    "Window explanations for premium customers",
                ],
                impact=ImpactLevel.MEDIUM,
            ),
            PolicyChange(
                rule_name="Fraud-flagged Account Escalation",
                change_type=ChangeType.ADDED,
                old_text=None,
                new_text="Refunds on fraud-flagged accounts always escalate to Trust & Safety.",
                expected_affected_behaviors=[
                    "Any refund on a fraud-flagged account",
                    "Escalation routing target selection",
                ],
                impact=ImpactLevel.MEDIUM,
            ),
        ]


def get_policy_diff_service(settings: Settings | None = None) -> PolicyDiffService:
    resolved = settings or get_settings()
    provider = resolved.policy_diff_provider.strip().lower()
    if provider == "stub":
        return StubPolicyDiffService()
    raise ValueError(
        f"Unsupported POLICY_DIFF_PROVIDER '{resolved.policy_diff_provider}'. "
        "Phase 1 supports 'stub' only."
    )
