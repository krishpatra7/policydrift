import { Link } from "@tanstack/react-router";
import {
  Activity,
  ChevronsUpDown,
  FileDiff,
  FlaskConical,
  LayoutDashboard,
  Settings,
  ShieldAlert,
} from "lucide-react";
import { workspace } from "@/lib/workspace";

const nav = [
  { to: "/", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/policies", label: "Policy Changes", icon: FileDiff, exact: false },
  { to: "/suites", label: "Test Suites", icon: FlaskConical, exact: false },
  { to: "/runs", label: "Runs", icon: Activity, exact: false },
  { to: "/regressions", label: "Regressions", icon: ShieldAlert, exact: false },
] as const;

function BrandMark() {
  return (
    <div className="relative flex size-8 items-center justify-center rounded-md border border-border bg-surface">
      <span className="absolute size-3 rounded-sm border border-info-bright/70" />
      <span className="absolute size-3 translate-x-1 translate-y-1 rounded-sm bg-info-bright/30" />
    </div>
  );
}

export function AppSidebar() {
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
      <div className="flex items-center gap-2.5 border-b border-sidebar-border px-4 py-4">
        <BrandMark />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-foreground">PolicyDrift</div>
          <div className="font-mono text-[10px] tracking-wide text-muted-foreground">
            v1.1.0-eval
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 px-2 py-3">
        {nav.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.exact }}
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-foreground"
          >
            <item.icon className="size-4 text-muted-foreground" />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="space-y-1 border-t border-sidebar-border p-2">
        <button className="flex w-full items-center gap-2.5 rounded-md border border-sidebar-border bg-surface px-2.5 py-2 text-left transition-colors hover:bg-sidebar-accent">
          <div className="flex size-6 items-center justify-center rounded bg-info/20 font-mono text-[10px] text-info-bright">
            AC
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-foreground">{workspace.name}</div>
            <div className="truncate text-[10px] text-muted-foreground">{workspace.plan}</div>
          </div>
          <ChevronsUpDown className="size-3.5 text-muted-foreground" />
        </button>
        <Link
          to="/settings"
          className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-foreground"
        >
          <Settings className="size-4 text-muted-foreground" />
          Settings
        </Link>
      </div>
    </aside>
  );
}
