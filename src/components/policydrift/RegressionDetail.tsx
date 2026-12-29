import { AlertTriangle, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PolicyExecutionResult, RegressionResult, TestCase } from "@/types/api";
import { ClassificationBadge, DecisionBadge, PassFailBadge, TestCaseTypeBadge } from "./badges";

function DecisionCard({
  label,
  expected,
  result,
  correct,
}: {
  label: string;
  expected: string;
  result: PolicyExecutionResult;
  correct: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-card p-4",
        correct ? "border-success-bright/30" : "border-danger-bright/40",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <DecisionBadge decision={result.decision} />
      </div>

      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Expected decision
          </dt>
          <dd className="mt-1 font-mono text-xs text-secondary-foreground">{expected}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Explanation</dt>
          <dd className="mt-1 text-sm leading-relaxed text-secondary-foreground">
            {result.explanation}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Policy evidence
          </dt>
          <dd className="mt-1 font-mono text-xs text-secondary-foreground">
            {result.policy_evidence}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function TestCaseInspector({
  testCase,
  oldResult,
  newResult,
  regressionResult,
}: {
  testCase: TestCase;
  oldResult: PolicyExecutionResult;
  newResult: PolicyExecutionResult;
  regressionResult: RegressionResult;
}) {
  const unexpected = regressionResult.classification === "UNEXPECTED_REGRESSION";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-foreground">{testCase.title}</h2>
        <TestCaseTypeBadge type={testCase.test_type} />
        <ClassificationBadge classification={regressionResult.classification} />
        <PassFailBadge passed={regressionResult.passed} />
      </div>

      {unexpected ? (
        <div className="flex items-start gap-3 rounded-lg border border-danger-bright/40 bg-danger/10 p-4">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger-bright" />
          <p className="text-sm text-danger-bright">
            This behavior changed even though its underlying business rule did not.
          </p>
        </div>
      ) : null}

      <div className="rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-muted-foreground">
          <MessageSquare className="size-3.5" />
          Scenario
        </div>
        <p className="mt-2 font-mono text-sm text-foreground">&ldquo;{testCase.scenario}&rdquo;</p>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
          <span className="font-mono">Rule: {testCase.source_rule}</span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <DecisionCard
          label="Old policy"
          expected={testCase.expected_old_decision}
          result={oldResult}
          correct={oldResult.decision === testCase.expected_old_decision}
        />
        <DecisionCard
          label="New policy"
          expected={testCase.expected_new_decision}
          result={newResult}
          correct={newResult.decision === testCase.expected_new_decision}
        />
      </div>

      <div className="rounded-lg border border-border bg-card">
        <div className="border-b border-border px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Why PolicyDrift classified this
        </div>
        <div className="divide-y divide-border">
          <div className="grid gap-1 px-4 py-3 md:grid-cols-[220px_1fr] md:gap-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Rationale</div>
            <div className="text-sm text-secondary-foreground">{testCase.rationale}</div>
          </div>
          <div className="grid gap-1 px-4 py-3 md:grid-cols-[220px_1fr] md:gap-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Reason</div>
            <div className="text-sm text-secondary-foreground">{regressionResult.reason}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
