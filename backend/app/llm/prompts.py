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
