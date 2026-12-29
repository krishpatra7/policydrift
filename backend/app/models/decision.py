from enum import Enum


class Decision(str, Enum):
    """A policy decision outcome. Shared by expected decisions on a TestCase
    (Phase 3) and observed decisions from a PolicyExecutionResult (Phase 4)
    so Phase 5 can compare them directly without any translation layer.
    """

    ALLOW = "ALLOW"
    DENY = "DENY"
    UNKNOWN = "UNKNOWN"
