import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { RunStatusBadge } from "@/components/policydrift/badges";
import { getAgentById } from "@/services/agents";
import { getPolicyById } from "@/services/policies";
import { getRuns } from "@/services/runs";
import type { RunStatus } from "@/types/policyDrift";

export const Route = createFileRoute("/runs/")({
  head: () => ({
    meta: [
      { title: "Run History — PolicyDrift" },
      {
        name: "description",
        content:
          "Searchable history of every policy impact test run, with deploy safety status, regressions and preservation rates.",
      },
      { property: "og:title", content: "Run History — PolicyDrift" },
      {
        property: "og:description",
        content: "Every policy impact test run with status, regressions and preservation rate.",
      },
    ],
  }),
  component: RunsPage,
});

const filters: Array<{ key: RunStatus | "ALL"; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "SAFE_TO_DEPLOY", label: "Safe to deploy" },
  { key: "REVIEW_REQUIRED", label: "Review required" },
  { key: "REGRESSION_DETECTED", label: "Regression detected" },
  { key: "RUNNING", label: "Running" },
];

function RunsPage() {
  const [status, setStatus] = useState<RunStatus | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const runs = getRuns().filter((r) => {
    if (status !== "ALL" && r.status !== status) return false;
    const haystack = `${r.id} ${getPolicyById(r.policyId)?.name} ${getAgentById(r.agentId)?.name}`;
    return haystack.toLowerCase().includes(query.toLowerCase());
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Run History</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every policy impact test executed in this workspace.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setStatus(f.key)}
            className={`rounded-md border px-3 py-1.5 text-xs transition-colors ${
              status === f.key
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
          placeholder="Search runs, policies, agents…"
          className="ml-auto h-8 w-64 rounded-md border border-border bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-info-bright focus:outline-none"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Run</th>
                <th className="px-3 py-2.5 font-medium">Policy</th>
                <th className="px-3 py-2.5 font-medium">Versions</th>
                <th className="px-3 py-2.5 font-medium">Agent</th>
                <th className="px-3 py-2.5 text-right font-medium">Cases</th>
                <th className="px-3 py-2.5 text-right font-medium">Regressions</th>
                <th className="px-3 py-2.5 text-right font-medium">Preservation</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 font-medium">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {runs.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-surface">
                  <td className="px-5 py-3">
                    <Link
                      to="/runs/$runId"
                      params={{ runId: r.id }}
                      className="font-mono text-xs text-info-bright hover:underline"
                    >
                      {r.id}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-foreground">{getPolicyById(r.policyId)?.name}</td>
                  <td className="px-3 py-3 font-mono text-xs text-muted-foreground">
                    {r.fromVersion} → {r.toVersion}
                  </td>
                  <td className="px-3 py-3 text-secondary-foreground">
                    {getAgentById(r.agentId)?.name}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {r.stats.totalCases}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono tabular-nums ${
                      r.stats.unexpectedRegressions > 0
                        ? "text-danger-bright"
                        : "text-muted-foreground"
                    }`}
                  >
                    {r.stats.unexpectedRegressions}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-info-bright">
                    {r.stats.preservationRate}%
                  </td>
                  <td className="px-3 py-3">
                    <RunStatusBadge status={r.status} />
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">
                    {new Date(r.startedAt).toLocaleString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {runs.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-muted-foreground">
            No runs match these filters.
          </p>
        ) : null}
      </div>
    </div>
  );
}
