import { createFileRoute, Link } from "@tanstack/react-router";
import { ChangeTypeBadge, ImpactBadge } from "@/components/policydrift/badges";
import { getAllPolicyChanges, getPolicies, getPolicyVersions } from "@/services/policies";

export const Route = createFileRoute("/policies/")({
  head: () => ({
    meta: [
      { title: "Policy Changes — PolicyDrift" },
      {
        name: "description",
        content:
          "Browse governed business policies, their versions and the semantic rule changes detected between them.",
      },
      { property: "og:title", content: "Policy Changes — PolicyDrift" },
      {
        property: "og:description",
        content: "Governed policies, versions and detected semantic rule changes.",
      },
    ],
  }),
  component: PoliciesPage,
});

function PoliciesPage() {
  const policies = getPolicies();
  const changes = getAllPolicyChanges();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Policy Changes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every governed business policy, its published versions and the semantic changes
          PolicyDrift extracted.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        {policies.map((policy) => {
          const versions = getPolicyVersions(policy.id);
          const from = versions[0]?.version ?? policy.latestVersion;
          const policyChanges = changes.filter((c) => c.policyId === policy.id);
          return (
            <div key={policy.id} className="rounded-xl border border-border bg-card">
              <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">{policy.name}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {policy.domain} · owner {policy.owner}
                  </p>
                </div>
                <span className="rounded border border-border bg-surface px-2 py-1 font-mono text-[11px] text-secondary-foreground">
                  {from} → {policy.latestVersion}
                </span>
              </div>
              <div className="space-y-3 px-5 py-4">
                <p className="text-sm text-secondary-foreground">{policy.description}</p>
                <div className="space-y-2">
                  {policyChanges.length === 0 ? (
                    <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                      No semantic changes detected between published versions.
                    </p>
                  ) : (
                    policyChanges.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface px-3 py-2"
                      >
                        <ChangeTypeBadge type={c.type} />
                        <span className="font-mono text-xs text-muted-foreground">{c.ruleRef}</span>
                        <span className="text-sm text-foreground">{c.title}</span>
                        <span className="ml-auto">
                          <ImpactBadge impact={c.impact} />
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-border px-5 py-3">
                <span className="text-xs text-muted-foreground">
                  {policy.versionCount} versions · updated{" "}
                  {new Date(policy.updatedAt).toLocaleDateString("en-GB")}
                </span>
                <Link
                  to="/policies/$policyId"
                  params={{ policyId: policy.id }}
                  className="text-xs text-info-bright hover:underline"
                >
                  View change detail
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
