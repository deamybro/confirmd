import Link from "next/link";
import { LayoutList, LogOut, Plus, ShieldCheck, Tag } from "lucide-react";

type AppShellProps = {
  businessName?: string | null;
  userEmail?: string | null;
  activeNav: "deals" | "new" | "catalog";
  children: React.ReactNode;
};

const NAV_ITEMS = [
  { key: "deals", href: "/", label: "Deals", icon: LayoutList },
  { key: "new", href: "/new", label: "New deal", icon: Plus },
  { key: "catalog", href: "/catalog", label: "Catalog", icon: Tag },
] as const;

export function AppShell({
  businessName,
  userEmail,
  activeNav,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh bg-[var(--bg)] pb-20 sm:pb-10">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-slate-950">
                {businessName?.trim() || "Confirmd"}
              </p>
              {userEmail ? (
                <p className="hidden truncate text-[11px] text-[var(--text-muted)] sm:block">
                  {userEmail}
                </p>
              ) : null}
            </div>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[var(--surface-subtle)] text-slate-950"
                      : "text-[var(--text-muted)] hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-5">{children}</main>

      {/* Mobile bottom tab bar (48px+ tap targets on 360px screens) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-white/95 backdrop-blur sm:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? "text-[var(--accent)]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
