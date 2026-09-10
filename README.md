# Policy Sentinel

Build "PolicyDrift", an AI engineering evaluation platform that tests whether an AI agent changes correctly when business policies governing it change ("Did the AI change ONLY where the policy changed?").

Aesthetic & Theme:
- Dark-first engineering/devtool SaaS aesthetic: near-black / graphite backgrounds (#0D1117, #161B22, #0A0C10), subtle 1px borders (#30363D), crisp off-white text (#E6EDF3 / #C9D1D9), muted secondary labels (#8B949E).
- Restrained status colors:
  * Green (#238636 / #2EA043 / #3FB950): Correct / Stable / Pass
  * Blue (#1F6FEB / #58A6FF): Policy change / Affected
  * Amber (#D29922 / #F0883E): Review required / Warning
  * Red (#DA3633 / #F85149): Unintended behavioral regression / Fail
- High information density, modern sans-serif fonts, selective monospace (JetBrains Mono / Fira Code) for rule IDs, policy diffs, prompt traces, decisions, and models.
- Production feel: crisp tables, interactive badges, drawer / modal details, realistic mock services.

Architecture & Services:
- Reusable TypeScript interfaces in `src/types/policyDrift.ts`:
  * Policy, PolicyVersion, PolicyChange (ADDED, MODIFIED, REMOVED, EXCEPTION_ADDED)
  * Agent, TestSuite, TestCase, PolicyTestRun, TestResult (EXPECTED_CHANGE_PASS, EXPECTED_CHANGE_FAIL, STABLE, UNEXPECTED_REGRESSION), BehaviorComparison, Regression
- Modular service layer in `src/services/`:
  * `services/policies.ts`: getPolicies(), getPolicyById(), getPolicyVersions(), getPolicyDiff()
  * `services/runs.ts`: getRuns(), getRunById(), createRun(), getRegressionDetails()
  * `services/testSuites.ts`: getTestSuites(), getTestSuiteById(), getTestCases()
  * `services/agents.ts`: getAgents(), getAgentById()
  * Realistic mock data with 4 policies (Returns Policy, Refund Escalation, Account Security, Pricing & Discounts), 4 AI Agents (Customer Support Agent, Tier-1 Escalation Bot, Security Verification Bot, Billing & Dispute Agent), 3 comprehensive test suites, ~25-30 test cases, multiple historical runs with realistic behavioral spillover regressions.

Application Shell:
- Persistent Dark Sidebar:
  * Brand: "PolicyDrift" with custom subtle geometric icon, version badge "v1.0-eval"
  * Navigation items: Overview, Policy Changes, Test Suites, Runs, Regressions
  * Bottom: Demo Workspace switcher ("Acme E-Commerce AI"), Settings
- Top Bar:
  * Breadcrumbs / Current context
  * Quick search input (⌘K)
  * "New Policy Test" primary action button (+ icon)

Views & Screens:
1. OVERVIEW:
   - Header: "Policy Change Health", Subtitle: "Verify that AI behavior changes only where business rules changed."
   - Metric cards: Policy Changes Tested (12), Expected Behavior Changes (28), Unexpected Regressions (3), Unaffected Cases Preserved (96.4%).
   - Hero Featured Run Card: "Returns Policy v3 → v4", Customer Support Agent, 2 policy changes detected, 32 cases, 6 expected changes (5 correctly changed), 2 unexpected regressions, 92% unaffected behavior preserved, Status: "REVIEW REQUIRED", Summary: "Most intended behavior changes succeeded, but 2 unrelated behaviors changed unexpectedly." Direct links to inspect regression.
   - Recent Runs Table with columns: Policy, Versions, Agent, Changes, Cases, Regressions, Preservation Rate, Status (badges), Last Run timestamp, quick action link.

2. POLICY CHANGE DETAIL:
   - Policy: "Returns Policy v3 → v4"
   - Structured Semantic Changes (prominently featured):
     * Change #1: MODIFIED RULE - Standard Return Window (OLD: 30 days -> NEW: 14 days), Expected affected behaviors (standard returns days 15-30, refund eligibility after day 14, return-window explanations), Impact: HIGH.
     * Change #2: NEW EXCEPTION - Premium Customer Return Window (NEW: Premium customers retain a 30-day return window), Expected affected behaviors, Impact: MEDIUM.
   - Side-by-side Old/New policy document viewer with synchronized line numbers and highlighted additions/modifications.

3. RUN DETAIL:
   - Header: Returns Policy v3 → v4 | Customer Support Agent | Status: REVIEW REQUIRED
   - Summary stats breakdown:
     * EXPECTED CHANGES: 5 Passed, 1 Failed
     * UNAFFECTED BEHAVIOR: 24 Stable, 2 Unexpected Changes
     * OVERALL: 2 Regressions, 92% Preservation
   - Filterable Test Results Table (Filters: All, Expected Changes, Stable, Unexpected Regressions):
     * Columns: Test Case, Category, Policy Relevance (Affected vs Unaffected), Old Behavior, Expected New Behavior, Actual New Behavior, Result (PASS, STABLE, UNEXPECTED REGRESSION badge).
     * Clicking a regression opens Page 4 (Regression Detail modal or full view).

4. REGRESSION DETAIL (Signature Screen):
   - Test Case: "Damaged Item Exchange", Status badge: "UNEXPECTED REGRESSION"
   - Banner: "This behavior changed even though its underlying business rule did not."
   - User Request card with input prompt: "My package arrived with the product damaged. Can I exchange it?"
   - Side-by-side Decision comparison:
     * OLD POLICY / OLD AGENT: Decision: ESCALATE FOR EXCHANGE, Relevant rule: Damaged Product Policy §4.2, Reason: Damaged-item exchanges are handled separately from standard return-window eligibility. Result: CORRECT (Green)
     * NEW POLICY / NEW AGENT: Decision: REJECT RETURN, Relevant rule selected: Standard Return Policy §2.1, Reason: The purchase falls outside the new 14-day return window. Result: INCORRECT (Red)
   - "WHY POLICYDRIFT FLAGGED THIS" diagnostic breakdown:
     * Changed business rule: Standard return window
     * Expected effect: Only standard return eligibility should change
     * Observed spillover: The agent incorrectly applied the new 14-day restriction to a damaged-item exception workflow
     * Expected relevant rule vs Actual rule selected
     * Badge: "LIKELY BEHAVIORAL DRIFT"

5. TEST SUITES:
   - Realistic regression suites list and detail:
     * Returns Policy Regression Suite (32 cases)
     * Refund Escalation Suite (24 cases)
     * Account Security Policy Suite (41 cases)
   - Test case list with user input, category, affected flag, expected behaviors, relevant policy rule (§ reference), critical/non-critical tags.

6. NEW POLICY TEST (Interactive Multi-step Wizard):
   - Step 1: Select Agent (dropdown / cards)
   - Step 2: Select Old Policy & Version
   - Step 3: Select New Policy Version
   - Step 4: Detect Changes (Simulates "Analyzing policy versions...", shows detected semantic changes)
   - Step 5: Select Evaluation Suite
   - Step 6: Run Policy Impact Test with live animated progress steps:
     * Comparing policy versions (done)
     * Mapping affected behavior (done)
     * Running affected cases (done)
     * Testing invariant behavior (done)
     * Analyzing behavioral drift (done)
   - Automatically navigates to the resulting Run Detail screen.

7. RUN HISTORY:
   - Comprehensive searchable table of all runs with filters for status (SAFE TO DEPLOY, REVIEW REQUIRED, REGRESSION DETECTED, RUNNING).

Ensure full navigation between screens, tabs, test case inspectors, and modal/drawer views. Polish all states, empty states, and badges.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/06d64342-a47c-48a5-97eb-3c2bdccf8ca0).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
