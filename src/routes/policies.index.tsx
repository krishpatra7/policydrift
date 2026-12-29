import { createFileRoute, Link } from "@tanstack/react-router";
import { FileDiff } from "lucide-react";
import { RunOutcomeBadge } from "@/components/policydrift/badges";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/policydrift/QueryState";
import { apiErrorMessage } from "@/lib/api-client";
import { computeRunOutcome } from "@/lib/runOutcome";
import { sortRunsByNewest, useRunsQuery } from "@/services/runs";

export const Route = createFileRoute("/policies/")({
  head: () => ({
    meta: [
      { title: "Policy Changes — PolicyDrift" },
      {
        name: "description",
        content: "Every policy change set detected across your persisted evaluation runs.",
      },
      { property: "og:title", content: "Policy Changes — PolicyDrift" },
      {
        property: "og:description",
        content: "Semantic policy changes detected across evaluation runs.",
      },
    ],
  }),
  component: PoliciesPage,
});

function PoliciesPage() {
  const { data, isLoading, isError, error, refetch } = useRunsQuery();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Policy Changes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Each evaluation run captures one old → new policy comparison and the semantic changes
          PolicyDrift extracted from it.
        </p>
      </header>

      {isLoading ? (
        <LoadingBlock label="Loading policy changes…" />
      ) : isError ? (
        <ErrorBlock message={apiErrorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <PoliciesList runs={sortRunsByNewest(data ?? [])} />
      )}
    </div>
  );
}

function PoliciesList({ runs }: { runs: ReturnType<typeof sortRunsByNewest> }) {
  if (runs.length === 0) {
    return (
      <EmptyBlock>
        No runs yet.{" "}
        <Link to="/new-test" className="text-info-bright hover:underline">
          Start a new policy test
        </Link>{" "}
        to detect your first policy change.
      </EmptyBlock>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {runs.map((run) => {
        const outcome = computeRunOutcome(run);
        return (
          <Link
            key={run.id}
            to="/policies/$runId"
            params={{ runId: run.id }}
            className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-border-strong"
          >
            <div className="flex items-center gap-2">
              <FileDiff className="size-4 text-info-bright" />
              <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
                {new Date(run.created_at).toLocaleDateString("en-GB")}
              </span>
              <span className="ml-auto">
                <RunOutcomeBadge label={outcome.label} tone={outcome.tone} />
              </span>
            </div>
            <h2 className="mt-3 text-base font-semibold text-foreground group-hover:text-info-bright">
              {run.name ?? "Untitled run"}
            </h2>
            <div className="mt-4 flex items-center gap-4 font-mono text-xs text-muted-foreground">
              <span className="text-foreground">{run.policy_change_count} changes</span>
              <span>{run.total_tests} cases evaluated</span>
              <span className={run.unexpected_regressions > 0 ? "text-danger-bright" : ""}>
                {run.unexpected_regressions} regressions
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
