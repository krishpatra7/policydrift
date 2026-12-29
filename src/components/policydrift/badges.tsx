import { cn } from "@/lib/utils";
import type { RunOutcomeTone } from "@/lib/runOutcome";
import type {
  ChangeType,
  Decision,
  ImpactLevel,
  RegressionClassification,
  TestCaseType,
} from "@/types/api";

const base =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide uppercase whitespace-nowrap";

export function Dot({ className }: { className?: string }) {
  return <span className={cn("size-1.5 rounded-full", className)} />;
}

const outcomeToneMap: Record<RunOutcomeTone, { cls: string; dot: string }> = {
  success: {
    cls: "border-success-bright/30 bg-success/15 text-success-bright",
    dot: "bg-success-bright",
  },
  warning: {
    cls: "border-warning-bright/30 bg-warning/15 text-warning-bright",
    dot: "bg-warning-bright",
  },
  danger: {
    cls: "border-danger-bright/30 bg-danger/15 text-danger-bright",
    dot: "bg-danger-bright",
  },
};

export function RunOutcomeBadge({
  label,
  tone,
  className,
}: {
  label: string;
  tone: RunOutcomeTone;
  className?: string;
}) {
  const s = outcomeToneMap[tone];
  return (
    <span className={cn(base, s.cls, className)}>
      <Dot className={s.dot} />
      {label}
    </span>
  );
}

const classificationMap: Record<RegressionClassification, { label: string; cls: string }> = {
  EXPECTED_CHANGE: {
    label: "Expected change",
    cls: "border-success-bright/30 bg-success/15 text-success-bright",
  },
  STABLE: { label: "Stable", cls: "border-border-strong bg-secondary text-muted-foreground" },
  UNEXPECTED_REGRESSION: {
    label: "Unexpected regression",
    cls: "border-danger-bright/40 bg-danger/15 text-danger-bright",
  },
  PRE_EXISTING_FAILURE: {
    label: "Pre-existing failure",
    cls: "border-warning-bright/30 bg-warning/15 text-warning-bright",
  },
  UNRESOLVED: {
    label: "Unresolved",
    cls: "border-info-bright/30 bg-info/15 text-info-bright",
  },
};

export function ClassificationBadge({
  classification,
  className,
}: {
  classification: RegressionClassification;
  className?: string;
}) {
  const s = classificationMap[classification];
  return <span className={cn(base, s.cls, className)}>{s.label}</span>;
}

export function PassFailBadge({ passed, className }: { passed: boolean; className?: string }) {
  return (
    <span
      className={cn(
        base,
        passed
          ? "border-success-bright/30 bg-success/15 text-success-bright"
          : "border-danger-bright/40 bg-danger/15 text-danger-bright",
        className,
      )}
    >
      {passed ? "Pass" : "Fail"}
    </span>
  );
}

const decisionMap: Record<Decision, string> = {
  ALLOW: "border-success-bright/30 bg-success/15 text-success-bright",
  DENY: "border-danger-bright/30 bg-danger/15 text-danger-bright",
  UNKNOWN: "border-border-strong bg-secondary text-muted-foreground",
};

export function DecisionBadge({ decision, className }: { decision: Decision; className?: string }) {
  return <span className={cn(base, decisionMap[decision], className)}>{decision}</span>;
}

export function TestCaseTypeBadge({ type, className }: { type: TestCaseType; className?: string }) {
  return (
    <span
      className={cn(
        base,
        type === "AFFECTED"
          ? "border-info-bright/30 bg-info/15 text-info-bright"
          : "border-border-strong bg-secondary text-muted-foreground",
        className,
      )}
    >
      {type === "AFFECTED" ? "Affected" : "Invariant"}
    </span>
  );
}

const impactMap: Record<ImpactLevel, string> = {
  HIGH: "border-danger-bright/30 bg-danger/15 text-danger-bright",
  MEDIUM: "border-warning-bright/30 bg-warning/15 text-warning-bright",
  LOW: "border-border-strong bg-secondary text-muted-foreground",
};

export function ImpactBadge({ impact, className }: { impact: ImpactLevel; className?: string }) {
  return <span className={cn(base, impactMap[impact], className)}>Impact: {impact}</span>;
}

const changeTypeMap: Record<ChangeType, string> = {
  MODIFIED: "border-info-bright/30 bg-info/15 text-info-bright",
  ADDED: "border-success-bright/30 bg-success/15 text-success-bright",
  REMOVED: "border-danger-bright/30 bg-danger/15 text-danger-bright",
  EXCEPTION_ADDED: "border-warning-bright/30 bg-warning/15 text-warning-bright",
};

export function ChangeTypeBadge({ type, className }: { type: ChangeType; className?: string }) {
  return <span className={cn(base, changeTypeMap[type], className)}>{type.replace("_", " ")}</span>;
}

export function Mono({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("font-mono text-[12px] text-secondary-foreground", className)}>
      {children}
    </span>
  );
}
