from enum import Enum

from pydantic import BaseModel, Field, model_validator

from app.models.decision import Decision
from app.models.policy import PolicyPairRequest


class TestCaseType(str, Enum):
    __test__ = False  # not a pytest test class, just named "Test..."

    AFFECTED = "AFFECTED"
    INVARIANT = "INVARIANT"


class TestCaseGenerationRequest(PolicyPairRequest):
    pass


class TestCase(BaseModel):
    __test__ = False  # not a pytest test class, just named "Test..."

    id: str
    test_type: TestCaseType
    title: str
    scenario: str
    source_rule: str
    expected_old_behavior: str
    expected_new_behavior: str
    expected_old_decision: Decision
    expected_new_decision: Decision
    rationale: str

    @model_validator(mode="after")
    def _decisions_match_test_type(self) -> "TestCase":
        """test_type is defined by observable decision behavior, not by
        whether the underlying rule text changed: a rule can gain new
        wording or a new exception while still resolving to the same
        decision, and that scenario is INVARIANT, not AFFECTED.
        """
        decisions_differ = self.expected_old_decision != self.expected_new_decision
        if self.test_type is TestCaseType.AFFECTED and not decisions_differ:
            raise ValueError(
                "AFFECTED test cases must have different expected_old_decision and "
                "expected_new_decision (the decision must change); got "
                f"{self.expected_old_decision.value} for both. If the decision does "
                "not change, this is an INVARIANT case."
            )
        if self.test_type is TestCaseType.INVARIANT and decisions_differ:
            raise ValueError(
                "INVARIANT test cases must have identical expected_old_decision and "
                f"expected_new_decision; got {self.expected_old_decision.value} -> "
                f"{self.expected_new_decision.value}. If the decision changes, this "
                "is an AFFECTED case."
            )
        return self


class TestCaseGenerationResponse(BaseModel):
    __test__ = False  # not a pytest test class, just named "Test..."

    test_cases: list[TestCase] = Field(default_factory=list)
