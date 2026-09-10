import { cn } from "@/lib/utils";
import type {
  ImpactLevel,
  PolicyChangeType,
  RunStatus,
  TestResultStatus,
} from "@/types/policyDrift";

const base =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide uppercase whitespace-nowrap";

export function Dot({ className }: { className?: string }) {
  return <span className={cn("size-1.5 rounded-full", className)} />;
}

const runStatusMap: Record<RunStatus, { label: string; cls: string; dot: string }> = {
  SAFE_TO_DEPLOY: {
    label: "Safe to deploy",
    cls: "border-success-bright/30 bg-success/15 text-success-bright",
    dot: "bg-success-bright",
  },
  REVIEW_REQUIRED: {
    label: "Review required",
    cls: "border-warning-bright/30 bg-warning/15 text-warning-bright",
    dot: "bg-warning-bright",
  },
  REGRESSION_DETECTED: {
    label: "Regression detected",
    cls: "border-danger-bright/30 bg-danger/15 text-danger-bright",
    dot: "bg-danger-bright",
  },
  RUNNING: {
    label: "Running",
    cls: "border-info-bright/30 bg-info/15 text-info-bright",
    dot: "bg-info-bright animate-pulse",
  },
};

export function RunStatusBadge({ status, className }: { status: RunStatus; className?: string }) {
  const s = runStatusMap[status];
  return (
    <span className={cn(base, s.cls, className)}>
      <Dot className={s.dot} />
      {s.label}
    </span>
  );
}

const resultMap: Record<TestResultStatus, { label: string; cls: string }> = {
  EXPECTED_CHANGE_PASS: {
    label: "Pass",
    cls: "border-success-bright/30 bg-success/15 text-success-bright",
  },
  EXPECTED_CHANGE_FAIL: {
    label: "Expected change failed",
    cls: "border-warning-bright/30 bg-warning/15 text-warning-bright",
  },
  STABLE: { label: "Stable", cls: "border-border-strong bg-secondary text-muted-foreground" },
  UNEXPECTED_REGRESSION: {
    label: "Unexpected regression",
    cls: "border-danger-bright/40 bg-danger/15 text-danger-bright",
  },
};

export function ResultBadge({
  status,
  className,
}: {
  status: TestResultStatus;
  className?: string;
}) {
  const s = resultMap[status];
  return <span className={cn(base, s.cls, className)}>{s.label}</span>;
}

export function RelevanceBadge({ affected }: { affected: boolean }) {
  return (
    <span
      className={cn(
        base,
        affected
          ? "border-info-bright/30 bg-info/15 text-info-bright"
          : "border-border-strong bg-secondary text-muted-foreground",
      )}
    >
      {affected ? "Affected" : "Unaffected"}
    </span>
  );
}

const impactMap: Record<ImpactLevel, string> = {
  HIGH: "border-danger-bright/30 bg-danger/15 text-danger-bright",
  MEDIUM: "border-warning-bright/30 bg-warning/15 text-warning-bright",
  LOW: "border-border-strong bg-secondary text-muted-foreground",
};

export function ImpactBadge({ impact }: { impact: ImpactLevel }) {
  return <span className={cn(base, impactMap[impact])}>Impact: {impact}</span>;
}

const changeTypeMap: Record<PolicyChangeType, string> = {
  MODIFIED: "border-info-bright/30 bg-info/15 text-info-bright",
  ADDED: "border-success-bright/30 bg-success/15 text-success-bright",
  REMOVED: "border-danger-bright/30 bg-danger/15 text-danger-bright",
  EXCEPTION_ADDED: "border-warning-bright/30 bg-warning/15 text-warning-bright",
};

export function ChangeTypeBadge({ type }: { type: PolicyChangeType }) {
  return <span className={cn(base, changeTypeMap[type])}>{type.replace("_", " ")}</span>;
}

export function CriticalBadge({ critical }: { critical: boolean }) {
  return (
    <span
      className={cn(
        base,
        critical
          ? "border-danger-bright/30 bg-danger/10 text-danger-bright"
          : "border-border-strong bg-secondary text-muted-foreground",
      )}
    >
      {critical ? "Critical" : "Standard"}
    </span>
  );
}

export function Mono({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[12px] text-secondary-foreground", className)}>{children}</span>;
}
