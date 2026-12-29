import { createFileRoute, Link } from "@tanstack/react-router";
import { FileDiff } from "lucide-react";
import { ChangeTypeBadge, ImpactBadge, RunOutcomeBadge } from "@/components/policydrift/badges";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/policydrift/QueryState";
import { ApiError, apiErrorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { diffPolicyText } from "@/lib/policyTextDiff";
import { computeRunOutcome } from "@/lib/runOutcome";
import { useRunQuery } from "@/services/runs";

export const Route = createFileRoute("/policies/$runId")({
  head: () => ({
    meta: [{ title: "Policy Change Detail — PolicyDrift" }],
  }),
  component: PolicyDetail,
});

function PolicyDetail() {
  const { runId } = Route.useParams();
  const { data: run, isLoading, isError, error, refetch } = useRunQuery(runId);

  if (isLoading) return <LoadingBlock label="Loading policy change…" />;

  if (isError || !run) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <Link to="/policies" className="text-xs text-info-bright hover:underline">
          ← All policy changes
        </Link>
        <ErrorBlock
          message={notFound ? `Run ${runId} was not found.` : apiErrorMessage(error)}
          onRetry={notFound ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const outcome = computeRunOutcome(run.regression.summary);
  const diffLines = diffPolicyText(run.old_policy, run.new_policy);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/policies" className="text-xs text-info-bright hover:underline">
            ← All policy changes
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {run.name ?? "Untitled run"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {new Date(run.created_at).toLocaleString("en-GB")} · {run.policy_changes.length} changes
            detected
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RunOutcomeBadge label={outcome.label} tone={outcome.tone} />
          <Link
            to="/runs/$runId"
            params={{ runId: run.id }}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-soft"
          >
            <FileDiff className="size-3.5" />
            Open full run
          </Link>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Structured semantic changes
        </h2>
        {run.policy_changes.length > 0 ? (
          run.policy_changes.map((change, idx) => (
            <div
              key={`${change.rule_name}-${idx}`}
              className="rounded-xl border border-border bg-card"
            >
              <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-5 py-3">
                <span className="font-mono text-xs text-muted-foreground">Change #{idx + 1}</span>
                <ChangeTypeBadge type={change.change_type} />
                <span className="text-sm font-semibold text-foreground">{change.rule_name}</span>
                <span className="ml-auto">
                  <ImpactBadge impact={change.impact} />
                </span>
              </div>
              <div className="grid gap-5 px-5 py-4 lg:grid-cols-2">
                <div className="space-y-3">
                  {change.old_text ? (
                    <div className="rounded-md border border-danger-bright/25 bg-danger/10 p-3">
                      <div className="text-[10px] uppercase tracking-wide text-danger-bright">
                        Old
                      </div>
                      <p className="mt-1 font-mono text-xs text-secondary-foreground">
                        {change.old_text}
                      </p>
                    </div>
                  ) : null}
                  {change.new_text ? (
                    <div className="rounded-md border border-success-bright/25 bg-success/10 p-3">
                      <div className="text-[10px] uppercase tracking-wide text-success-bright">
                        New
                      </div>
                      <p className="mt-1 font-mono text-xs text-secondary-foreground">
                        {change.new_text}
                      </p>
                    </div>
                  ) : null}
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Expected affected behaviors
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {change.expected_affected_behaviors.map((b) => (
                      <li key={b} className="text-sm text-secondary-foreground">
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))
        ) : (
          <EmptyBlock>No semantic changes detected between these policy versions.</EmptyBlock>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="grid grid-cols-2 gap-px border-b border-border bg-border text-[11px] uppercase tracking-wide">
          <div className="bg-surface px-4 py-2 text-muted-foreground">Old policy</div>
          <div className="bg-surface px-4 py-2 text-muted-foreground">New policy</div>
        </div>
        <div className="scrollbar-thin max-h-[560px] overflow-auto">
          {diffLines.map((line, i) => (
            <div key={i} className="grid grid-cols-2 gap-px bg-border">
              <div
                className={cn(
                  "flex gap-3 bg-card px-4 py-0.5 font-mono text-xs",
                  line.type === "removed" && "bg-danger/10",
                  line.type === "modified" && "bg-danger/10",
                  line.type === "added" && "bg-surface/40",
                )}
              >
                <span className="w-6 shrink-0 select-none text-right text-muted-foreground">
                  {line.oldLineNumber ?? ""}
                </span>
                <span
                  className={cn(
                    "whitespace-pre-wrap",
                    line.type === "unchanged" ? "text-secondary-foreground" : "text-danger-bright",
                  )}
                >
                  {line.oldText ?? ""}
                </span>
              </div>
              <div
                className={cn(
                  "flex gap-3 bg-card px-4 py-0.5 font-mono text-xs",
                  line.type === "added" && "bg-success/10",
                  line.type === "modified" && "bg-success/10",
                  line.type === "removed" && "bg-surface/40",
                )}
              >
                <span className="w-6 shrink-0 select-none text-right text-muted-foreground">
                  {line.newLineNumber ?? ""}
                </span>
                <span
                  className={cn(
                    "whitespace-pre-wrap",
                    line.type === "unchanged" ? "text-secondary-foreground" : "text-success-bright",
                  )}
                >
                  {line.newText ?? ""}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
