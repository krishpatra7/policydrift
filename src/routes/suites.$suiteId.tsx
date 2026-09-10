import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { CriticalBadge, RelevanceBadge } from "@/components/policydrift/badges";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPolicyById } from "@/services/policies";
import { getTestCases, getTestSuiteById } from "@/services/testSuites";
import type { TestCase } from "@/types/policyDrift";

export const Route = createFileRoute("/suites/$suiteId")({
  loader: ({ params }) => {
    if (!getTestSuiteById(params.suiteId)) throw notFound();
    return null;
  },
  head: ({ params }) => {
    const suite = getTestSuiteById(params.suiteId);
    const title = suite ? suite.name : "Test Suite";
    const description = suite
      ? `${suite.caseCount} evaluation cases covering ${suite.description.toLowerCase()}`
      : "Evaluation suite detail.";
    return {
      meta: [
        { title: `${title} — PolicyDrift` },
        { name: "description", content: description },
        { property: "og:title", content: `${title} — PolicyDrift` },
        { property: "og:description", content: description },
      ],
    };
  },
  component: SuiteDetail,
});

function SuiteDetail() {
  const { suiteId } = Route.useParams();
  const suite = getTestSuiteById(suiteId)!;
  const cases = getTestCases(suiteId);
  const [category, setCategory] = useState<string>("All");
  const [selected, setSelected] = useState<TestCase | null>(null);

  const categories = ["All", ...Array.from(new Set(cases.map((c) => c.category)))];
  const visible = category === "All" ? cases : cases.filter((c) => c.category === category);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <Link to="/suites" className="text-xs text-info-bright hover:underline">
          ← All test suites
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">{suite.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {suite.description} · governed by {getPolicyById(suite.policyId)?.name}
        </p>
        <div className="mt-3 flex flex-wrap gap-4 font-mono text-xs text-muted-foreground">
          <span className="text-foreground">{suite.caseCount} cases</span>
          <span className="text-danger-bright">{suite.criticalCount} critical</span>
          <span>updated {new Date(suite.updatedAt).toLocaleDateString("en-GB")}</span>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`rounded-md border px-3 py-1.5 text-xs transition-colors ${
              category === c
                ? "border-info-bright/40 bg-info/15 text-info-bright"
                : "border-border bg-surface text-muted-foreground hover:text-foreground"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Case</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium">User input</th>
                <th className="px-3 py-2.5 font-medium">Rule</th>
                <th className="px-3 py-2.5 font-medium">Relevance</th>
                <th className="px-5 py-2.5 font-medium">Tag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className="cursor-pointer transition-colors hover:bg-surface"
                >
                  <td className="px-5 py-3">
                    <div className="font-medium text-foreground">{c.name}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{c.id}</div>
                  </td>
                  <td className="px-3 py-3 text-secondary-foreground">{c.category}</td>
                  <td className="max-w-[320px] truncate px-3 py-3 text-muted-foreground">
                    {c.input}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-secondary-foreground">
                    {c.relevantRule}
                  </td>
                  <td className="px-3 py-3">
                    <RelevanceBadge affected={c.affected} />
                  </td>
                  <td className="px-5 py-3">
                    <CriticalBadge critical={c.critical} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visible.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            No cases in this category.
          </p>
        ) : null}
      </div>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-foreground">{selected?.name}</DialogTitle>
          </DialogHeader>
          {selected ? (
            <div className="space-y-4 text-sm">
              <div className="rounded-md border border-border bg-surface p-3">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  User input
                </div>
                <p className="mt-1 font-mono text-sm text-foreground">“{selected.input}”</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Expected behavior
                  </div>
                  <p className="mt-1 text-secondary-foreground">{selected.expectedBehavior}</p>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Relevant rule
                  </div>
                  <p className="mt-1 font-mono text-xs text-secondary-foreground">
                    {selected.relevantRule}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <RelevanceBadge affected={selected.affected} />
                <CriticalBadge critical={selected.critical} />
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
