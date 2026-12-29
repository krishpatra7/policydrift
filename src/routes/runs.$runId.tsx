import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ChangeTypeBadge,
  ClassificationBadge,
  DecisionBadge,
  ImpactBadge,
  PassFailBadge,
  RunOutcomeBadge,
  TestCaseTypeBadge,
} from "@/components/policydrift/badges";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/policydrift/QueryState";
import { TestCaseInspector } from "@/components/policydrift/RegressionDetail";
import { StatBlock } from "@/components/policydrift/MetricCard";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, apiErrorMessage } from "@/lib/api-client";
import { computeRunOutcome } from "@/lib/runOutcome";
import { useRunQuery } from "@/services/runs";
import type { RegressionResult, TestCase, TestExecutionResult } from "@/types/api";

type Filter = "all" | "affected" | "invariant" | "regressions" | "failed";

export const Route = createFileRoute("/runs/$runId")({
  validateSearch: (search: Record<string, unknown>): { filter?: Filter } => ({
    filter: (search["filter"] as Filter | undefined) ?? "all",
  }),
  head: () => ({
    meta: [{ title: "Run Detail — PolicyDrift" }],
  }),
  component: RunDetail,
});

const filterTabs: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "All" },
  { key: "affected", label: "Affected" },
  { key: "invariant", label: "Invariant" },
  { key: "regressions", label: "Unexpected regressions" },
  { key: "failed", label: "Failed" },
];

interface JoinedRow {
  testCase: TestCase;
  execution: TestExecutionResult;
  regressionResult: RegressionResult;
}

