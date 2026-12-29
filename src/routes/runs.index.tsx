import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { RunOutcomeBadge } from "@/components/policydrift/badges";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/policydrift/QueryState";
import { apiErrorMessage } from "@/lib/api-client";
import { computeRunOutcome, type RunOutcomeTone } from "@/lib/runOutcome";
import { sortRunsByNewest, useRunsQuery } from "@/services/runs";

export const Route = createFileRoute("/runs/")({
  head: () => ({
    meta: [
      { title: "Run History — PolicyDrift" },
      {
        name: "description",
        content:
          "Searchable history of every policy impact test run, with outcome, regressions and pass rate.",
      },
      { property: "og:title", content: "Run History — PolicyDrift" },
      {
        property: "og:description",
        content: "Every policy impact test run with outcome, regressions and pass rate.",
      },
    ],
  }),
  component: RunsPage,
});

const outcomeFilters: Array<{ key: RunOutcomeTone | "ALL"; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "success", label: "All tests passed" },
  { key: "warning", label: "Review required" },
  { key: "danger", label: "Regressions detected" },
];

function RunsPage() {
  const { data, isLoading, isError, error, refetch } = useRunsQuery();
  const [outcome, setOutcome] = useState<RunOutcomeTone | "ALL">("ALL");
  const [query, setQuery] = useState("");

  const runs = useMemo(() => {
    const sorted = sortRunsByNewest(data ?? []);
    return sorted.filter((r) => {
      if (outcome !== "ALL" && computeRunOutcome(r).tone !== outcome) return false;
      const haystack = `${r.id} ${r.name ?? ""}`.toLowerCase();
      return haystack.includes(query.toLowerCase());
    });
  }, [data, outcome, query]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Run History</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every policy impact test executed in this workspace.
        </p>
      </header>

      {isLoading ? (
        <LoadingBlock label="Loading runs…" />
      ) : isError ? (
        <ErrorBlock message={apiErrorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {outcomeFilters.map((f) => (
              <button
                key={f.key}
                onClick={() => setOutcome(f.key)}
                className={`rounded-md border px-3 py-1.5 text-xs transition-colors ${
                  outcome === f.key
                    ? "border-info-bright/40 bg-info/15 text-info-bright"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search runs…"
              className="ml-auto h-8 w-64 rounded-md border border-border bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-info-bright focus:outline-none"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Run</th>
                    <th className="px-3 py-2.5 text-right font-medium">Changes</th>
                    <th className="px-3 py-2.5 text-right font-medium">Cases</th>
                    <th className="px-3 py-2.5 text-right font-medium">Passed</th>
                    <th className="px-3 py-2.5 text-right font-medium">Regressions</th>
                    <th className="px-3 py-2.5 text-right font-medium">Regression rate</th>
                    <th className="px-3 py-2.5 font-medium">Outcome</th>
                    <th className="px-5 py-2.5 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {runs.map((r) => {
                    const runOutcome = computeRunOutcome(r);
                    return (
                      <tr key={r.id} className="transition-colors hover:bg-surface">
                        <td className="px-5 py-3">
                          <Link
                            to="/runs/$runId"
                            params={{ runId: r.id }}
                            className="text-foreground hover:underline"
                          >
                            {r.name ?? "Untitled run"}
                          </Link>
                          <div className="font-mono text-[11px] text-muted-foreground">{r.id}</div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          {r.policy_change_count}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          {r.total_tests}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-success-bright">
                          {r.passed_tests}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono tabular-nums ${
                            r.unexpected_regressions > 0
                              ? "text-danger-bright"
                              : "text-muted-foreground"
                          }`}
                        >
                          {r.unexpected_regressions}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-info-bright">
                          {Math.round(r.regression_rate * 1000) / 10}%
                        </td>
                        <td className="px-3 py-3">
                          <RunOutcomeBadge label={runOutcome.label} tone={runOutcome.tone} />
                        </td>
                        <td className="px-5 py-3 text-xs text-muted-foreground">
                          {new Date(r.created_at).toLocaleString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {runs.length === 0 ? (
              <EmptyBlock>
                {(data ?? []).length === 0
                  ? "No runs yet — start a new policy test to see it here."
                  : "No runs match these filters."}
              </EmptyBlock>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
