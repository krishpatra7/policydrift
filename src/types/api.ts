// Types mirroring the PolicyDrift backend's Pydantic models
// (backend/app/models/*.py). Keep these in sync with the backend —
// they are the contract between the frontend and the FastAPI service.

export type Decision = "ALLOW" | "DENY" | "UNKNOWN";

export type ChangeType = "ADDED" | "MODIFIED" | "REMOVED" | "EXCEPTION_ADDED";

export type ImpactLevel = "HIGH" | "MEDIUM" | "LOW";

export type TestCaseType = "AFFECTED" | "INVARIANT";

export type RegressionClassification =
  "EXPECTED_CHANGE" | "STABLE" | "UNEXPECTED_REGRESSION" | "PRE_EXISTING_FAILURE" | "UNRESOLVED";

/* ------------------------------------------------------------------ */
/* Policy diff                                                         */
/* ------------------------------------------------------------------ */

export interface PolicyChange {
  rule_name: string;
  change_type: ChangeType;
  old_text: string | null;
  new_text: string | null;
  expected_affected_behaviors: string[];
  impact: ImpactLevel;
}

export interface PolicyDiffRequest {
  old_policy: string;
  new_policy: string;
}

export interface PolicyDiffResponse {
  changes: PolicyChange[];
}

/* ------------------------------------------------------------------ */
/* Test case generation                                                */
/* ------------------------------------------------------------------ */

export interface TestCase {
  id: string;
  test_type: TestCaseType;
  title: string;
  scenario: string;
  source_rule: string;
  expected_old_behavior: string;
  expected_new_behavior: string;
  expected_old_decision: Decision;
  expected_new_decision: Decision;
  rationale: string;
}

export interface TestCaseGenerationRequest {
  old_policy: string;
  new_policy: string;
}

export interface TestCaseGenerationResponse {
  test_cases: TestCase[];
}

/* ------------------------------------------------------------------ */
/* Execution                                                           */
/* ------------------------------------------------------------------ */

export interface PolicyExecutionResult {
  decision: Decision;
  explanation: string;
  policy_evidence: string;
}

export interface TestExecutionResult {
  test_case_id: string;
  old_policy_result: PolicyExecutionResult;
  new_policy_result: PolicyExecutionResult;
}

export interface ExecuteTestsRequest {
  old_policy: string;
  new_policy: string;
  test_cases: TestCase[];
}

export interface ExecuteTestsResponse {
  executions: TestExecutionResult[];
}

/* ------------------------------------------------------------------ */
/* Regression classification                                           */
/* ------------------------------------------------------------------ */

export interface ClassifyRegressionsRequest {
  test_cases: TestCase[];
  executions: TestExecutionResult[];
}

export interface RegressionResult {
  test_case_id: string;
  test_type: TestCaseType;
  expected_old_decision: Decision;
  expected_new_decision: Decision;
  observed_old_decision: Decision;
  observed_new_decision: Decision;
  classification: RegressionClassification;
  passed: boolean;
  reason: string;
}

export interface RegressionSummary {
  total_tests: number;
  passed_tests: number;
  failed_tests: number;
  expected_changes: number;
  stable_behaviors: number;
  unexpected_regressions: number;
  pre_existing_failures: number;
  unresolved: number;
  regression_rate: number;
}

export interface ClassifyRegressionsResponse {
  results: RegressionResult[];
  summary: RegressionSummary;
}

/* ------------------------------------------------------------------ */
/* Runs                                                                 */
/* ------------------------------------------------------------------ */

export interface RunCreateRequest {
  name: string | null;
  old_policy: string;
  new_policy: string;
  policy_changes: PolicyChange[];
  test_cases: TestCase[];
  executions: TestExecutionResult[];
  regression: ClassifyRegressionsResponse;
}

export interface RunCreateResponse {
  id: string;
  created_at: string;
  status: string;
  summary: RegressionSummary;
}

export interface RunSummary {
  id: string;
  name: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  policy_change_count: number;
  total_tests: number;
  passed_tests: number;
  failed_tests: number;
  unexpected_regressions: number;
  regression_rate: number;
}

export interface RunDetail {
  id: string;
  name: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  old_policy: string;
  new_policy: string;
  policy_changes: PolicyChange[];
  test_cases: TestCase[];
  executions: TestExecutionResult[];
  regression: ClassifyRegressionsResponse;
}
