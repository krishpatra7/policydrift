from enum import Enum

from pydantic import BaseModel, Field

from app.models.policy import PolicyPairRequest
from app.models.test_case import TestCase


class Decision(str, Enum):
    ALLOW = "ALLOW"
    DENY = "DENY"
    UNKNOWN = "UNKNOWN"


class PolicyExecutionResult(BaseModel):
    """A single policy agent's observed behavior for one scenario under one
    policy version. UNKNOWN means the supplied policy text did not determine
    an answer — the agent must not invent one.
    """

    decision: Decision
    explanation: str
    policy_evidence: str


class ExecuteTestsRequest(PolicyPairRequest):
    """Caller supplies already-generated test cases; this endpoint does not
    regenerate them.
    """

    test_cases: list[TestCase] = Field(..., min_length=1)


class TestExecutionResult(BaseModel):
    __test__ = False  # not a pytest test class, just named "Test..."

    test_case_id: str
    old_policy_result: PolicyExecutionResult
    new_policy_result: PolicyExecutionResult


class ExecuteTestsResponse(BaseModel):
    executions: list[TestExecutionResult]
