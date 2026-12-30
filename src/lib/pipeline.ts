import { apiClient, ApiError } from "@/lib/api-client";
import type { RunCreateResponse } from "@/types/api";

export type PipelineStage = "diff" | "test-cases" | "execute" | "classify" | "save";

export const PIPELINE_STAGES: ReadonlyArray<{ key: PipelineStage; label: string }> = [
  { key: "diff", label: "Analyzing policy changes…" },
  { key: "test-cases", label: "Generating evaluation cases…" },
  { key: "execute", label: "Executing old/new policy behavior…" },
  { key: "classify", label: "Classifying regressions…" },
  { key: "save", label: "Saving run…" },
];

/** Raised mid-pipeline so callers can report which stage failed. */
export class PipelineStageError extends Error {
  readonly stage: PipelineStage;
  override readonly cause: unknown;

  constructor(stage: PipelineStage, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "PipelineStageError";
    this.stage = stage;
    this.cause = cause;
  }
}

/** The policies produced nothing to test. A valid outcome, not a failure. */
export class NothingToTestError extends Error {
  readonly changeCount: number;

  constructor(changeCount: number) {
    super("No test cases were generated for this policy pair.");
    this.name = "NothingToTestError";
    this.changeCount = changeCount;
  }
}

export interface RunPipelineInput {
  name: string;
  oldPolicy: string;
  newPolicy: string;
}

export interface RunPipelineResult {
  runId: string;
  createdAt: string;
}

/**
 * Runs the full PolicyDrift evaluation pipeline against the real backend:
 * diff -> generate test cases -> execute -> classify -> persist. Each step's
 * request depends on the previous step's response, so this must run
 * sequentially. `onStage` fires right before each network call starts.
 */
export async function runPolicyDriftPipeline(
  input: RunPipelineInput,
  onStage: (stage: PipelineStage) => void,
): Promise<RunPipelineResult> {
  const old_policy = input.oldPolicy;
  const new_policy = input.newPolicy;

  onStage("diff");
  const diff = await guard("diff", () => apiClient.policyDiff({ old_policy, new_policy }));

  onStage("test-cases");
  const testCases = await guard("test-cases", () =>
    apiClient.generateTestCases({ old_policy, new_policy }),
  );
  if (testCases.test_cases.length === 0) throw new NothingToTestError(diff.changes.length);

  onStage("execute");
  const executions = await guard("execute", () =>
    apiClient.executeTests({ old_policy, new_policy, test_cases: testCases.test_cases }),
  );

  onStage("classify");
  const regression = await guard("classify", () =>
    apiClient.classifyRegressions({
      test_cases: testCases.test_cases,
      executions: executions.executions,
    }),
  );

  onStage("save");
  const run: RunCreateResponse = await guard("save", () =>
    apiClient.createRun({
      name: input.name.trim() || null,
      old_policy,
      new_policy,
      policy_changes: diff.changes,
      test_cases: testCases.test_cases,
      executions: executions.executions,
      regression,
    }),
  );

  return { runId: run.id, createdAt: run.created_at };
}

async function guard<T>(stage: PipelineStage, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw new PipelineStageError(stage, error);
  }
}

export function pipelineErrorMessage(error: unknown): string {
  const cause = error instanceof PipelineStageError ? error.cause : error;
  if (cause instanceof ApiError) return cause.message;
  if (cause instanceof Error) return cause.message;
  return "An unknown error occurred.";
}
