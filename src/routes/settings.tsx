import { createFileRoute } from "@tanstack/react-router";
import { API_BASE_URL } from "@/lib/api-client";
import { workspace } from "@/lib/workspace";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Workspace Settings — PolicyDrift" },
      {
        name: "description",
        content: "Local workspace and backend connection details.",
      },
      { property: "og:title", content: "Workspace Settings — PolicyDrift" },
      {
        property: "og:description",
        content: "Local workspace and backend connection details.",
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
          Local workspace and backend connection details.
        </p>
      </header>

      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        <Row label="Workspace" value={workspace.name} />
        <Row label="Environment" value={workspace.plan} />
        <Row label="Backend API base URL" value={API_BASE_URL} />
      </div>

      <div className="rounded-xl border border-border bg-surface p-5 text-sm text-muted-foreground">
        Configure the backend URL via the <code className="font-mono">VITE_API_BASE_URL</code>{" "}
        environment variable (see <code className="font-mono">.env.example</code>). Runs, policy
        changes and test suites are fetched live from that backend — nothing on this page is mock
        data.
      </div>
    </div>
  );
}
