import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  NothingToTestError,
  PIPELINE_STAGES,
  PipelineStageError,
  pipelineErrorMessage,
  runPolicyDriftPipeline,
  type PipelineStage,
} from "@/lib/pipeline";
import { EXAMPLE_POLICY_PAIRS } from "@/lib/examplePolicies";
import { runsQueryKey } from "@/services/runs";

export const Route = createFileRoute("/new-test")({
  head: () => ({
    meta: [
      { title: "New Policy Test — PolicyDrift" },
      {
        name: "description",
        content:
          "Paste an old and new policy document, then run the PolicyDrift pipeline to detect behavioral drift.",
      },
      { property: "og:title", content: "New Policy Test — PolicyDrift" },
      {
        property: "og:description",
        content: "Run a policy impact test and detect behavioral drift.",
      },
    ],
  }),
  component: NewTestWizard,
});

type Phase = "form" | "running" | "error" | "nothing-to-test";

function stageLabel(stage: PipelineStage): string {
  return PIPELINE_STAGES.find((s) => s.key === stage)?.label ?? stage;
}

function NewTestWizard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [oldPolicy, setOldPolicy] = useState("");
  const [newPolicy, setNewPolicy] = useState("");

  const [phase, setPhase] = useState<Phase>("form");
  const [activeStage, setActiveStage] = useState<PipelineStage | null>(null);
  const [completedStages, setCompletedStages] = useState<Set<PipelineStage>>(new Set());
  const [failedStage, setFailedStage] = useState<PipelineStage | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [untestedChanges, setUntestedChanges] = useState(0);

  const canSubmit =
    phase !== "running" && oldPolicy.trim().length > 0 && newPolicy.trim().length > 0;

  async function handleRun() {
    if (!canSubmit) return;
    setPhase("running");
    setCompletedStages(new Set());
    setFailedStage(null);
    setErrorMessage(null);

    try {
      const { runId } = await runPolicyDriftPipeline({ name, oldPolicy, newPolicy }, (stage) => {
        setActiveStage(stage);
        setCompletedStages((prev) => {
          const idx = PIPELINE_STAGES.findIndex((s) => s.key === stage);
          const next = new Set(prev);
          for (let i = 0; i < idx; i++) next.add(PIPELINE_STAGES[i]!.key);
          return next;
        });
      });
      setCompletedStages(new Set(PIPELINE_STAGES.map((s) => s.key)));
      setActiveStage(null);
      await queryClient.invalidateQueries({ queryKey: runsQueryKey });
      void navigate({ to: "/runs/$runId", params: { runId } });
    } catch (err) {
      if (err instanceof NothingToTestError) {
        setUntestedChanges(err.changeCount);
        setPhase("nothing-to-test");
        return;
      }
      const stage = err instanceof PipelineStageError ? err.stage : null;
      setFailedStage(stage);
      setErrorMessage(pipelineErrorMessage(err));
      setPhase("error");
    }
  }

  function handleReset() {
    setPhase("form");
    setActiveStage(null);
    setCompletedStages(new Set());
    setFailedStage(null);
    setErrorMessage(null);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">New Policy Test</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Paste the old and new policy text, then run the real PolicyDrift pipeline against your
          backend.
        </p>
      </header>

      <div className="rounded-xl border border-border bg-card p-5">
        {phase === "form" ? (
          <div className="space-y-4">
            <div>
              <label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Run name (optional)
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Returns policy — shorten standard window"
                className="mt-1.5"
              />
            </div>
            <div className="rounded-lg border border-border bg-surface/50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Load an example
                </span>
                {EXAMPLE_POLICY_PAIRS.map((example) => (
                  <button
                    key={example.key}
                    type="button"
                    onClick={() => {
                      setName(`${example.label} — returns policy`);
                      setOldPolicy(example.oldPolicy);
                      setNewPolicy(example.newPolicy);
                    }}
                    title={`${example.description} Expected: ${example.expectedOutcome}`}
                    className="rounded-md border border-border bg-card px-2.5 py-1 text-[11px] text-foreground transition-colors hover:border-border-strong"
                  >
                    {example.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                The default <code className="font-mono">stub</code> provider is a deterministic
                demo. It only understands returns policies worded like these examples, and assumes
                the update is meant to shorten the standard window and nothing else. Any other
                policy text is rejected rather than guessed at. Set{" "}
                <code className="font-mono">LLM_PROVIDER=openai</code> on the backend to evaluate
                arbitrary policies.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Old policy
                </label>
                <Textarea
                  value={oldPolicy}
                  onChange={(e) => setOldPolicy(e.target.value)}
                  placeholder="Paste the previous policy document…"
                  className="mt-1.5 min-h-[220px] font-mono text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  New policy
                </label>
                <Textarea
                  value={newPolicy}
                  onChange={(e) => setNewPolicy(e.target.value)}
                  placeholder="Paste the updated policy document…"
                  className="mt-1.5 min-h-[220px] font-mono text-xs"
                />
              </div>
            </div>
          </div>
        ) : null}

        {phase === "running" ? (
          <ul className="space-y-3">
            {PIPELINE_STAGES.map((s) => {
              const done = completedStages.has(s.key);
              const active = activeStage === s.key;
              return (
                <li key={s.key} className="flex items-center gap-3 text-sm">
                  {done ? (
                    <Check className="size-4 text-success-bright" />
                  ) : active ? (
                    <Loader2 className="size-4 animate-spin text-info-bright" />
                  ) : (
                    <span className="size-4 rounded-full border border-border" />
                  )}
                  <span className={done || active ? "text-foreground" : "text-muted-foreground"}>
                    {s.label}
                  </span>
                  {done ? (
                    <span className="ml-auto font-mono text-[11px] text-success-bright">done</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {phase === "nothing-to-test" ? (
          <div className="flex items-start gap-3 rounded-lg border border-border bg-surface/50 p-4">
            <Check className="mt-0.5 size-4 shrink-0 text-info-bright" />
            <div>
              <p className="text-sm font-medium text-foreground">
                {untestedChanges === 0
                  ? "No semantic policy changes detected"
                  : `${untestedChanges} policy change(s) detected, but no test cases generated`}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                There is nothing to evaluate for this policy pair, so no run was saved.
              </p>
            </div>
          </div>
        ) : null}

        {phase === "error" ? (
          <div className="space-y-4">
            <ul className="space-y-3">
              {PIPELINE_STAGES.map((s) => {
                const done = completedStages.has(s.key);
                const failed = failedStage === s.key;
                return (
                  <li key={s.key} className="flex items-center gap-3 text-sm">
                    {done ? (
                      <Check className="size-4 text-success-bright" />
                    ) : failed ? (
                      <AlertTriangle className="size-4 text-danger-bright" />
                    ) : (
                      <span className="size-4 rounded-full border border-border" />
                    )}
                    <span
                      className={
                        failed
                          ? "text-danger-bright"
                          : done
                            ? "text-foreground"
                            : "text-muted-foreground"
                      }
                    >
                      {s.label}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-start gap-3 rounded-lg border border-danger-bright/40 bg-danger/10 p-4">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger-bright" />
              <div>
                <p className="text-sm font-medium text-danger-bright">
                  {failedStage
                    ? `Failed at: ${stageLabel(failedStage)}`
                    : "The run failed before it started."}
                </p>
                <p className="mt-1 text-sm text-danger-bright/90">{errorMessage}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Nothing was saved. Fix the issue and try again.
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex justify-between">
        {phase === "error" || phase === "nothing-to-test" ? (
          <button
            onClick={handleReset}
            className="rounded-md border border-border bg-surface px-4 py-2 text-xs text-foreground transition-colors hover:border-border-strong"
          >
            Edit and try again
          </button>
        ) : (
          <span />
        )}
        {phase === "form" ? (
          <button
            onClick={() => void handleRun()}
            disabled={!canSubmit}
            className="rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-soft disabled:opacity-40"
          >
            Run policy impact test
          </button>
        ) : null}
      </div>
    </div>
  );
}
