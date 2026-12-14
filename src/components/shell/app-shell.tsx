"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ConnectionStatus } from "@/components/pwa/connection";
import { ThemeToggle } from "@/components/theme-toggle";
import { cx, Icon, Mark, Wordmark } from "@/components/ui";
import type { WorkflowState } from "@/lib/workflow/machine";

export type SessionLink = { id: string; title: string; updatedAt: string; state: WorkflowState };

/** Short status beside each session: only states that ask something of the person stand out. */
function sessionHint(state: WorkflowState): { text: string; attention: boolean } | null {
  switch (state) {
    case "REQUIREMENT_INTERVIEW":
      return { text: "Questions", attention: true };
    case "AWAITING_USER_APPROVAL":
      return { text: "Approve", attention: true };
    case "PAUSED":
      return { text: "Paused", attention: true };
    case "FAILED":
      return { text: "Failed", attention: true };
    case "COMPLETED":
      return { text: "Done", attention: false };
    case "CANCELLED":
      return { text: "Cancelled", attention: false };
    default:
      return null;
  }
}

export function AppShell({
  viewer,
  sessions,
  children,
}: {
  viewer: { name: string; email: string; workspace: string; role: "owner" | "member" };
  sessions: SessionLink[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("offscript-nav") === "collapsed");
    } catch {}
  }, []);
  useEffect(() => setDrawer(false), [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("offscript-nav", c ? "open" : "collapsed");
      } catch {}
      return !c;
    });
  };

  const nav = (
    <nav aria-label="Workspace" className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/studio" className="rounded-[var(--radius-sm)]">
          <Wordmark />
        </Link>
        <button onClick={toggle} className="hidden lg:inline-flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-ink-3 hover:bg-sunken hover:text-ink" aria-label="Collapse sidebar">
          <Icon.panelLeft className="size-[18px]" />
        </button>
        <button onClick={() => setDrawer(false)} className="lg:hidden inline-flex size-10 items-center justify-center text-ink-2" aria-label="Close menu">
          <Icon.close className="size-5" />
        </button>
      </div>

      <div className="px-3">
        <Link
          href="/studio"
          className="flex h-9 items-center gap-2 rounded-[var(--radius-md)] border border-rule-strong bg-surface px-3 text-sm font-medium text-ink hover:bg-sunken"
        >
          <Icon.plus className="size-4" />
          New session
        </Link>
      </div>

      <div className="mt-4 px-3 flex flex-col gap-0.5">
        {[
          { href: "/library", label: "Library" },
          { href: "/settings", label: "Settings" },
        ].map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={pathname.startsWith(l.href) ? "page" : undefined}
            className={cx(
              "flex h-8 items-center rounded-[var(--radius-sm)] px-2.5 text-sm",
              pathname.startsWith(l.href) ? "bg-sunken text-ink font-medium" : "text-ink-2 hover:bg-sunken hover:text-ink",
            )}
          >
            {l.label}
          </Link>
        ))}
      </div>

      <div className="mt-5 flex min-h-0 flex-1 flex-col">
        <p className="px-5 pb-1.5 text-xs text-ink-3">Sessions</p>
        {sessions.length === 0 ? (
          <p className="px-5 text-sm text-ink-3">Your sessions will be listed here.</p>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            {sessions.map((s) => {
              const active = pathname === `/studio/${s.id}`;
              const hint = sessionHint(s.state);
              return (
                <li key={s.id}>
                  <Link
                    href={`/studio/${s.id}`}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "group flex h-9 items-center gap-2 rounded-[var(--radius-sm)] px-2.5 text-sm",
                      active ? "bg-sunken text-ink" : "text-ink-2 hover:bg-sunken hover:text-ink",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{s.title}</span>
                    {hint ? <span className={cx("shrink-0 text-xs", hint.attention ? "text-accent" : "text-ink-3")}>{hint.text}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-rule px-3 py-3 flex flex-col gap-2">
        <ConnectionStatus />
        <div className="px-2">
          <p className="truncate text-sm text-ink">{viewer.name}</p>
          <p className="truncate text-xs text-ink-3">
            {viewer.workspace}, {viewer.role}
          </p>
        </div>
        <div className="flex items-center justify-between">
          <ThemeToggle />
          <form action="/auth/sign-out" method="post">
            <button className="h-8 rounded-[var(--radius-sm)] px-2 text-sm text-ink-2 hover:bg-sunken hover:text-ink">Sign out</button>
          </form>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-canvas">
      {/* Desktop sidebar */}
      <aside className={cx("hidden lg:block shrink-0 border-r border-rule bg-canvas transition-[width] duration-200", collapsed ? "w-0 overflow-hidden border-r-0" : "w-[252px]")}>
        {nav}
      </aside>

      {/* Mobile drawer */}
      {drawer ? (
        <div className="lg:hidden fixed inset-0 z-40">
          <button className="absolute inset-0 bg-black/40" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-[84%] max-w-[300px] bg-canvas border-r border-rule shadow-[var(--shadow-pop)]">{nav}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="lg:hidden flex h-12 shrink-0 items-center gap-2 border-b border-rule px-2">
          <button onClick={() => setDrawer(true)} className="inline-flex size-10 items-center justify-center text-ink-2" aria-label="Open menu">
            <Icon.menu className="size-5" />
          </button>
          <Link href="/studio" aria-label="OFFSCRIPT home">
            <Mark className="size-5 text-ink" />
          </Link>
        </div>
        {collapsed ? (
          <button
            onClick={toggle}
            className="hidden lg:inline-flex fixed left-3 top-3 z-30 size-8 items-center justify-center rounded-[var(--radius-sm)] border border-rule bg-surface text-ink-3 hover:text-ink"
            aria-label="Expand sidebar"
          >
            <Icon.panelLeft className="size-[18px]" />
          </button>
        ) : null}
        <div className="min-h-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
