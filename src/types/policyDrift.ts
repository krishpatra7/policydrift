// Core domain types for PolicyDrift — AI policy-change evaluation platform.

export type PolicyChangeType = "ADDED" | "MODIFIED" | "REMOVED" | "EXCEPTION_ADDED";
export type ImpactLevel = "HIGH" | "MEDIUM" | "LOW";

export type RunStatus =
  | "SAFE_TO_DEPLOY"
  | "REVIEW_REQUIRED"
  | "REGRESSION_DETECTED"
  | "RUNNING";

export type TestResultStatus =
  | "EXPECTED_CHANGE_PASS"
  | "EXPECTED_CHANGE_FAIL"
  | "STABLE"
  | "UNEXPECTED_REGRESSION";

export interface Policy {
  id: string;
  name: string;
  slug: string;
  domain: string;
  description: string;
  owner: string;
  latestVersion: string;
  versionCount: number;
  updatedAt: string;
}

export interface PolicyVersion {
  id: string;
  policyId: string;
  version: string;
  createdAt: string;
  author: string;
  note: string;
  /** Full policy document, one entry per line. */
  lines: string[];
}

export interface PolicyChange {
  id: string;
  policyId: string;
  fromVersion: string;
  toVersion: string;
  type: PolicyChangeType;
  title: string;
  ruleRef: string;
  oldValue: string | null;
  newValue: string | null;
  impact: ImpactLevel;
  expectedAffectedBehaviors: string[];
  rationale: string;
}

export type DiffLineType = "unchanged" | "added" | "removed" | "modified";

export interface DiffLine {
  type: DiffLineType;
  oldLineNumber: number | null;
  newLineNumber: number | null;
  oldText: string | null;
  newText: string | null;
}

export interface PolicyDiff {
  policy: Policy;
  from: PolicyVersion;
  to: PolicyVersion;
  changes: PolicyChange[];
  lines: DiffLine[];
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  model: string;
  description: string;
  governingPolicyIds: string[];
  status: "ACTIVE" | "STAGING" | "PAUSED";
  lastEvaluatedAt: string;
}

export interface TestCase {
  id: string;
  suiteId: string;
  name: string;
  category: string;
  input: string;
  /** Whether this case is expected to be affected by the policy change under test. */
  affected: boolean;
  relevantRule: string;
  expectedBehavior: string;
  critical: boolean;
}

export interface TestSuite {
  id: string;
  name: string;
  policyId: string;
  description: string;
  caseCount: number;
  criticalCount: number;
  categories: string[];
  updatedAt: string;
}

export interface DecisionSnapshot {
  label: string;
  decision: string;
  ruleSelected: string;
  reason: string;
  verdict: "CORRECT" | "INCORRECT";
}

export interface BehaviorComparison {
  before: DecisionSnapshot;
  after: DecisionSnapshot;
}

export interface Regression {
  changedRule: string;
  expectedEffect: string;
  observedSpillover: string;
  expectedRule: string;
  actualRule: string;
  verdict: string;
}

export interface TestResult {
  id: string;
  runId: string;
  testCaseId: string;
  status: TestResultStatus;
  policyRelevance: "AFFECTED" | "UNAFFECTED";
  oldBehavior: string;
  expectedNewBehavior: string;
  actualNewBehavior: string;
  comparison?: BehaviorComparison;
  regression?: Regression;
}

export interface RunStats {
  totalCases: number;
  affectedCases: number;
  expectedChangePass: number;
  expectedChangeFail: number;
  stable: number;
  unexpectedRegressions: number;
  preservationRate: number;
}

export interface PolicyTestRun {
  id: string;
  policyId: string;
  fromVersion: string;
  toVersion: string;
  agentId: string;
  suiteId: string;
  status: RunStatus;
  startedAt: string;
  durationMs: number;
  changeCount: number;
  summary: string;
  stats: RunStats;
  results: TestResult[];
}
