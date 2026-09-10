import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowRight, FileDiff } from "lucide-react";
import { ChangeTypeBadge, ImpactBadge } from "@/components/policydrift/badges";
import { cn } from "@/lib/utils";
import { getPolicyById, getPolicyDiff, getPolicyVersions } from "@/services/policies";
import { getRuns } from "@/services/runs";

export const Route = createFileRoute("/policies/$policyId")({
  loader: ({ params }) => {
    const policy = getPolicyById(params.policyId);
    if (!policy) throw notFound();
    return null;
  },
  head: ({ params }) => {
    const policy = getPolicyById(params.policyId);
    const title = policy ? `${policy.name} — Policy Change Detail` : "Policy Change Detail";
    const description = policy
      ? `Semantic rule changes and side-by-side document diff for ${policy.name}.`
      : "Semantic rule changes and side-by-side policy document diff.";
    return {
      meta: [
        { title: `${title} | PolicyDrift` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: PolicyDetail,
});

function PolicyDetail() {
  const { policyId } = Route.useParams();
  const policy = getPolicyById(policyId)!;
  const versions = getPolicyVersions(policyId);
  const from = versions[versions.length - 2] ?? versions[0]!;
  const to = versions[versions.length - 1]!;
  const diff = getPolicyDiff(policyId, from.version, to.version);
  const relatedRuns = getRuns().filter((r) => r.policyId === policyId);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/policies" className="text-xs text-info-bright hover:underline">
            ← All policy changes
          </Link>
          <h1 className="mt-2 font-mono text-2xl font-semibold tracking-tight text-foreground">
            {policy.name} {from.version} → {to.version}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {policy.domain} · owner {policy.owner} · published{" "}
            {new Date(to.createdAt).toLocaleDateString("en-GB")} by{" "}
            <span className="font-mono">{to.author}</span>
          </p>
        </div>
        <Link
          to="/new-test"
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-soft"
        >
          <FileDiff className="size-3.5" />
          Test this change
        </Link>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Structured semantic changes
        </h2>
        {diff && diff.changes.length > 0 ? (
          diff.changes.map((change, idx) => (
            <div key={change.id} className="rounded-xl border border-border bg-card">
              <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-5 py-3">
                <span className="font-mono text-xs text-muted-foreground">Change #{idx + 1}</span>
                <ChangeTypeBadge type={change.type} />
                <span className="text-sm font-semibold text-foreground">{change.title}</span>
                <span className="font-mono text-xs text-muted-foreground">{change.ruleRef}</span>
                <span className="ml-auto">
                  <ImpactBadge impact={change.impact} />
                </span>
              </div>
              <div className="grid gap-5 px-5 py-4 lg:grid-cols-2">
                <div className="space-y-3">
                  {change.oldValue ? (
                    <div className="rounded-md border border-danger-bright/25 bg-danger/10 p-3">
                      <div className="text-[10px] uppercase tracking-wide text-danger-bright">
                        Old
                      </div>
                      <p className="mt-1 font-mono text-xs text-secondary-foreground">
                        {change.oldValue}
                      </p>
                    </div>
                  ) : null}
                  {change.newValue ? (
                    <div className="rounded-md border border-success-bright/25 bg-success/10 p-3">
                      <div className="text-[10px] uppercase tracking-wide text-success-bright">
                        New
                      </div>
                      <p className="mt-1 font-mono text-xs text-secondary-foreground">
                        {change.newValue}
                      </p>
                    </div>
                  ) : null}
                  <p className="text-xs text-muted-foreground">{change.rationale}</p>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Expected affected behaviors
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {change.expectedAffectedBehaviors.map((b) => (
                      <li
                        key={b}
                        className="flex items-start gap-2 text-sm text-secondary-foreground"
                      >
                        <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-info-bright" />
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))
        ) : (
          <p className="rounded-xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground">
            No semantic changes detected between these versions.
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="grid grid-cols-2 gap-px border-b border-border bg-border text-[11px] uppercase tracking-wide">
          <div className="bg-surface px-4 py-2 text-muted-foreground">
            {policy.name} {from.version}
          </div>
          <div className="bg-surface px-4 py-2 text-muted-foreground">
            {policy.name} {to.version}
          </div>
        </div>
        <div className="scrollbar-thin max-h-[560px] overflow-auto">
          {diff?.lines.map((line, i) => (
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

      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3 text-sm font-semibold text-foreground">
          Runs for this policy
        </div>
        {relatedRuns.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            No evaluation runs yet for this policy.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {relatedRuns.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className="font-mono text-xs text-muted-foreground">{r.id}</span>
                <span className="font-mono text-xs">
                  {r.fromVersion} → {r.toVersion}
                </span>
                <span className="text-secondary-foreground">
                  {r.stats.unexpectedRegressions} regressions ·{" "}
                  {r.stats.preservationRate}% preserved
                </span>
                <Link
                  to="/runs/$runId"
                  params={{ runId: r.id }}
                  className="ml-auto text-xs text-info-bright hover:underline"
                >
                  Open run
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
