import { createFileRoute } from "@tanstack/react-router";
import { workspace } from "@/services/mockData";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Workspace Settings — PolicyDrift" },
      {
        name: "description",
        content: "Configure evaluation defaults, drift thresholds and workspace details.",
      },
      { property: "og:title", content: "Workspace Settings — PolicyDrift" },
      {
        property: "og:description",
        content: "Configure evaluation defaults and drift thresholds.",
      },
    ],
  }),
  component: SettingsPage,
});

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 px-5 py-4 md:grid-cols-[260px_1fr] md:gap-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="font-mono text-sm text-secondary-foreground">{value}</div>
    </div>
  );
}

function SettingsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Demo workspace configuration for policy-change evaluation.
        </p>
      </header>

      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        <Row label="Workspace" value={workspace.name} />
        <Row label="Environment" value="evaluation / staging" />
        <Row label="Drift threshold" value="preservation rate < 95% blocks deploy" />
        <Row label="Regression severity" value="critical cases fail the run immediately" />
        <Row label="Default evaluation model" value="gpt-4.1-mini" />
        <Row label="Retention" value="90 days of run history" />
      </div>

      <div className="rounded-xl border border-border bg-surface p-5 text-sm text-muted-foreground">
        This is a demonstration workspace. Runs, policies and agents are served from local mock
        services.
      </div>
    </div>
  );
}
