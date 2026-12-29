import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { DecisionBadge, TestCaseTypeBadge } from "@/components/policydrift/badges";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/policydrift/QueryState";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, apiErrorMessage } from "@/lib/api-client";
import { useRunQuery } from "@/services/runs";
import type { TestCase, TestCaseType } from "@/types/api";

export const Route = createFileRoute("/suites/$runId")({
  head: () => ({
    meta: [{ title: "Test Suite — PolicyDrift" }],
  }),
  component: SuiteDetail,
});

const typeFilters: Array<{ key: TestCaseType | "ALL"; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "AFFECTED", label: "Affected" },
  { key: "INVARIANT", label: "Invariant" },
];

function SuiteDetail() {
  const { runId } = Route.useParams();
  const { data: run, isLoading, isError, error, refetch } = useRunQuery(runId);
  const [type, setType] = useState<TestCaseType | "ALL">("ALL");
  const [selected, setSelected] = useState<TestCase | null>(null);

  if (isLoading) return <LoadingBlock label="Loading test suite…" />;

  if (isError || !run) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <Link to="/suites" className="text-xs text-info-bright hover:underline">
          ← All test suites
        </Link>
        <ErrorBlock
          message={notFound ? `Run ${runId} was not found.` : apiErrorMessage(error)}
          onRetry={notFound ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const visible =
    type === "ALL" ? run.test_cases : run.test_cases.filter((c) => c.test_type === type);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <Link to="/suites" className="text-xs text-info-bright hover:underline">
          ← All test suites
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          {run.name ?? "Untitled run"}
        </h1>
        <div className="mt-3 flex flex-wrap gap-4 font-mono text-xs text-muted-foreground">
          <span className="text-foreground">{run.test_cases.length} cases</span>
          <span>created {new Date(run.created_at).toLocaleDateString("en-GB")}</span>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {typeFilters.map((f) => (
          <button
            key={f.key}
            onClick={() => setType(f.key)}
            className={`rounded-md border px-3 py-1.5 text-xs transition-colors ${
              type === f.key
                ? "border-info-bright/40 bg-info/15 text-info-bright"
                : "border-border bg-surface text-muted-foreground hover:text-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Case</th>
                <th className="px-3 py-2.5 font-medium">Scenario</th>
                <th className="px-3 py-2.5 font-medium">Rule</th>
                <th className="px-3 py-2.5 font-medium">Type</th>
                <th className="px-5 py-2.5 font-medium">Old → New</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className="cursor-pointer transition-colors hover:bg-surface"
                >
                  <td className="px-5 py-3">
                    <div className="font-medium text-foreground">{c.title}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{c.id}</div>
                  </td>
                  <td className="max-w-[320px] truncate px-3 py-3 text-muted-foreground">
                    {c.scenario}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-secondary-foreground">
                    {c.source_rule}
                  </td>
                  <td className="px-3 py-3">
                    <TestCaseTypeBadge type={c.test_type} />
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1.5">
                      <DecisionBadge decision={c.expected_old_decision} />
                      <span className="text-muted-foreground">→</span>
                      <DecisionBadge decision={c.expected_new_decision} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visible.length === 0 ? <EmptyBlock>No cases in this category.</EmptyBlock> : null}
      </div>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-foreground">{selected?.title}</DialogTitle>
          </DialogHeader>
          {selected ? (
            <div className="space-y-4 text-sm">
              <div className="rounded-md border border-border bg-surface p-3">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Scenario
                </div>
                <p className="mt-1 font-mono text-sm text-foreground">
                  &ldquo;{selected.scenario}&rdquo;
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Expected old behavior
                  </div>
                  <p className="mt-1 text-secondary-foreground">{selected.expected_old_behavior}</p>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Expected new behavior
                  </div>
                  <p className="mt-1 text-secondary-foreground">{selected.expected_new_behavior}</p>
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Rationale
                </div>
                <p className="mt-1 text-secondary-foreground">{selected.rationale}</p>
              </div>
              <div className="flex gap-2">
                <TestCaseTypeBadge type={selected.test_type} />
                <span className="font-mono text-xs text-muted-foreground">
                  Rule: {selected.source_rule}
                </span>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
