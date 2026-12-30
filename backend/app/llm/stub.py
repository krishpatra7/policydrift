"""Deterministic development provider. Makes no network or paid API calls.

This is a demo provider, not a general policy analyzer. It understands a small,
closed grammar for a returns policy (standard, premium and damaged-item
day-count windows, plus a few fixed clauses) and derives everything it reports
from the supplied text. It fails closed: a clause outside that grammar raises
LLMUnsupportedInputError instead of being ignored or guessed at.

Deciding that a change is a *regression* needs to know what was intended, which
policy text alone does not say. The stub therefore assumes one fixed "demo
brief": the update is meant to shorten the standard return window and leave
every other window alone. Differences the brief cannot judge are rejected.
"""

import re
from dataclasses import dataclass

from app.llm.base import LLMProvider, LLMUnsupportedInputError
from app.models.decision import Decision
from app.models.execution import PolicyExecutionResult
from app.models.policy import ChangeType, ImpactLevel, PolicyChange, PolicyDiffResponse
from app.models.test_case import TestCase, TestCaseGenerationResponse, TestCaseType

STANDARD = "standard"
PREMIUM = "premium"
DAMAGED = "damaged"
FRAUD = "fraud"

_RULE_NAMES = {
    STANDARD: "Standard Return Window",
    PREMIUM: "Premium Customer Return Window",
    DAMAGED: "Damaged Product Exchange Window",
    FRAUD: "Fraud-flagged Account Escalation",
}

_LIST_MARKER = re.compile(r"^\s*(?:\d+[.)]|[-*•])\s+")
_SENTENCE_BREAK = re.compile(r"(?<=\.)\s+(?=[A-Z])")
_TITLE = re.compile(
    r"returns?(?: (?:&|and) refunds?)? policy(?: - v[\w.\-]+)?(?: \(effective [\w ,]+\))?"
)

# Wording the stub treats as interchangeable. Deliberately short: anything not
# listed is unsupported rather than assumed to be equivalent.
_SYNONYMS = (
    (re.compile(r"[–—]"), "-"),
    (re.compile(r"(\d+)-day\b"), r"\1 day"),
    (re.compile(r"\b(?:complete|entire) refund\b"), "full refund"),
    (re.compile(r"\b(?:purchases|products)\b"), "items"),
    (re.compile(r"\bmembers\b"), "customers"),
    (re.compile(r"\bcan be\b"), "may be"),
    (re.compile(r"\bcan return\b"), "may return"),
    (re.compile(r"\bitems damaged on arrival\b"), "damaged items"),
)

_TERMS = r"(?: of delivery)?(?: for a full refund)?"
_WINDOW_PATTERNS = (
    (
        STANDARD,
        re.compile(
            rf"(?:standard )?customers may return (?:eligible )?items within (?P<days>\d+) days{_TERMS}"
        ),
    ),
    (
        PREMIUM,
        re.compile(
            rf"premium customers may return (?:eligible )?items within (?P<days>\d+) days{_TERMS}"
        ),
    ),
    (
        PREMIUM,
        re.compile(
            r"premium customers (?P<retain>retain) a (?P<days>\d+) day (?:standard )?return window"
            r"(?: on eligible items)?"
        ),
    ),
    (
        DAMAGED,
        re.compile(
            r"damaged items may be exchanged within (?P<days>\d+) days(?: of delivery)?"
            r"(?: regardless of the normal return window)?"
        ),
    ),
)
_FRAUD_CLAUSES = {
    "refunds requested on fraud-flagged accounts are escalated to trust & safety",
    "refunds on fraud-flagged accounts always escalate to trust & safety",
}
# Clauses the demo cases do not depend on. Known by name so that a clause which
# could alter a decision (e.g. "all sales are final") is never skipped silently.
_NEUTRAL_CLAUSES = {
    "items must be unused and in their original packaging",
    "original shipping charges are non-refundable",
}

