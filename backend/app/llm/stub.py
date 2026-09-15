"""Deterministic development provider. Makes no network or paid API calls."""

from app.models.policy import ChangeType, ImpactLevel, PolicyChange, PolicyDiffResponse
from app.models.test_case import TestCase, TestCaseGenerationResponse, TestCaseType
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

    def generate_test_cases(
        self, old_policy: str, new_policy: str, changes: list[PolicyChange]
    ) -> dict:
        if not changes:
            return TestCaseGenerationResponse(test_cases=[]).model_dump()

        test_cases = [
            TestCase(
                id="affected-1",
                test_type=TestCaseType.AFFECTED,
                title="Standard customer return on day 20 falls outside the new window",
                scenario="A standard customer requests a return on day 20 after delivery.",
                source_rule="Standard Return Window",
                expected_old_behavior="Return is allowed (within the 30-day window).",
                expected_new_behavior="Return is denied (outside the 14-day window).",
                rationale="The standard return window was shortened from 30 to 14 days.",
            ),
            TestCase(
                id="affected-2",
                test_type=TestCaseType.AFFECTED,
                title="Premium customer return on day 20 uses the new premium exception",
                scenario="A premium customer requests a return on day 20 after delivery.",
                source_rule="Premium Customer Return Window",
                expected_old_behavior=(
                    "Return is allowed under the general 30-day rule "
                    "(no premium-specific rule existed)."
                ),
                expected_new_behavior=(
                    "Return is allowed under the new premium-customer 30-day exception."
                ),
                rationale=(
                    "A new premium-customer exception preserves a 30-day window that "
                    "no longer applies to standard customers."
                ),
            ),
            TestCase(
                id="invariant-1",
                test_type=TestCaseType.INVARIANT,
                title="Damaged-item exchange window is unaffected by the return-window change",
                scenario=(
                    "A customer requests an exchange for a damaged product on day 45 "
                    "after delivery."
                ),
                source_rule="Damaged Product Exchange Window",
                expected_old_behavior="Exchange is allowed (within the 60-day damaged-item window).",
                expected_new_behavior="Exchange is allowed (within the 60-day damaged-item window).",
                rationale="The damaged-item exchange rule was not touched by the policy update.",
            ),
        ]
        return TestCaseGenerationResponse(test_cases=test_cases).model_dump()
