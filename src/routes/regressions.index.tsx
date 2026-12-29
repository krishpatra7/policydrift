import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ClassificationBadge } from "@/components/policydrift/badges";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/policydrift/QueryState";
import { TestCaseInspector } from "@/components/policydrift/RegressionDetail";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiErrorMessage } from "@/lib/api-client";
import { sortRunsByNewest, useRunQuery, useRunsQuery } from "@/services/runs";
import type {
  RegressionClassification,
  RegressionResult,
  TestCase,
  TestExecutionResult,
} from "@/types/api";

export const Route = createFileRoute("/regressions/")({
  head: () => ({
    meta: [
      { title: "Regressions — PolicyDrift" },
      {
        name: "description",
        content:
          "Behaviors that changed without a rule change, plus intended changes that never landed, for a selected run.",
      },
      { property: "og:title", content: "Regressions — PolicyDrift" },
      {
        property: "og:description",
        content: "Behavioral drift and missed intended changes for a selected run.",
      },
    ],
  }),
  component: RegressionsPage,
});

type FlagFilter = "flagged" | RegressionClassification;

const flagFilters: Array<{ key: FlagFilter; label: string }> = [
  { key: "flagged", label: "All flagged" },
  { key: "UNEXPECTED_REGRESSION", label: "Unexpected regressions" },
  { key: "PRE_EXISTING_FAILURE", label: "Pre-existing failures" },
  { key: "UNRESOLVED", label: "Unresolved" },
];

interface JoinedRow {
  testCase: TestCase;
  execution: TestExecutionResult;
  regressionResult: RegressionResult;
}

function RegressionsPage() {
  const runsQuery = useRunsQuery();
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FlagFilter>("flagged");
  const [selected, setSelected] = useState<JoinedRow | null>(null);

  const sortedRuns = sortRunsByNewest(runsQuery.data ?? []);
  const effectiveRunId = selectedRunId ?? sortedRuns[0]?.id ?? "";
  const runQuery = useRunQuery(effectiveRunId);

  const rows: JoinedRow[] = useMemo(() => {
    const run = runQuery.data;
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
      .filter((r): r is JoinedRow => r !== null)
      .filter((r) =>
        filter === "flagged"
          ? r.regressionResult.classification !== "STABLE" &&
            r.regressionResult.classification !== "EXPECTED_CHANGE"
          : r.regressionResult.classification === filter,
      );
  }, [runQuery.data, filter]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Regressions</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Behaviors that changed without a rule change, plus intended changes that never landed.
          </p>
        </div>
        {sortedRuns.length > 0 ? (
          <Select value={effectiveRunId} onValueChange={setSelectedRunId}>
            <SelectTrigger className="w-72">
              <SelectValue placeholder="Select a run" />
            </SelectTrigger>
            <SelectContent>
              {sortedRuns.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name ?? "Untitled run"} · {new Date(r.created_at).toLocaleDateString("en-GB")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </header>

      {runsQuery.isLoading ? (
        <LoadingBlock label="Loading runs…" />
      ) : runsQuery.isError ? (
        <ErrorBlock
          message={apiErrorMessage(runsQuery.error)}
          onRetry={() => void runsQuery.refetch()}
        />
      ) : sortedRuns.length === 0 ? (
        <EmptyBlock>
          No runs yet.{" "}
          <Link to="/new-test" className="text-info-bright hover:underline">
            Start a new policy test
          </Link>{" "}
          to see regressions here.
        </EmptyBlock>
      ) : runQuery.isLoading ? (
        <LoadingBlock label="Loading run…" />
      ) : runQuery.isError ? (
        <ErrorBlock
          message={apiErrorMessage(runQuery.error)}
          onRetry={() => void runQuery.refetch()}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {flagFilters.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-md border px-3 py-1.5 text-xs transition-colors ${
                  filter === f.key
                    ? "border-info-bright/40 bg-info/15 text-info-bright"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {rows.length === 0 ? (
            <EmptyBlock>
              No flagged behaviors in this run. Every evaluated behavior matched its expected
              outcome.
            </EmptyBlock>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => (
                <button
                  key={row.testCase.id}
                  onClick={() => setSelected(row)}
                  className="block w-full rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-border-strong"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-semibold text-foreground">
                      {row.testCase.title}
                    </span>
                    <ClassificationBadge classification={row.regressionResult.classification} />
                    <span className="ml-auto font-mono text-xs text-muted-foreground">
                      {row.testCase.source_rule}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-secondary-foreground">
                    {row.regressionResult.reason}
                  </p>
                </button>
              ))}
            </div>
          )}

          <Link
            to="/runs/$runId"
            params={{ runId: effectiveRunId }}
            className="inline-block text-xs text-info-bright hover:underline"
          >
            Open the full run →
          </Link>
        </>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto border-border bg-background">
          <DialogHeader>
            <DialogTitle className="text-sm uppercase tracking-wide text-muted-foreground">
              Regression detail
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