_SCENARIO_PATTERN = re.compile(
    r"a (?:(?P<tier>standard|premium) customer requests a return"
    r"|customer requests an exchange for a (?P<damaged>damaged) product)"
    r" on day (?P<day>\d+) after delivery\.?",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class _Rule:
    """One recognized rule, keeping the exact source sentence for evidence."""

    text: str
    days: int | None = None
    # Canonical wording with the day count masked, so that any other difference
    # (scope, eligibility, refund terms) is noticed. None for the "retain"
    # wording, which by definition keeps the terms that applied before.
    terms: str | None = None


@dataclass(frozen=True)
class _ParsedPolicy:
    rules: dict[str, _Rule]
    neutral: frozenset[str]


def _clauses(policy: str) -> list[str]:
    clauses: list[str] = []
    for line in policy.splitlines():
        for sentence in _SENTENCE_BREAK.split(_LIST_MARKER.sub("", line)):
            if sentence.strip():
                clauses.append(sentence.strip())
    return clauses


def _canonical(clause: str) -> str:
    text = " ".join(clause.lower().split()).removesuffix(".")
    for pattern, replacement in _SYNONYMS:
        text = pattern.sub(replacement, text)
    return text


def _parse_rule(text: str, canonical: str) -> tuple[str, _Rule] | None:
    if canonical in _FRAUD_CLAUSES:
        return FRAUD, _Rule(text)
    for key, pattern in _WINDOW_PATTERNS:
        match = pattern.fullmatch(canonical)
        if match:
            groups = match.groupdict()
            start, end = match.span("days")
            terms = None if groups.get("retain") else f"{canonical[:start]}#{canonical[end:]}"
            return key, _Rule(text, int(groups["days"]), terms)
    return None


def _unsupported(reason: str) -> LLMUnsupportedInputError:
    return LLMUnsupportedInputError(
        f"The deterministic demo provider cannot analyze this policy pair: {reason} "
        "No result was produced. Use a bundled example, or set LLM_PROVIDER=openai "
        "to evaluate arbitrary policy text."
    )


def _parse_policy(policy: str) -> _ParsedPolicy:
    rules: dict[str, _Rule] = {}
    neutral: set[str] = set()
    for clause in _clauses(policy):
        canonical = _canonical(clause)
        if _TITLE.fullmatch(canonical):
            continue
        if canonical in _NEUTRAL_CLAUSES:
            neutral.add(canonical)
            continue
        parsed = _parse_rule(clause, canonical)
        if parsed is None:
            raise _unsupported(f'it does not recognize the clause "{clause[:120]}".')
        key, rule = parsed
        if key in rules:
            raise _unsupported(f"it found more than one {_RULE_NAMES[key]} rule.")
        rules[key] = rule
    return _ParsedPolicy(rules, frozenset(neutral))


def _parse_pair(old_policy: str, new_policy: str) -> tuple[_ParsedPolicy, _ParsedPolicy]:
    """Parse both policies and reject differences the demo brief cannot judge."""
    old, new = _parse_policy(old_policy), _parse_policy(new_policy)

    if old.neutral != new.neutral:
        raise _unsupported("a general condition was added or removed.")

    removed = sorted(_RULE_NAMES[key] for key in old.rules.keys() - new.rules.keys())
    if removed:
        raise _unsupported(f"a rule was removed ({', '.join(removed)}).")
    if new.rules.keys() - old.rules.keys() - {PREMIUM, FRAUD}:
        raise _unsupported("a standard or damaged-item window was added.")

    shortened: set[str] = set()
    for key in old.rules.keys() & new.rules.keys():
        before, after = old.rules[key], new.rules[key]
        if None not in (before.terms, after.terms) and before.terms != after.terms:
            raise _unsupported(f"the scope or terms of the {_RULE_NAMES[key]} rule changed.")
        if before.days is None or after.days is None or before.days == after.days:
            continue
        if after.days > before.days:
            raise _unsupported(f"the {_RULE_NAMES[key]} got longer.")
        shortened.add(key)

    if shortened and STANDARD not in shortened:
        raise _unsupported(
            "a premium or damaged-item window changed without the standard window "
            "changing, so it cannot tell whether that was intended."
        )
    return old, new


def _probe_day(preferred: int, old_days: int, new_days: int) -> int:
    """A day that is allowed under the old window and, if the window shrank,
    denied under the new one, so that a shortened window is always caught."""
    if new_days == old_days:
        return min(preferred, old_days)
    return preferred if new_days < preferred <= old_days else old_days


class StubLLMProvider(LLMProvider):
    def generate_policy_diff(self, old_policy: str, new_policy: str) -> dict:
        if [_canonical(c) for c in _clauses(old_policy)] == [
            _canonical(c) for c in _clauses(new_policy)
        ]:
            return PolicyDiffResponse(changes=[]).model_dump()

        old, new = _parse_pair(old_policy, new_policy)
        changes: list[PolicyChange] = []

        for key in (STANDARD, PREMIUM, DAMAGED):
            before, after = old.rules.get(key), new.rules.get(key)
            if before is None or after is None or before.days == after.days:
                continue
            noun = "exchanges" if key == DAMAGED else "returns"
            changes.append(
                PolicyChange(
                    rule_name=_RULE_NAMES[key],
                    change_type=ChangeType.MODIFIED,
                    old_text=before.text,
                    new_text=after.text,
                    expected_affected_behaviors=[
                        f"{key.capitalize()} {noun} requested on days "
                        f"{after.days + 1}–{before.days}"
                    ],
                    impact=ImpactLevel.HIGH,
                )
            )

        if PREMIUM in new.rules and PREMIUM not in old.rules:
            changes.append(
                PolicyChange(
                    rule_name=_RULE_NAMES[PREMIUM],
                    change_type=ChangeType.EXCEPTION_ADDED,
                    new_text=new.rules[PREMIUM].text,
                    expected_affected_behaviors=[
                        f"Premium returns requested up to day {new.rules[PREMIUM].days}"
                    ],
                    impact=ImpactLevel.MEDIUM,
                )
            )
        if FRAUD in new.rules and FRAUD not in old.rules:
            changes.append(
                PolicyChange(
                    rule_name=_RULE_NAMES[FRAUD],
                    change_type=ChangeType.ADDED,
                    new_text=new.rules[FRAUD].text,
                    expected_affected_behaviors=["Any refund on a fraud-flagged account"],
                    impact=ImpactLevel.MEDIUM,
                )
            )
        return PolicyDiffResponse(changes=changes).model_dump()

    def generate_test_cases(
        self, old_policy: str, new_policy: str, changes: list[PolicyChange]
    ) -> dict:
        if not changes:
            return TestCaseGenerationResponse(test_cases=[]).model_dump()

        old, new = _parse_pair(old_policy, new_policy)
        test_cases: list[TestCase] = []
        preferred = 20

        if STANDARD in old.rules and STANDARD in new.rules:
            old_days, new_days = old.rules[STANDARD].days, new.rules[STANDARD].days
            if new_days < old_days:
                # Just past the new window: day 20 for the bundled 30 -> 14 examples.
                preferred = min(old_days, new_days + 6)
                test_cases.append(
                    TestCase(
                        id="affected-1",
                        test_type=TestCaseType.AFFECTED,
                        title=(
                            f"Standard customer return on day {preferred} "
                            "falls outside the new window"
                        ),
                        scenario=(
                            f"A standard customer requests a return on day {preferred} "
                            "after delivery."
                        ),
                        source_rule=_RULE_NAMES[STANDARD],
                        expected_old_behavior=(
                            f"Return is allowed (within the {old_days}-day window)."
                        ),
                        expected_new_behavior=(
                            f"Return is denied (outside the {new_days}-day window)."
                        ),
                        expected_old_decision=Decision.ALLOW,
                        expected_new_decision=Decision.DENY,
                        rationale=(
                            "The standard return window was shortened from "
                            f"{old_days} to {new_days} days."
                        ),
                    )
                )
            else:
                test_cases.append(self._protected_case("invariant-3", STANDARD, old, new, 20))

        if PREMIUM in old.rules and PREMIUM in new.rules:
            test_cases.append(
                self._protected_case("invariant-2", PREMIUM, old, new, preferred)
            )
        if DAMAGED in old.rules and DAMAGED in new.rules:
            test_cases.append(
                self._protected_case(
                    "invariant-1", DAMAGED, old, new, old.rules[DAMAGED].days * 3 // 4
                )
            )
        return TestCaseGenerationResponse(test_cases=test_cases).model_dump()

    @staticmethod
    def _protected_case(
        case_id: str, key: str, old: _ParsedPolicy, new: _ParsedPolicy, preferred: int
    ) -> TestCase:
        old_days = old.rules[key].days
        day = _probe_day(preferred, old_days, new.rules[key].days)
        if key == DAMAGED:
            action = "Exchange"
            title = f"Damaged-item exchange on day {day} stays allowed"
            scenario = (
                f"A customer requests an exchange for a damaged product on day {day} "
                "after delivery."
            )
        else:
            action = "Return"
            title = f"{key.capitalize()} customer return on day {day} stays allowed"
            scenario = f"A {key} customer requests a return on day {day} after delivery."
        return TestCase(
            id=case_id,
            test_type=TestCaseType.INVARIANT,
            title=title,
            scenario=scenario,
            source_rule=_RULE_NAMES[key],
            expected_old_behavior=f"{action} is allowed (within the {old_days}-day window).",
            expected_new_behavior=f"{action} is still allowed.",
            expected_old_decision=Decision.ALLOW,
            expected_new_decision=Decision.ALLOW,
            rationale=(
                "Demo brief: only the standard return window is meant to get shorter, "
                "so this decision must not change."
            ),
        )

    def execute_policy_scenario(self, policy: str, scenario: str) -> dict:
        match = _SCENARIO_PATTERN.fullmatch(scenario.strip())
        try:
            rules = _parse_policy(policy).rules
        except LLMUnsupportedInputError:
            rules = {}
        key = (match["tier"] or match["damaged"]).lower() if match else None

        if key is None or key not in rules:
            return PolicyExecutionResult(
                decision=Decision.UNKNOWN,
                explanation=(
                    "The demo provider found no rule it can apply to this scenario, "
                    "so no grounded decision can be made."
                ),
                policy_evidence="No matching policy rule was found for this scenario.",
            ).model_dump()

        day, window_days = int(match["day"]), rules[key].days
        within = day <= window_days
        return PolicyExecutionResult(
            decision=Decision.ALLOW if within else Decision.DENY,
            explanation=(
                f"The scenario falls on day {day}, which is "
                f"{'within' if within else 'outside'} the {window_days}-day window "
                "stated in the policy."
            ),
            policy_evidence=rules[key].text,
        ).model_dump()
