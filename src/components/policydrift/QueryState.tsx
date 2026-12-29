import { Loader2 } from "lucide-react";

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border px-5 py-16 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      {label}
    </div>
  );
}

export function ErrorBlock({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: (() => void) | undefined;
}) {
  return (
    <div className="rounded-xl border border-danger-bright/30 bg-danger/10 px-5 py-10 text-center">
      <p className="text-sm text-danger-bright">{message}</p>
      {onRetry ? (
        <button
          onClick={onRetry}
          className="mt-4 rounded-md border border-border bg-surface px-3 py-1.5 text-xs text-foreground transition-colors hover:border-border-strong"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function EmptyBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border px-5 py-16 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