function RunDetail() {
  const { runId } = Route.useParams();
  const { filter = "all" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: run, isLoading, isError, error, refetch } = useRunQuery(runId);
  const [selected, setSelected] = useState<JoinedRow | null>(null);

  const rows: JoinedRow[] = useMemo(() => {
    if (!run) return [];
    const executionsById = new Map(run.executions.map((e) => [e.test_case_id, e]));
    const resultsById = new Map(run.regression.results.map((r) => [r.test_case_id, r]));
    return run.test_cases
      .map((testCase) => {
        const execution = executionsById.get(testCase.id);
        const regressionResult = resultsById.get(testCase.id);
        if (!execution || !regressionResult) return null;
        return { testCase, execution, regressionResult };
      })
      .filter((r): r is JoinedRow => r !== null);
  }, [run]);

  const filteredRows = rows.filter((r) => {
    if (filter === "affected") return r.testCase.test_type === "AFFECTED";
    if (filter === "invariant") return r.testCase.test_type === "INVARIANT";
    if (filter === "regressions")
      return r.regressionResult.classification === "UNEXPECTED_REGRESSION";
    if (filter === "failed") return !r.regressionResult.passed;
    return true;
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl">
        <LoadingBlock label="Loading run…" />
      </div>
    );
  }

  if (isError || !run) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <Link to="/runs" className="text-xs text-info-bright hover:underline">
          ← Run history
        </Link>
        <ErrorBlock
          message={notFound ? `Run ${runId} was not found.` : apiErrorMessage(error)}
          onRetry={notFound ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const outcome = computeRunOutcome(run.regression.summary);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/runs" className="text-xs text-info-bright hover:underline">
            ← Run history
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {run.name ?? "Untitled run"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {new Date(run.created_at).toLocaleString("en-GB")} ·{" "}
            <span className="font-mono">{run.id}</span>
          </p>
        </div>
        <RunOutcomeBadge label={outcome.label} tone={outcome.tone} />
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        <StatBlock
          label="Expected changes"
          items={[
            {
              label: "Expected changes",
              value: run.regression.summary.expected_changes,
              tone: "text-success-bright",
            },
            {
              label: "Stable",
              value: run.regression.summary.stable_behaviors,
              tone: "text-foreground",
            },
          ]}
        />
        <StatBlock
          label="Failures"
          items={[
            {
              label: "Unexpected regressions",
              value: run.regression.summary.unexpected_regressions,
              tone: "text-danger-bright",
            },
            {
              label: "Pre-existing failures",
              value: run.regression.summary.pre_existing_failures,
              tone: "text-warning-bright",
            },
          ]}
        />
        <StatBlock
          label="Overall"
          items={[
            {
              label: "Passed / total",
              value: `${run.regression.summary.passed_tests}/${run.regression.summary.total_tests}`,
              tone: "text-foreground",
            },
            {
              label: "Regression rate",
              value: `${Math.round(run.regression.summary.regression_rate * 1000) / 10}%`,
              tone: "text-info-bright",
            },
          ]}
        />
      </div>

      {run.policy_changes.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Policy changes
          </h2>
          {run.policy_changes.map((change, idx) => (
            <div
              key={`${change.rule_name}-${idx}`}
              className="rounded-xl border border-border bg-card"
            >
              <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-5 py-3">
                <span className="font-mono text-xs text-muted-foreground">Change #{idx + 1}</span>
                <ChangeTypeBadge type={change.change_type} />
                <span className="text-sm font-semibold text-foreground">{change.rule_name}</span>
                <span className="ml-auto">
                  <ImpactBadge impact={change.impact} />
                </span>
              </div>
              <div className="grid gap-5 px-5 py-4 lg:grid-cols-2">
                <div className="space-y-3">
                  {change.old_text ? (
                    <div className="rounded-md border border-danger-bright/25 bg-danger/10 p-3">
                      <div className="text-[10px] uppercase tracking-wide text-danger-bright">
                        Old
                      </div>
                      <p className="mt-1 font-mono text-xs text-secondary-foreground">
                        {change.old_text}
                      </p>
                    </div>
                  ) : null}
                  {change.new_text ? (
                    <div className="rounded-md border border-success-bright/25 bg-success/10 p-3">
                      <div className="text-[10px] uppercase tracking-wide text-success-bright">
                        New
                      </div>
                      <p className="mt-1 font-mono text-xs text-secondary-foreground">
                        {change.new_text}
                      </p>
                    </div>
                  ) : null}
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Expected affected behaviors
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {change.expected_affected_behaviors.map((b) => (
                      <li key={b} className="text-sm text-secondary-foreground">
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {filterTabs.map((t) => (
          <button
            key={t.key}
            onClick={() => void navigate({ to: ".", search: { filter: t.key } })}
            className={`rounded-md border px-3 py-1.5 text-xs transition-colors ${
              filter === t.key
                ? "border-info-bright/40 bg-info/15 text-info-bright"
                : "border-border bg-surface text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1150px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Test case</th>
                <th className="px-3 py-2.5 font-medium">Type</th>
                <th className="px-3 py-2.5 font-medium">Old: expected → observed</th>
                <th className="px-3 py-2.5 font-medium">New: expected → observed</th>
                <th className="px-3 py-2.5 font-medium">Classification</th>
                <th className="px-5 py-2.5 font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredRows.map((row) => {
                const isRegression =
                  row.regressionResult.classification === "UNEXPECTED_REGRESSION";
                return (
                  <tr
                    key={row.testCase.id}
                    onClick={() => setSelected(row)}
                    className={`cursor-pointer transition-colors hover:bg-surface ${
                      isRegression ? "bg-danger/5" : ""
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-foreground">{row.testCase.title}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {row.testCase.source_rule}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <TestCaseTypeBadge type={row.testCase.test_type} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        <DecisionBadge decision={row.testCase.expected_old_decision} />
                        <span className="text-muted-foreground">→</span>
                        <DecisionBadge decision={row.execution.old_policy_result.decision} />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        <DecisionBadge decision={row.testCase.expected_new_decision} />
                        <span className="text-muted-foreground">→</span>
                        <DecisionBadge decision={row.execution.new_policy_result.decision} />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <ClassificationBadge classification={row.regressionResult.classification} />
                    </td>
                    <td className="px-5 py-3">
                      <PassFailBadge passed={row.regressionResult.passed} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filteredRows.length === 0 ? <EmptyBlock>No test results in this view.</EmptyBlock> : null}
      </div>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto border-border bg-background">
          <DialogHeader>
            <DialogTitle className="text-sm uppercase tracking-wide text-muted-foreground">
              Behavior inspector
            </DialogTitle>
          </DialogHeader>
          {selected ? (
            <TestCaseInspector
              testCase={selected.testCase}
              oldResult={selected.execution.old_policy_result}
              newResult={selected.execution.new_policy_result}
              regressionResult={selected.regressionResult}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
