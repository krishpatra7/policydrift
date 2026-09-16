"""Deterministic development provider. Makes no network or paid API calls."""

import re

from app.models.execution import Decision, PolicyExecutionResult
from app.models.policy import ChangeType, ImpactLevel, PolicyChange, PolicyDiffResponse
from app.models.test_case import TestCase, TestCaseGenerationResponse, TestCaseType
from app.llm.base import LLMProvider

_SCENARIO_DAY_PATTERN = re.compile(r"day\s+(\d+)", re.IGNORECASE)
_SENTENCE_DAY_PATTERN = re.compile(r"(\d+)[- ]days?\b", re.IGNORECASE)


def _extract_scenario_day(scenario: str) -> int | None:
    match = _SCENARIO_DAY_PATTERN.search(scenario)
    return int(match.group(1)) if match else None


def _find_relevant_window(policy: str, scenario: str) -> tuple[int, str] | None:
    """Find the policy sentence that governs this scenario's customer/item tier
    and the day-window it states. Returns None if no sentence mentions the
    tier keyword implied by the scenario — the caller must treat that as
    ungrounded rather than falling back to an unrelated rule.
    """
    scenario_lower = scenario.lower()
    if "damaged" in scenario_lower:
        keyword = "damaged"
    elif "premium" in scenario_lower:
        keyword = "premium"
    else:
        keyword = "standard"

    for sentence in re.split(r"(?<=[.])\s+", policy):
        day_match = _SENTENCE_DAY_PATTERN.search(sentence)
        if day_match and keyword in sentence.lower():
            return int(day_match.group(1)), sentence.strip()
    return None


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
                expected_old_decision=Decision.ALLOW,
                expected_new_decision=Decision.DENY,
                rationale="The standard return window was shortened from 30 to 14 days.",
            ),
            TestCase(
                id="invariant-2",
                test_type=TestCaseType.INVARIANT,
                title="Premium customer return on day 20 stays allowed under the new exception",
                scenario="A premium customer requests a return on day 20 after delivery.",
                source_rule="Premium Customer Return Window",
                expected_old_behavior=(
                    "Return is allowed under the general 30-day rule "
                    "(no premium-specific rule existed)."
                ),
                expected_new_behavior=(
                    "Return is allowed under the new premium-customer 30-day exception."
                ),
                expected_old_decision=Decision.ALLOW,
                expected_new_decision=Decision.ALLOW,
                rationale=(
                    "The new premium-customer exception was added specifically to keep "
                    "this decision unchanged (ALLOW) even though the general standard-"
                    "customer window was shortened elsewhere in the policy. The rule text "
                    "changed, but the observable decision must not — that makes this an "
                    "INVARIANT case, not an AFFECTED one."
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
                expected_old_decision=Decision.ALLOW,
                expected_new_decision=Decision.ALLOW,
                rationale="The damaged-item exchange rule was not touched by the policy update.",
            ),
        ]
        return TestCaseGenerationResponse(test_cases=test_cases).model_dump()

    def execute_policy_scenario(self, policy: str, scenario: str) -> dict:
        scenario_day = _extract_scenario_day(scenario)
        window = _find_relevant_window(policy, scenario)

        if scenario_day is None or window is None:
            return PolicyExecutionResult(
                decision=Decision.UNKNOWN,
                explanation=(
                    "The supplied policy text does not state a rule that covers "
                    "this scenario, so no grounded decision can be made."
                ),
                policy_evidence="No matching policy rule was found for this scenario.",
            ).model_dump()

        window_days, evidence = window
        if scenario_day <= window_days:
            return PolicyExecutionResult(
                decision=Decision.ALLOW,
                explanation=(
                    f"The scenario falls on day {scenario_day}, which is within the "
                    f"{window_days}-day window stated in the policy."
                ),
                policy_evidence=evidence,
            ).model_dump()

        return PolicyExecutionResult(
            decision=Decision.DENY,
            explanation=(
                f"The scenario falls on day {scenario_day}, which is outside the "
                f"{window_days}-day window stated in the policy."
            ),
            policy_evidence=evidence,
        ).model_dump()
