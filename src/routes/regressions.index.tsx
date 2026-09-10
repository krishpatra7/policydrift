import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ResultBadge } from "@/components/policydrift/badges";
import { RegressionDetail } from "@/components/policydrift/RegressionDetail";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getAgentById } from "@/services/agents";
import { getPolicyById } from "@/services/policies";
import { getRegressions } from "@/services/runs";
import { getTestCaseById } from "@/services/testSuites";

export const Route = createFileRoute("/regressions/")({
  head: () => ({
    meta: [
      { title: "Regressions — PolicyDrift" },
      {
        name: "description",
        content:
          "Every behavioral drift and missed intended change detected across policy impact test runs.",
      },
      { property: "og:title", content: "Regressions — PolicyDrift" },
      {
        property: "og:description",
        content: "Behavioral drift and missed intended changes across all runs.",
      },
    ],
  }),
  component: RegressionsPage,
});

function RegressionsPage() {
  const items = getRegressions();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const selected = selectedIdx === null ? null : items[selectedIdx];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Regressions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Behaviors that changed without a rule change, plus intended changes that never landed.
        </p>
      </header>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-5 py-16 text-center text-sm text-muted-foreground">
          No regressions detected. Every evaluated behavior matched its expected outcome.
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const tc = getTestCaseById(item.result.testCaseId);
            return (
              <button
                key={`${item.run.id}-${item.result.testCaseId}`}
                onClick={() => setSelectedIdx(idx)}
                className="block w-full rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-border-strong"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm font-semibold text-foreground">{tc?.name}</span>
                  <ResultBadge status={item.result.status} />
                  <span className="ml-auto font-mono text-xs text-muted-foreground">
                    {getPolicyById(item.run.policyId)?.name} {item.run.fromVersion} →{" "}
                    {item.run.toVersion}
                  </span>
                </div>
                <p className="mt-2 text-sm text-secondary-foreground">
                  {item.result.regression?.observedSpillover ?? item.result.actualNewBehavior}
                </p>
                <div className="mt-3 flex flex-wrap gap-4 font-mono text-xs text-muted-foreground">
                  <span>{getAgentById(item.run.agentId)?.name}</span>
                  <span>{item.run.id}</span>
                  <span className="text-danger-bright">
                    {item.result.regression?.verdict ?? "REVIEW"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelectedIdx(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto border-border bg-background">
          <DialogHeader>
            <DialogTitle className="text-sm uppercase tracking-wide text-muted-foreground">
              Regression detail
            </DialogTitle>
          </DialogHeader>
          {selected ? (
            <>
              <RegressionDetail run={selected.run} result={selected.result} />
              <Link
                to="/runs/$runId"
                params={{ runId: selected.run.id }}
                className="text-xs text-info-bright hover:underline"
              >
                Open the full run →
              </Link>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
