import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, CheckCircle2, GitCompare, ShieldAlert, Sparkles } from "lucide-react";
import { RunStatusBadge } from "@/components/policydrift/badges";
import { MetricCard } from "@/components/policydrift/MetricCard";
import { getAgentById } from "@/services/agents";
import { getPolicyById } from "@/services/policies";
import { getRuns } from "@/services/runs";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Policy Change Health — PolicyDrift" },
      {
        name: "description",
        content:
          "Verify that your AI agents change behavior only where business policies changed. Track expected changes, preserved behavior and unexpected regressions.",
      },
      { property: "og:title", content: "Policy Change Health — PolicyDrift" },
      {
        property: "og:description",
        content: "Verify that AI behavior changes only where business rules changed.",
      },
    ],
  }),
  component: Overview,
});

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Overview() {
  const runs = getRuns();
  const featured = runs.find((r) => r.id === "run_1042") ?? runs[0]!;
  const featuredPolicy = getPolicyById(featured.policyId);
  const featuredAgent = getAgentById(featured.agentId);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Policy Change Health
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Verify that AI behavior changes only where business rules changed.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Policy Changes Tested"
          value={12}
          hint="Across 4 governed policies"
          icon={GitCompare}
          tone="info"
        />
        <MetricCard
          label="Expected Behavior Changes"
          value={28}
          hint="Intended changes verified"
          icon={Sparkles}
          tone="success"
        />
        <MetricCard
          label="Unexpected Regressions"
          value={3}
          hint="Behaviors changed without a rule change"
          icon={ShieldAlert}
          tone="danger"
        />
        <MetricCard
          label="Unaffected Cases Preserved"
          value="96.4%"
          hint="Invariant behavior stability"
          icon={CheckCircle2}
          tone="success"
        />
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-4">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Featured run
            </div>
            <h2 className="mt-1 font-mono text-lg font-semibold text-foreground">
              {featuredPolicy?.name} {featured.fromVersion} → {featured.toVersion}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {featuredAgent?.name} · <span className="font-mono">{featuredAgent?.model}</span> ·{" "}
              {featured.changeCount} policy changes detected
            </p>
          </div>
          <RunStatusBadge status={featured.status} />
        </div>

        <div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Cases evaluated", value: featured.stats.totalCases, tone: "text-foreground" },
            {
              label: "Expected changes",
              value: `${featured.stats.expectedChangePass}/${featured.stats.affectedCases} correct`,
              tone: "text-success-bright",
            },
            {
              label: "Unexpected regressions",
              value: featured.stats.unexpectedRegressions,
              tone: "text-danger-bright",
            },
            {
              label: "Behavior preserved",
              value: `${featured.stats.preservationRate}%`,
              tone: "text-info-bright",
            },
          ].map((s) => (
            <div key={s.label} className="bg-card px-5 py-4">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {s.label}
              </div>
              <div className={`mt-1.5 font-mono text-xl font-semibold ${s.tone}`}>{s.value}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4">
          <p className="max-w-2xl text-sm text-secondary-foreground">{featured.summary}</p>
          <div className="flex gap-2">
            <Link
              to="/runs/$runId"
              params={{ runId: featured.id }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-border-strong"
            >
              Open run detail
            </Link>
            <Link
              to="/runs/$runId"
              params={{ runId: featured.id }}
              search={{ filter: "regressions" }}
              className="inline-flex items-center gap-1.5 rounded-md bg-danger/20 px-3 py-1.5 text-xs font-medium text-danger-bright transition-colors hover:bg-danger/30"
            >
              Inspect 2 regressions
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">Recent runs</h2>
          <Link to="/runs" className="text-xs text-info-bright hover:underline">
            View all runs
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Policy</th>
                <th className="px-3 py-2.5 font-medium">Versions</th>
                <th className="px-3 py-2.5 font-medium">Agent</th>
                <th className="px-3 py-2.5 text-right font-medium">Changes</th>
                <th className="px-3 py-2.5 text-right font-medium">Cases</th>
                <th className="px-3 py-2.5 text-right font-medium">Regressions</th>
                <th className="px-3 py-2.5 text-right font-medium">Preservation</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Last run</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {runs.slice(0, 5).map((run) => (
                <tr key={run.id} className="transition-colors hover:bg-surface">
                  <td className="px-5 py-3 font-medium text-foreground">
                    {getPolicyById(run.policyId)?.name}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-muted-foreground">
                    {run.fromVersion} → {run.toVersion}
                  </td>
                  <td className="px-3 py-3 text-secondary-foreground">
                    {getAgentById(run.agentId)?.name}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {run.changeCount}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {run.stats.totalCases}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono tabular-nums ${
                      run.stats.unexpectedRegressions > 0
                        ? "text-danger-bright"
                        : "text-muted-foreground"
                    }`}
                  >
                    {run.stats.unexpectedRegressions}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-info-bright">
                    {run.stats.preservationRate}%
                  </td>
                  <td className="px-3 py-3">
                    <RunStatusBadge status={run.status} />
                  </td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">
                    {formatDate(run.startedAt)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      to="/runs/$runId"
                      params={{ runId: run.id }}
                      className="text-xs text-info-bright hover:underline"
                    >
                      Inspect
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
