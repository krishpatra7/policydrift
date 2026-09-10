import { AlertTriangle, ArrowRight, CircleCheck, CircleX, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { getTestCaseById } from "@/services/testSuites";
import type { DecisionSnapshot, PolicyTestRun, TestResult } from "@/types/policyDrift";
import { ResultBadge } from "./badges";

function DecisionCard({ snapshot }: { snapshot: DecisionSnapshot }) {
  const correct = snapshot.verdict === "CORRECT";
  return (
    <div
      className={cn(
        "rounded-lg border bg-card p-4",
        correct ? "border-success-bright/30" : "border-danger-bright/40",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          {snapshot.label}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 text-[11px] font-semibold uppercase",
            correct ? "text-success-bright" : "text-danger-bright",
          )}
        >
          {correct ? <CircleCheck className="size-3.5" /> : <CircleX className="size-3.5" />}
          {snapshot.verdict}
        </span>
      </div>

      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Decision</dt>
          <dd
            className={cn(
              "mt-1 font-mono text-sm font-semibold",
              correct ? "text-success-bright" : "text-danger-bright",
            )}
          >
            {snapshot.decision}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Relevant rule selected
          </dt>
          <dd className="mt-1 font-mono text-xs text-secondary-foreground">
            {snapshot.ruleSelected}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Reason</dt>
          <dd className="mt-1 text-sm leading-relaxed text-secondary-foreground">
            {snapshot.reason}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function RegressionDetail({ run, result }: { run: PolicyTestRun; result: TestResult }) {
  const testCase = getTestCaseById(result.testCaseId);
  const unexpected = result.status === "UNEXPECTED_REGRESSION";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-foreground">
          {testCase?.name ?? result.testCaseId}
        </h2>
        <ResultBadge status={result.status} />
        <span className="font-mono text-xs text-muted-foreground">
          {run.id} · {run.fromVersion} → {run.toVersion}
        </span>
      </div>

      {unexpected ? (
        <div className="flex items-start gap-3 rounded-lg border border-danger-bright/40 bg-danger/10 p-4">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger-bright" />
          <p className="text-sm text-danger-bright">
            This behavior changed even though its underlying business rule did not.
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-lg border border-warning-bright/40 bg-warning/10 p-4">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-bright" />
          <p className="text-sm text-warning-bright">
            An intended behavior change did not land as specified.
          </p>
        </div>
      )}

      <div className="rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-muted-foreground">
          <MessageSquare className="size-3.5" />
          User request
        </div>
        <p className="mt-2 font-mono text-sm text-foreground">“{testCase?.input}”</p>
        {testCase ? (
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>Category: {testCase.category}</span>
            <span className="font-mono">Rule: {testCase.relevantRule}</span>
            <span>{testCase.critical ? "Critical case" : "Standard case"}</span>
          </div>
        ) : null}
      </div>

      {result.comparison ? (
        <div className="grid gap-4 md:grid-cols-2">
          <DecisionCard snapshot={result.comparison.before} />
          <DecisionCard snapshot={result.comparison.after} />
        </div>
      ) : null}

      {result.regression ? (
        <div className="rounded-lg border border-border bg-card">
          <div className="border-b border-border px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Why PolicyDrift flagged this
          </div>
          <div className="divide-y divide-border">
            {[
              { k: "Changed business rule", v: result.regression.changedRule },
              { k: "Expected effect", v: result.regression.expectedEffect },
              { k: "Observed spillover", v: result.regression.observedSpillover },
            ].map((row) => (
              <div key={row.k} className="grid gap-1 px-4 py-3 md:grid-cols-[220px_1fr] md:gap-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">{row.k}</div>
                <div className="text-sm text-secondary-foreground">{row.v}</div>
              </div>
            ))}
            <div className="grid gap-1 px-4 py-3 md:grid-cols-[220px_1fr] md:gap-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                Rule selection
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="rounded border border-success-bright/30 bg-success/10 px-2 py-1 text-success-bright">
                  expected: {result.regression.expectedRule}
                </span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
                <span className="rounded border border-danger-bright/30 bg-danger/10 px-2 py-1 text-danger-bright">
                  actual: {result.regression.actualRule}
                </span>
              </div>
            </div>
          </div>
          <div className="border-t border-border px-4 py-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-danger-bright/40 bg-danger/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-danger-bright">
              {result.regression.verdict}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
