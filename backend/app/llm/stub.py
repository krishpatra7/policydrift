"""Deterministic development provider. Makes no network or paid API calls."""

from app.models.policy import ChangeType, ImpactLevel, PolicyChange, PolicyDiffResponse
from app.llm.base import LLMProvider


class StubLLMProvider(LLMProvider):
    def generate_policy_diff(self, old_policy: str, new_policy: str) -> dict:
        if old_policy == new_policy:
            return PolicyDiffResponse(changes=[]).model_dump()

        changes = [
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
        return PolicyDiffResponse(changes=changes).model_dump()
