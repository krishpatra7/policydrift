import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "success" | "warning" | "danger" | "info";
}) {
  const toneCls = {
    default: "text-foreground",
    success: "text-success-bright",
    warning: "text-warning-bright",
    danger: "text-danger-bright",
    info: "text-info-bright",
  }[tone];

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        {Icon ? <Icon className={cn("size-4", toneCls)} /> : null}
      </div>
      <div className={cn("mt-3 font-mono text-2xl font-semibold tabular-nums", toneCls)}>
        {value}
      </div>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function StatBlock({
  label,
  items,
}: {
  label: string;
  items: Array<{ label: string; value: string | number; tone?: string }>;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-3 space-y-2">
        {items.map((i) => (
          <div key={i.label} className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-secondary-foreground">{i.label}</span>
            <span className={cn("font-mono text-lg font-semibold tabular-nums", i.tone)}>
              {i.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
