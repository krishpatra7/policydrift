import { createFileRoute, Link } from "@tanstack/react-router";
import { FlaskConical } from "lucide-react";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/policydrift/QueryState";
import { apiErrorMessage } from "@/lib/api-client";
import { sortRunsByNewest, useRunsQuery } from "@/services/runs";

export const Route = createFileRoute("/suites/")({
  head: () => ({
    meta: [
      { title: "Test Suites — PolicyDrift" },
      {
        name: "description",
        content: "The AFFECTED and INVARIANT evaluation cases PolicyDrift generated for each run.",
      },
      { property: "og:title", content: "Test Suites — PolicyDrift" },
      {
        property: "og:description",
        content: "Evaluation cases generated per run, split into affected and invariant behavior.",
      },
    ],
  }),
  component: SuitesPage,
});

function SuitesPage() {
  const { data, isLoading, isError, error, refetch } = useRunsQuery();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Test Suites</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Each run generates its own suite pairing policy-affected cases with invariant behavior
          cases.
        </p>
      </header>

      {isLoading ? (
        <LoadingBlock label="Loading test suites…" />
      ) : isError ? (
        <ErrorBlock message={apiErrorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <SuitesList runs={sortRunsByNewest(data ?? [])} />
      )}
    </div>
  );
}

function SuitesList({ runs }: { runs: ReturnType<typeof sortRunsByNewest> }) {
  if (runs.length === 0) {
    return (
      <EmptyBlock>
        No runs yet.{" "}
        <Link to="/new-test" className="text-info-bright hover:underline">
          Start a new policy test
        </Link>{" "}
        to generate your first evaluation suite.
      </EmptyBlock>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {runs.map((run) => (
        <Link
          key={run.id}
          to="/suites/$runId"
          params={{ runId: run.id }}
          className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-border-strong"
        >
          <div className="flex items-center gap-2">
            <FlaskConical className="size-4 text-info-bright" />
            <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
              {new Date(run.created_at).toLocaleDateString("en-GB")}
            </span>
          </div>
          <h2 className="mt-3 text-base font-semibold text-foreground group-hover:text-info-bright">
            {run.name ?? "Untitled run"}
          </h2>
          <div className="mt-4 flex items-center gap-4 font-mono text-xs text-muted-foreground">
            <span className="text-foreground">{run.total_tests} cases</span>
            <span className={run.unexpected_regressions > 0 ? "text-danger-bright" : ""}>
              {run.unexpected_regressions} regressions
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
