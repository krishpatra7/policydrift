import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { sortRunsByNewest, useRunsQuery } from "@/services/runs";

const labels: Record<string, string> = {
  policies: "Policy Changes",
  suites: "Test Suites",
  runs: "Runs",
  regressions: "Regressions",
  "new-test": "New Policy Test",
  settings: "Settings",
};

export function TopBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { data } = useRunsQuery();
  const runs = sortRunsByNewest(data ?? []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const segments = pathname.split("/").filter(Boolean);
  const crumbs = segments.length ? segments.map((s) => labels[s] ?? s) : ["Overview"];

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-4 border-b border-border bg-background/85 px-4 backdrop-blur md:px-6">
      <nav className="flex min-w-0 items-center gap-2 text-sm">
        <Link to="/" className="text-muted-foreground transition-colors hover:text-foreground">
          PolicyDrift
        </Link>
        {crumbs.map((c, i) => (
          <span key={`${c}-${i}`} className="flex min-w-0 items-center gap-2">
            <span className="text-border-strong">/</span>
            <span
              className={
                i === crumbs.length - 1
                  ? "truncate font-medium text-foreground"
                  : "truncate text-muted-foreground"
              }
            >
              {c}
            </span>
          </span>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <button
          onClick={() => setOpen(true)}
          className="hidden h-8 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-xs text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground sm:flex"
        >
          <Search className="size-3.5" />
          <span>Search runs…</span>
          <kbd className="ml-6 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
            ⌘K
          </kbd>
        </button>
        <Link
          to="/new-test"
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-soft"
        >
          <Plus className="size-3.5" />
          New Policy Test
        </Link>
      </div>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search runs…" />
        <CommandList>
          <CommandEmpty>No runs found.</CommandEmpty>
          <CommandGroup heading="Runs">
            {runs.map((r) => (
              <CommandItem
                key={r.id}
                value={`run ${r.id} ${r.name ?? ""}`}
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/runs/$runId", params: { runId: r.id } });
                }}
              >
                <span className="text-foreground">{r.name ?? "Untitled run"}</span>
                <span className="ml-2 font-mono text-xs text-muted-foreground">{r.id}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </header>
  );
}
