from app.models.decision import Decision
from app.models.execution import TestExecutionResult
from app.models.regression import (
    ClassifyRegressionsResponse,
    RegressionClassification,
    RegressionResult,
    RegressionSummary,
)
from app.models.test_case import TestCase, TestCaseType


class RegressionClassificationService:
    """Deterministically compares expected vs. observed policy-agent
    behavior. This is plain application logic — it never calls an LLM.

    All reasoning cost was already paid upstream: the policy diff determined
    what changed, test-case generation determined the expected old/new
    decisions, and test execution determined the observed old/new decisions.
    This service only compares those already-structured values.

    Classification rules, applied in order, per test case:

    1. UNRESOLVED — either observed decision is UNKNOWN. The policy agent
       could not reach a grounded answer under at least one policy version,
       so pass/fail cannot be determined without guessing. This is reported
       distinctly rather than being silently counted as a pass or a failure.
    2. PRE_EXISTING_FAILURE — the OLD-policy observed decision does not match
       the OLD-policy expected decision. The agent was already wrong before
       the policy changed, so this is not attributable to the new policy.
    3. UNEXPECTED_REGRESSION — the NEW-policy observed decision does not
       match the NEW-policy expected decision (and the old side matched).
       A behavior that should have been correct under the new policy is not.
    4. EXPECTED_CHANGE — the test is AFFECTED and both observed decisions
       matched both expected decisions: the agent behaved exactly as the
       test predicted it should under each policy version.
    5. STABLE — the test is INVARIANT and both observed decisions matched
       both expected decisions: behavior that had to stay the same, did.

    Steps 4 and 5 differ only in which classification name applies to the
    same match/match outcome, based on the test's declared intent.
    """

    def classify(
        self, test_cases: list[TestCase], executions: list[TestExecutionResult]
    ) -> ClassifyRegressionsResponse:
        executions_by_id = {execution.test_case_id: execution for execution in executions}
        results = [
            self._classify_one(test_case, executions_by_id[test_case.id])
            for test_case in test_cases
        ]
        return ClassifyRegressionsResponse(results=results, summary=self._summarize(results))

    def _classify_one(
        self, test_case: TestCase, execution: TestExecutionResult
    ) -> RegressionResult:
        expected_old = test_case.expected_old_decision
        expected_new = test_case.expected_new_decision
        observed_old = execution.old_policy_result.decision
        observed_new = execution.new_policy_result.decision

        if observed_old is Decision.UNKNOWN or observed_new is Decision.UNKNOWN:
            classification = RegressionClassification.UNRESOLVED
            passed = False
            reason = (
                "The policy agent returned UNKNOWN for at least one policy version, "
                "so pass/fail cannot be determined without guessing."
            )
        elif observed_old != expected_old:
            classification = RegressionClassification.PRE_EXISTING_FAILURE
            passed = False
            reason = (
                f"Observed old-policy decision ({observed_old.value}) did not match "
                f"the expected old-policy decision ({expected_old.value}); this "
                "problem predates the new policy."
            )
        elif observed_new != expected_new:
            classification = RegressionClassification.UNEXPECTED_REGRESSION
            passed = False
            reason = (
                f"Observed new-policy decision ({observed_new.value}) did not match "
                f"the expected new-policy decision ({expected_new.value})."
            )
        elif test_case.test_type is TestCaseType.AFFECTED:
            classification = RegressionClassification.EXPECTED_CHANGE
            passed = True
            reason = "Observed behavior matched the expected policy transition."
        else:
            classification = RegressionClassification.STABLE
            passed = True
            reason = "Observed behavior remained stable as expected."

        return RegressionResult(
            test_case_id=test_case.id,
            test_type=test_case.test_type,
            expected_old_decision=expected_old,
            expected_new_decision=expected_new,
            observed_old_decision=observed_old,
            observed_new_decision=observed_new,
            classification=classification,
            passed=passed,
            reason=reason,
        )

    def _summarize(self, results: list[RegressionResult]) -> RegressionSummary:
        total = len(results)
        passed = sum(1 for result in results if result.passed)
        counts = {classification: 0 for classification in RegressionClassification}
        for result in results:
            counts[result.classification] += 1

        unexpected_regressions = counts[RegressionClassification.UNEXPECTED_REGRESSION]
        return RegressionSummary(
            total_tests=total,
            passed_tests=passed,
            failed_tests=total - passed,
            expected_changes=counts[RegressionClassification.EXPECTED_CHANGE],
            stable_behaviors=counts[RegressionClassification.STABLE],
            unexpected_regressions=unexpected_regressions,
            pre_existing_failures=counts[RegressionClassification.PRE_EXISTING_FAILURE],
            unresolved=counts[RegressionClassification.UNRESOLVED],
            regression_rate=(unexpected_regressions / total) if total else 0.0,
        )


def get_regression_classification_service() -> RegressionClassificationService:
    return RegressionClassificationService()
