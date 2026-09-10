import { createFileRoute, Link } from "@tanstack/react-router";
import { FlaskConical } from "lucide-react";
import { getPolicyById } from "@/services/policies";
import { getTestSuites } from "@/services/testSuites";

export const Route = createFileRoute("/suites/")({
  head: () => ({
    meta: [
      { title: "Test Suites — PolicyDrift" },
      {
        name: "description",
        content:
          "Regression suites covering policy-affected behavior and invariant behavior for every governed AI agent.",
      },
      { property: "og:title", content: "Test Suites — PolicyDrift" },
      {
        property: "og:description",
        content: "Regression suites for policy-affected and invariant agent behavior.",
      },
    ],
  }),
  component: SuitesPage,
});

function SuitesPage() {
  const suites = getTestSuites();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Test Suites</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Evaluation suites pairing policy-affected cases with invariant behavior cases.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        {suites.map((suite) => (
          <Link
            key={suite.id}
            to="/suites/$suiteId"
            params={{ suiteId: suite.id }}
            className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-border-strong"
          >
            <div className="flex items-center gap-2">
              <FlaskConical className="size-4 text-info-bright" />
              <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
                {getPolicyById(suite.policyId)?.name}
              </span>
            </div>
            <h2 className="mt-3 text-base font-semibold text-foreground group-hover:text-info-bright">
              {suite.name}
            </h2>
            <p className="mt-2 text-sm text-secondary-foreground">{suite.description}</p>
            <div className="mt-4 flex items-center gap-4 font-mono text-xs text-muted-foreground">
              <span className="text-foreground">{suite.caseCount} cases</span>
              <span className="text-danger-bright">{suite.criticalCount} critical</span>
              <span>{suite.categories.length} categories</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
