import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, CheckCircle2, GitCompare, ShieldAlert, Sparkles } from "lucide-react";
import { RunOutcomeBadge } from "@/components/policydrift/badges";
import { MetricCard } from "@/components/policydrift/MetricCard";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/policydrift/QueryState";
import { apiErrorMessage } from "@/lib/api-client";
import { computeRunOutcome } from "@/lib/runOutcome";
import { sortRunsByNewest, useRunsQuery } from "@/services/runs";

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
  const { data, isLoading, isError, error, refetch } = useRunsQuery();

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

      {isLoading ? (
        <LoadingBlock label="Loading runs…" />
      ) : isError ? (
        <ErrorBlock message={apiErrorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <OverviewContent runs={sortRunsByNewest(data ?? [])} />
      )}
    </div>
  );
}

function OverviewContent({ runs }: { runs: ReturnType<typeof sortRunsByNewest> }) {
  if (runs.length === 0) {
    return (
      <EmptyBlock>
        No runs yet.{" "}
        <Link to="/new-test" className="text-info-bright hover:underline">
          Start a new policy test
        </Link>{" "}
        to evaluate your first policy change.
      </EmptyBlock>
    );
  }

  const featured = runs[0]!;
  const totalPolicyChanges = runs.reduce((sum, r) => sum + r.policy_change_count, 0);
  const totalTests = runs.reduce((sum, r) => sum + r.total_tests, 0);
  const totalRegressions = runs.reduce((sum, r) => sum + r.unexpected_regressions, 0);
  const totalPassed = runs.reduce((sum, r) => sum + r.passed_tests, 0);
  const passRate = totalTests > 0 ? Math.round((totalPassed / totalTests) * 1000) / 10 : 0;
  const featuredOutcome = computeRunOutcome(featured);

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total Runs"
          value={runs.length}
          hint={`${totalPolicyChanges} policy changes tested`}
          icon={GitCompare}
          tone="info"
        />
        <MetricCard
          label="Tests Executed"
          value={totalTests}
          hint="Across all persisted runs"
          icon={Sparkles}
          tone="default"
        />
        <MetricCard
          label="Unexpected Regressions"
          value={totalRegressions}
          hint="Behaviors changed without a rule change"
          icon={ShieldAlert}
          tone={totalRegressions > 0 ? "danger" : "success"}
        />
        <MetricCard
          label="Overall Pass Rate"
          value={`${passRate}%`}
          hint="Passed tests across all runs"
          icon={CheckCircle2}
          tone="success"
        />
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-4">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Most recent run
            </div>
            <h2 className="mt-1 font-mono text-lg font-semibold text-foreground">
              {featured.name ?? "Untitled run"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatDate(featured.created_at)} · {featured.policy_change_count} policy changes
              detected
            </p>
          </div>
          <RunOutcomeBadge label={featuredOutcome.label} tone={featuredOutcome.tone} />
        </div>

        <div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Cases evaluated", value: featured.total_tests, tone: "text-foreground" },
            {
              label: "Passed",
              value: `${featured.passed_tests}/${featured.total_tests}`,
              tone: "text-success-bright",
            },
            {
              label: "Unexpected regressions",
              value: featured.unexpected_regressions,
              tone: "text-danger-bright",
            },
            {
              label: "Regression rate",
              value: `${Math.round(featured.regression_rate * 1000) / 10}%`,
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
          <div className="flex gap-2">
            <Link
              to="/runs/$runId"
              params={{ runId: featured.id }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-border-strong"
            >
              Open run detail
            </Link>
            {featured.unexpected_regressions > 0 ? (
              <Link
                to="/runs/$runId"
                params={{ runId: featured.id }}
                search={{ filter: "regressions" }}
                className="inline-flex items-center gap-1.5 rounded-md bg-danger/20 px-3 py-1.5 text-xs font-medium text-danger-bright transition-colors hover:bg-danger/30"
              >
                Inspect {featured.unexpected_regressions} regressions
                <ArrowUpRight className="size-3.5" />
              </Link>
            ) : null}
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
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Run</th>
                <th className="px-3 py-2.5 text-right font-medium">Changes</th>
                <th className="px-3 py-2.5 text-right font-medium">Cases</th>
                <th className="px-3 py-2.5 text-right font-medium">Regressions</th>
                <th className="px-3 py-2.5 text-right font-medium">Regression rate</th>
                <th className="px-3 py-2.5 font-medium">Outcome</th>
                <th className="px-3 py-2.5 font-medium">Created</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {runs.slice(0, 5).map((run) => {
                const outcome = computeRunOutcome(run);
                return (
                  <tr key={run.id} className="transition-colors hover:bg-surface">
                    <td className="px-5 py-3 font-medium text-foreground">
                      {run.name ?? "Untitled run"}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {run.policy_change_count}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {run.total_tests}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono tabular-nums ${
                        run.unexpected_regressions > 0
                          ? "text-danger-bright"
                          : "text-muted-foreground"
                      }`}
                    >
                      {run.unexpected_regressions}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-info-bright">
                      {Math.round(run.regression_rate * 1000) / 10}%
                    </td>
                    <td className="px-3 py-3">
                      <RunOutcomeBadge label={outcome.label} tone={outcome.tone} />
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground">
                      {formatDate(run.created_at)}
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
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
