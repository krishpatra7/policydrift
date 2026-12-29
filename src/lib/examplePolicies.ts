/**
 * Bundled demo policy pairs for the default `LLM_PROVIDER=stub` backend.
 *
 * The stub provider is deterministic and makes no paid API calls, but it is
 * only *partly* grounded: it returns a fixed set of policy changes and test
 * cases describing a returns policy, while the execution step reads the
 * actual policy text you supply. So the stub can only produce a meaningful
 * (non-UNKNOWN) decision when the supplied policy actually states the rules
 * those fixed test cases probe — a "standard" window, a "premium" window and
 * a "damaged" item window, each with an explicit day count.
 *
 * These two pairs satisfy that contract, so they let the whole
 * diff -> generate -> execute -> classify -> persist pipeline be demonstrated
 * end to end with no API key. Run arbitrary policy text against
 * `LLM_PROVIDER=openai` instead. The expected outcomes below are produced by
 * the real pipeline, not hardcoded in the UI.
 */
export interface ExamplePolicyPair {
  key: string;
  label: string;
  description: string;
  oldPolicy: string;
  newPolicy: string;
  /** What the pipeline actually returns for this pair under the stub provider. */
  expectedOutcome: string;
}

const OLD_POLICY = `Returns & Refunds Policy - v1.4 (effective 1 January 2026)

1. Standard customers may return eligible items within 30 days of delivery for a full refund.
2. Premium members may return eligible items within 30 days of delivery for a full refund.
3. Items damaged on arrival may be exchanged within 60 days of delivery.
4. Items must be unused and in their original packaging.
5. Original shipping charges are non-refundable.
`;

export const EXAMPLE_POLICY_PAIRS: ReadonlyArray<ExamplePolicyPair> = [
  {
    key: "clean",
    label: "Clean update",
    description:
      "Shortens the standard return window to 14 days while explicitly preserving the 30-day premium window.",
    oldPolicy: OLD_POLICY,
    newPolicy: `Returns & Refunds Policy - v2.0 (effective 1 April 2026)

1. Standard customers may return eligible items within 14 days of delivery for a full refund.
2. Premium members retain a 30 day return window on eligible items.
3. Items damaged on arrival may be exchanged within 60 days of delivery.
4. Items must be unused and in their original packaging.
5. Original shipping charges are non-refundable.
6. Refunds requested on fraud-flagged accounts are escalated to Trust & Safety.
`,
    expectedOutcome: "3/3 pass — 1 expected change, 2 stable, 0 regressions.",
  },
  {
    key: "regression",
    label: "Update with a regression",
    description:
      "The same 14-day change, but the premium window was shortened to 7 days by mistake — behavior drifted where the policy did not intend it to.",
    oldPolicy: OLD_POLICY,
    newPolicy: `Returns & Refunds Policy - v2.0-rc1 (effective 1 April 2026)

1. Standard customers may return eligible items within 14 days of delivery for a full refund.
2. Premium members may return eligible items within 7 days of delivery for a full refund.
3. Items damaged on arrival may be exchanged within 60 days of delivery.
4. Items must be unused and in their original packaging.
5. Original shipping charges are non-refundable.
6. Refunds requested on fraud-flagged accounts are escalated to Trust & Safety.
`,
    expectedOutcome: "2/3 pass — 1 unexpected regression on the premium return window.",
  },
];
