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
import { getPolicies } from "@/services/policies";
import { getRuns } from "@/services/runs";
import { getTestSuites } from "@/services/testSuites";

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
  const crumbs = segments.length
    ? segments.map((s) => labels[s] ?? s)
    : ["Overview"];

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-4 border-b border-border bg-background/85 px-4 backdrop-blur md:px-6">
      <nav className="flex min-w-0 items-center gap-2 text-sm">
        <Link to="/" className="text-muted-foreground transition-colors hover:text-foreground">
          Acme E-Commerce AI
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
          <span>Search policies, runs, cases…</span>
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
        <CommandInput placeholder="Search policies, suites and runs…" />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Policies">
            {getPolicies().map((p) => (
              <CommandItem
                key={p.id}
                value={`policy ${p.name}`}
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/policies/$policyId", params: { policyId: p.id } });
                }}
              >
                {p.name}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Test suites">
            {getTestSuites().map((s) => (
              <CommandItem
                key={s.id}
                value={`suite ${s.name}`}
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/suites/$suiteId", params: { suiteId: s.id } });
                }}
              >
                {s.name}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Runs">
            {getRuns().map((r) => (
              <CommandItem
                key={r.id}
                value={`run ${r.id} ${r.policyId}`}
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/runs/$runId", params: { runId: r.id } });
                }}
              >
                <span className="font-mono text-xs">{r.id}</span>
                <span className="text-muted-foreground">
                  {r.fromVersion} → {r.toVersion}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </header>
  );
}
