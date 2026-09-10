import type { PolicyTestRun, RunStatus, TestResult } from "@/types/policyDrift";
import { runs } from "./mockData";
import { getPolicyChanges } from "./policies";
import { getTestCases } from "./testSuites";

const createdRuns: PolicyTestRun[] = [];

export function getRuns(): PolicyTestRun[] {
  return [...createdRuns, ...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function getRunById(id: string): PolicyTestRun | undefined {
  return getRuns().find((r) => r.id === id);
}

export function getFeaturedRun(): PolicyTestRun {
  return runs[0]!;
}

export function getRegressions(): Array<{ run: PolicyTestRun; result: TestResult }> {
  return getRuns().flatMap((run) =>
    run.results
      .filter((r) => r.status === "UNEXPECTED_REGRESSION" || r.status === "EXPECTED_CHANGE_FAIL")
      .map((result) => ({ run, result })),
  );
}

export function getRegressionDetails(
  runId: string,
  testCaseId: string,
): { run: PolicyTestRun; result: TestResult } | undefined {
  const run = getRunById(runId);
  const result = run?.results.find((r) => r.testCaseId === testCaseId);
  if (!run || !result) return undefined;
  return { run, result };
}

export interface CreateRunInput {
  agentId: string;
  policyId: string;
  fromVersion: string;
  toVersion: string;
  suiteId: string;
}

/**
 * Creates a new run by replaying the closest historical evaluation for the
 * selected policy transition, or by producing an all-stable baseline run.
 */
export function createRun(input: CreateRunInput): PolicyTestRun {
  const id = `run_${1100 + createdRuns.length}`;
  const template = runs.find(
    (r) =>
      r.policyId === input.policyId &&
      r.fromVersion === input.fromVersion &&
      r.toVersion === input.toVersion,
  );

  const results: TestResult[] = template
    ? template.results.map((r) => ({ ...r, id: `${id}_${r.testCaseId}`, runId: id }))
    : getTestCases(input.suiteId).map((tc) => ({
        id: `${id}_${tc.id}`,
        runId: id,
        testCaseId: tc.id,
        status: "STABLE" as const,
        policyRelevance: "UNAFFECTED" as const,
        oldBehavior: tc.expectedBehavior,
        expectedNewBehavior: tc.expectedBehavior,
        actualNewBehavior: tc.expectedBehavior,
      }));

  const unexpected = results.filter((r) => r.status === "UNEXPECTED_REGRESSION").length;
  const fails = results.filter((r) => r.status === "EXPECTED_CHANGE_FAIL").length;
  const status: RunStatus =
    unexpected > 0 ? "REVIEW_REQUIRED" : fails > 0 ? "REGRESSION_DETECTED" : "SAFE_TO_DEPLOY";

  const run: PolicyTestRun = {
    id,
    policyId: input.policyId,
    fromVersion: input.fromVersion,
    toVersion: input.toVersion,
    agentId: input.agentId,
    suiteId: input.suiteId,
    status,
    startedAt: new Date().toISOString(),
    durationMs: 187_000,
    changeCount: getPolicyChanges(input.policyId, input.fromVersion, input.toVersion).length,
    summary: template
      ? template.summary
      : "No behavioral drift detected across the evaluated invariant cases.",
    stats: template
      ? template.stats
      : {
          totalCases: results.length,
          affectedCases: 0,
          expectedChangePass: 0,
          expectedChangeFail: 0,
          stable: results.length,
          unexpectedRegressions: 0,
          preservationRate: 100,
        },
    results,
  };

  createdRuns.unshift(run);
  return run;
}
