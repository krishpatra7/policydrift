import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ChangeTypeBadge, ImpactBadge } from "@/components/policydrift/badges";
import { getAgents } from "@/services/agents";
import { getPolicies, getPolicyChanges, getPolicyVersions } from "@/services/policies";
import { createRun } from "@/services/runs";
import { getTestSuites } from "@/services/testSuites";

export const Route = createFileRoute("/new-test")({
  head: () => ({
    meta: [
      { title: "New Policy Test — PolicyDrift" },
      {
        name: "description",
        content:
          "Configure an agent, policy versions and evaluation suite, then run a policy impact test to detect behavioral drift.",
      },
      { property: "og:title", content: "New Policy Test — PolicyDrift" },
      {
        property: "og:description",
        content: "Run a policy impact test and detect behavioral drift.",
      },
    ],
  }),
  component: NewTestWizard;
});

const progressSteps = [
  "Comparing policy versions",
  "Mapping affected behavior",
  "Running affected cases",
  "Testing invariant behavior",
  "Analyzing behavioral drift",
];

function NewTestWizard() {
  const navigate = useNavigate();
  const agents = getAgents();
  const policies = getPolicies();
  const suites = getTestSuites();

  const [step, setStep] = useState(1);
  const [agentId, setAgentId] = useState<string>("agt_support");
  const [policyId, setPolicyId] = useState<string>("pol_returns");
  const [fromVersion, setFromVersion] = useState<string>("v3");
  const [toVersion, setToVersion] = useState<string>("v4");
  const [suiteId, setSuiteId] = useState<string>("ts_returns");
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(-1);

  const versions = getPolicyVersions(policyId);
  const changes = getPolicyChanges(policyId, fromVersion, toVersion);

  useEffect(() => {
    if (step !== 4) return;
    setAnalyzing(true);
    const t = setTimeout(() => setAnalyzing(false), 1400);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    if (step !== 6) return;
    setProgress(0);
    const id = setInterval(() => {
      setProgress((p) => {
        if (p >= progressSteps.length - 1) {
          clearInterval(id);
          const run = createRun({ agentId, policyId, fromVersion, toVersion, suiteId });
          setTimeout(
            () => void navigate({ to: "/runs/$runId", params: { runId: run.id } }),
            600,
          );
          return p + 1;
        }
        return p + 1;
      });
    }, 750);
    return () => clearInterval(id);
  }, [step, agentId, policyId, fromVersion, toVersion, suiteId, navigate]);

  const stepTitles = [
    "Select agent",
    "Select old policy & version",
    "Select new policy version",
    "Detect changes",
    "Select evaluation suite",
    "Run policy impact test",
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">New Policy Test</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Six steps to verify that your agent changes only where the policy changed.
        </p>
      </header>

      <ol className="flex flex-wrap gap-2">
        {stepTitles.map((t, i) => (
          <li
            key={t}
            className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs ${
              step === i + 1
                ? "border-info-bright/40 bg-info/15 text-info-bright"
                : step > i + 1
                  ? "border-success-bright/30 bg-success/10 text-success-bright"
                  : "border-border bg-surface text-muted-foreground"
            }`}
          >
            <span className="font-mono">{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>

      <div className="rounded-xl border border-border bg-card p-5">
        {step === 1 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {agents.map((a) => (
              <button
                key={a.id}
                onClick={() => setAgentId(a.id)}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  agentId === a.id
                    ? "border-info-bright/50 bg-info/10"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <div className="text-sm font-semibold text-foreground">{a.name}</div>
                <div className="mt-1 font-mono text-[11px] text-muted-foreground">{a.model}</div>
                <p className="mt-2 text-xs text-secondary-foreground">{a.description}</p>
              </button>
            ))}
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {policies.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setPolicyId(p.id);
                    const vs = getPolicyVersions(p.id);
                    setFromVersion(vs[vs.length - 2]?.version ?? vs[0]!.version);
                    setToVersion(vs[vs.length - 1]!.version);
                    const s = getTestSuites().find((x) => x.policyId === p.id);
                    if (s) setSuiteId(s.id);
                  }}
                  className={`rounded-lg border p-4 text-left transition-colors ${
                    policyId === p.id
                      ? "border-info-bright/50 bg-info/10"
                      : "border-border bg-surface hover:border-border-strong"
                  }`}
                >
                  <div className="text-sm font-semibold text-foreground">{p.name}</div>
                  <p className="mt-1 text-xs text-muted-foreground">{p.domain}</p>
                </button>
              ))}
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Old version
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {versions.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setFromVersion(v.version)}
                    className={`rounded-md border px-3 py-1.5 font-mono text-xs ${
                      fromVersion === v.version
                        ? "border-info-bright/40 bg-info/15 text-info-bright"
                        : "border-border bg-surface text-muted-foreground"
                    }`}
                  >
                    {v.version}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              New version
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {versions.map((v) => (
                <button
                  key={v.id}
                  onClick={() => setToVersion(v.version)}
                  className={`rounded-md border px-3 py-1.5 font-mono text-xs ${
                    toVersion === v.version
                      ? "border-info-bright/40 bg-info/15 text-info-bright"
                      : "border-border bg-surface text-muted-foreground"
                  }`}
                >
                  {v.version}
                </button>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Comparing <span className="font-mono">{fromVersion}</span> →{" "}
              <span className="font-mono">{toVersion}</span>
            </p>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-3">
            {analyzing ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-info-bright" />
                Analyzing policy versions…
              </div>
            ) : changes.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                No semantic changes detected between these versions.
              </p>
            ) : (
              changes.map((c, i) => (
                <div key={c.id} className="rounded-lg border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      Change #{i + 1}
                    </span>
                    <ChangeTypeBadge type={c.type} />
                    <span className="text-sm font-medium text-foreground">{c.title}</span>
                    <span className="ml-auto">
                      <ImpactBadge impact={c.impact} />
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-xs text-secondary-foreground">
                    {c.oldValue ? `${c.oldValue} → ` : "NEW: "}
                    {c.newValue}
                  </p>
                </div>
              ))
            )}
          </div>
        ) : null}

        {step === 5 ? (
          <div className="grid gap-3">
            {suites.map((s) => (
              <button
                key={s.id}
                onClick={() => setSuiteId(s.id)}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  suiteId === s.id
                    ? "border-info-bright/50 bg-info/10"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <div className="text-sm font-semibold text-foreground">{s.name}</div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {s.caseCount} cases · {s.criticalCount} critical
                </p>
              </button>
            ))}
          </div>
        ) : null}

        {step === 6 ? (
          <ul className="space-y-3">
            {progressSteps.map((s, i) => (
              <li key={s} className="flex items-center gap-3 text-sm">
                {progress > i ? (
                  <Check className="size-4 text-success-bright" />
                ) : progress === i ? (
                  <Loader2 className="size-4 animate-spin text-info-bright" />
                ) : (
                  <span className="size-4 rounded-full border border-border" />
                )}
                <span className={progress >= i ? "text-foreground" : "text-muted-foreground"}>
                  {s}
                </span>
                {progress > i ? (
                  <span className="ml-auto font-mono text-[11px] text-success-bright">done</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex justify-between">
        <button
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1 || step === 6}
          className="rounded-md border border-border bg-surface px-4 py-2 text-xs text-foreground transition-colors hover:border-border-strong disabled:opacity-40"
        >
          Back
        </button>
        <button
          onClick={() => setStep((s) => Math.min(6, s + 1))}
          disabled={step === 6}
          className="rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-soft disabled:opacity-40"
        >
          {step === 5 ? "Run policy impact test" : "Continue"}
        </button>
      </div>
    </div>
  );
}
