from enum import Enum

from pydantic import BaseModel, Field, field_validator


class ChangeType(str, Enum):
    ADDED = "ADDED"
    MODIFIED = "MODIFIED"
    REMOVED = "REMOVED"
    EXCEPTION_ADDED = "EXCEPTION_ADDED"


class ImpactLevel(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class PolicyPairRequest(BaseModel):
    """Shared shape for endpoints that take an old/new policy pair."""

    old_policy: str = Field(..., min_length=1, description="Previous policy document text.")
    new_policy: str = Field(..., min_length=1, description="Updated policy document text.")

    @field_validator("old_policy", "new_policy")
    @classmethod
    def strip_and_require_text(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("must not be empty or whitespace-only")
        return stripped


class PolicyDiffRequest(PolicyPairRequest):
    pass


class PolicyChange(BaseModel):
    rule_name: str
    change_type: ChangeType
    old_text: str | None = None
    new_text: str | None = None
    expected_affected_behaviors: list[str] = Field(default_factory=list)
    impact: ImpactLevel


class PolicyDiffResponse(BaseModel):
    changes: list[PolicyChange]
