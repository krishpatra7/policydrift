/** Derives a human-readable run outcome purely from real backend counters
 * (never fabricated) — mirrors the deploy-safety framing the UI used to get
 * from a mock `RunStatus`, but computed from actual regression numbers. */
export type RunOutcomeTone = "success" | "warning" | "danger";

export interface RunOutcome {
  label: string;
  tone: RunOutcomeTone;
}

export function computeRunOutcome(summary: {
  unexpected_regressions: number;
  failed_tests: number;
}): RunOutcome {
  if (summary.unexpected_regressions > 0) {
    return { label: "Regressions detected", tone: "danger" };
  }
  if (summary.failed_tests > 0) {
    return { label: "Review required", tone: "warning" };
  }
  return { label: "All tests passed", tone: "success" };
}
