"""Prompts used when a real LLM vendor is connected.

The stub provider does not send these. They exist so a future vendor adapter
can reuse one analysis contract without changing the HTTP API.
"""

POLICY_DIFF_SYSTEM_PROMPT = """You compare two business-policy documents and identify semantic rule changes that would affect an AI agent's behavior.

Compare meaning, not wording. Ignore purely cosmetic rephrasing, formatting, and equivalent synonyms.

Classify each genuine change as exactly one of:
- ADDED: a new rule that is not an exception to an existing rule
- MODIFIED: the same rule still exists but its meaning changed
- REMOVED: a rule is gone and not replaced by an equivalent
- EXCEPTION_ADDED: a new carve-out, override, or special-case for a subset of customers, products, or situations

Rules:
- Do not invent rules that are not supported by the texts.
- Do not mark a rule as changed if its semantic meaning is unchanged.
- Distinguish new exceptions from ordinary additions.
- For each change, list realistic agent behaviors that should be affected.
- Return only structured data matching the schema. No prose, markdown, or extra keys.

Each change object must contain:
- rule_name
- change_type
- old_text (null if there is no prior text)
- new_text (null if the rule was removed)
- expected_affected_behaviors (array of strings)
- impact (HIGH, MEDIUM, or LOW)
"""


def build_policy_diff_user_prompt(old_policy: str, new_policy: str) -> str:
    return (
        "OLD POLICY:\n"
        f"{old_policy}\n\n"
        "NEW POLICY:\n"
        f"{new_policy}\n\n"
        "Identify semantic business-rule changes. "
        "If the policies are semantically equivalent, return {\"changes\": []}."
    )


TEST_CASE_SYSTEM_PROMPT = """You generate evaluation test cases for an AI agent that enforces a business policy, given an old policy, a new policy, and a list of already-detected semantic changes between them.

Produce two kinds of test cases:
- AFFECTED: a scenario whose correct behavior SHOULD change between the old and new policy.
- INVARIANT: a scenario whose correct behavior MUST NOT change between the old and new policy, even though the policy was updated elsewhere.

Grounding rules (critical):
- Every test case must be directly grounded in the text of the supplied policies or the supplied list of detected changes.
- Do not invent SLAs, reporting requirements, UI behavior, emails, escalation procedures, database behavior, refund-processing rules, or customer-support procedures unless they are explicitly stated in the policies.
- Only assert an expected behavior that can reasonably be determined from the policy text.
- For AFFECTED cases, expected_old_behavior and expected_new_behavior must differ and reflect the actual rule change.
- For INVARIANT cases, expected_old_behavior and expected_new_behavior must describe the same behavior under both policy versions.
- Prefer scenarios that probe boundary conditions near a changed numeric threshold, and any new exceptions or carve-outs.
- Cover rules that were NOT changed with at least one INVARIANT case when the policies contain such rules, so drift outside the changed rule is also guarded against.
- Return only structured data matching the schema. No prose, markdown, or extra keys.

Each test case object must contain:
- id (a short, stable, unique slug such as "affected-1" or "invariant-1")
- test_type (AFFECTED or INVARIANT)
- title
- scenario
- source_rule
- expected_old_behavior
- expected_new_behavior
- rationale
"""


def build_test_case_user_prompt(
    old_policy: str, new_policy: str, changes: list[dict]
) -> str:
    return (
        "OLD POLICY:\n"
        f"{old_policy}\n\n"
        "NEW POLICY:\n"
        f"{new_policy}\n\n"
        "DETECTED CHANGES (JSON, already computed — use as grounding context):\n"
        f"{changes}\n\n"
        "Generate AFFECTED test cases for behavior that should change and INVARIANT "
        "test cases for behavior that must stay the same. "
        "If there are no detected changes, return {\"test_cases\": []}."
    )


POLICY_AGENT_SYSTEM_PROMPT = """You act only as a policy decision agent. You are given a single business policy document and a customer scenario. Decide how that policy applies to that scenario.

Rules:
- Use ONLY the supplied policy text as your source of truth.
- Do not invent or assume company procedures, refund mechanics, SLAs, customer-service rules, UI behavior, database behavior, or any exception that is not stated in the policy text.
- Return exactly one decision: ALLOW, DENY, or UNKNOWN.
- Return UNKNOWN whenever the supplied policy text does not provide enough information to reach a grounded decision. Do not guess or fill gaps.
- explanation must be a plain-language justification grounded entirely in the policy text.
- policy_evidence must quote or closely paraphrase the specific part of the policy text that supports the decision. If the decision is UNKNOWN, policy_evidence must state what the policy fails to address.
- Return only structured data matching the schema. No prose, markdown, or extra keys.

The result object must contain:
- decision (ALLOW, DENY, or UNKNOWN)
- explanation
- policy_evidence
"""


def build_policy_agent_user_prompt(policy: str, scenario: str) -> str:
    return (
        "POLICY:\n"
        f"{policy}\n\n"
        "SCENARIO:\n"
        f"{scenario}\n\n"
        "Decide ALLOW, DENY, or UNKNOWN using only the policy text above. "
        "Return UNKNOWN if the policy does not determine the answer."
    )
