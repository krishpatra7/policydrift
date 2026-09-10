import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { RelevanceBadge, ResultBadge, RunStatusBadge } from "@/components/policydrift/badges";
import { RegressionDetail } from "@/components/policydrift/RegressionDetail";
import { StatBlock } from "@/components/policydrift/MetricCard";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getAgentById } from "@/services/agents";
import { getPolicyById } from "@/services/policies";
import { getRunById } from "@/services/runs";
import { getTestCaseById, getTestSuiteById } from "@/services/testSuites";
import type { TestResult } from "@/types/policyDrift";

type Filter = "all" | "expected" | "stable" | "regressions";

export const Route = createFileRoute("/runs/$runId")({
  validateSearch: (search: Record<string, unknown>): { filter?: Filter } => ({
    filter: (search["filter"] as Filter | undefined) ?? "all",
  }),
  loader: ({ params }) => {
    if (!getRunById(params.runId)) throw notFound();
    return null;
  },
  head: ({ params }) => {
    const run = getRunById(params.runId);
    const policy = run ? getPolicyById(run.policyId) : undefined;
    const title = run
      ? `${policy?.name} ${run.fromVersion} → ${run.toVersion} — Run Detail`
      : "Run Detail";
    const description = run
      ? `${run.stats.totalCases} cases evaluated, ${run.stats.unexpectedRegressions} unexpected regressions, ${run.stats.preservationRate}% behavior preserved.`
      : "Policy impact test run detail.";
    return {
      meta: [
        { title: `${title} | PolicyDrift` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: RunDetail,
});

const filterTabs: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "All" },
  { key: "expected", label: "Expected changes" },
  { key: "stable", label: "Stable" },
  { key: "regressions", label: "Unexpected regressions" },
];

function RunDetail() {
  const { runId } = Route.useParams();
  const { filter = "all" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const run = getRunById(runId)!;
  const policy = getPolicyById(run.policyId);
  const agent = getAgentById(run.agentId);
  const suite = getTestSuiteById(run.suiteId);
  const [selected, setSelected] = useState<TestResult | null>(null);

  const results = run.results.filter((r) => {
    if (filter === "expected")
      return r.status === "EXPECTED_CHANGE_PASS" || r.status === "EXPECTED_CHANGE_FAIL";
    if (filter === "stable") return r.status === "STABLE";
    if (filter === "regressions") return r.status === "UNEXPECTED_REGRESSION";
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/runs" className="text-xs text-info-bright hover:underline">
            ← Run history
          </Link>
          <h1 className="mt-2 font-mono text-2xl font-semibold tracking-tight text-foreground">
            {policy?.name} {run.fromVersion} → {run.toVersion}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {agent?.name} · <span className="font-mono">{agent?.model}</span> · {suite?.name} ·{" "}
            <span className="font-mono">{run.id}</span>
          </p>
        </div>
        <RunStatusBadge status={run.status} />
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        <StatBlock
          label="Expected changes"
          items={[
            {
              label: "Passed",
              value: run.stats.expectedChangePass,
              tone: "text-success-bright",
            },
            { label: "Failed", value: run.stats.expectedChangeFail, tone: "text-warning-bright" },
          ]}
        />
        <StatBlock
          label="Unaffected behavior"
          items={[
            { label: "Stable", value: run.stats.stable, tone: "text-foreground" },
            {
              label: "Unexpected changes",
              value: run.stats.unexpectedRegressions,
              tone: "text-danger-bright",
            },
          ]}
        />
        <StatBlock
          label="Overall"
          items={[
            {
              label: "Regressions",
              value: run.stats.unexpectedRegressions + run.stats.expectedChangeFail,
              tone: "text-danger-bright",
            },
            {
              label: "Preservation",
              value: `${run.stats.preservationRate}%`,
              tone: "text-info-bright",
            },
          ]}
        />
      </div>

      <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-secondary-foreground">
        {run.summary}
      </p>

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
          <table className="w-full min-w-[1100px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Test case</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium">Relevance</th>
                <th className="px-3 py-2.5 font-medium">Old behavior</th>
                <th className="px-3 py-2.5 font-medium">Expected new</th>
                <th className="px-3 py-2.5 font-medium">Actual new</th>
                <th className="px-5 py-2.5 font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {results.map((r) => {
                const tc = getTestCaseById(r.testCaseId);
                const isRegression =
                  r.status === "UNEXPECTED_REGRESSION" || r.status === "EXPECTED_CHANGE_FAIL";
                return (
                  <tr
                    key={r.id}
                    onClick={() => setSelected(r)}
                    className={`cursor-pointer transition-colors hover:bg-surface ${
                      isRegression ? "bg-danger/5" : ""
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-foreground">{tc?.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {r.testCaseId}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-secondary-foreground">{tc?.category}</td>
                    <td className="px-3 py-3">
                      <RelevanceBadge affected={r.policyRelevance === "AFFECTED"} />
                    </td>
                    <td className="max-w-[220px] px-3 py-3 text-xs text-muted-foreground">
                      {r.oldBehavior}
                    </td>
                    <td className="max-w-[220px] px-3 py-3 text-xs text-secondary-foreground">
                      {r.expectedNewBehavior}
                    </td>
                    <td
                      className={`max-w-[220px] px-3 py-3 text-xs ${
                        isRegression ? "text-danger-bright" : "text-secondary-foreground"
                      }`}
                    >
                      {r.actualNewBehavior}
                    </td>
                    <td className="px-5 py-3">
                      <ResultBadge status={r.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {results.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-muted-foreground">
            No test results in this view.
          </p>
        ) : null}
      </div>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto border-border bg-background">
          <DialogHeader>
            <DialogTitle className="text-sm uppercase tracking-wide text-muted-foreground">
              Behavior inspector
            </DialogTitle>
          </DialogHeader>
          {selected ? <RegressionDetail run={run} result={selected} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
