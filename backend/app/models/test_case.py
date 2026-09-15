from enum import Enum

from pydantic import BaseModel, Field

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
    rationale: str


class TestCaseGenerationResponse(BaseModel):
    __test__ = False  # not a pytest test class, just named "Test..."

    test_cases: list[TestCase] = Field(default_factory=list)
