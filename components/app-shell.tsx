import Link from "next/link";
import { LayoutList, LogOut, Plus, ShieldCheck, Tag } from "lucide-react";

type AppShellProps = {
  businessName?: string | null;
  userEmail?: string | null;
  activeNav: "deals" | "new" | "catalog";
  wide?: boolean;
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
  wide = false,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh pb-24 sm:pb-12">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-white/85 backdrop-blur-md">
        <div
          className={`mx-auto flex h-16 items-center justify-between gap-3 px-4 sm:px-6 ${
            wide ? "max-w-5xl" : "max-w-4xl"
          }`}
        >
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <div className="hero-obsidian flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-emerald-300 shadow-sm">
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-950">
                {businessName?.trim() || "Confirmd"}
              </p>
              {userEmail ? (
                <p className="hidden truncate text-[11px] font-medium text-[var(--text-muted)] sm:block">
                  {userEmail}
                </p>
              ) : null}
            </div>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 rounded-xl border border-[var(--border)] bg-slate-100/80 p-1 sm:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
                    active
                      ? "bg-white text-slate-950 shadow-sm"
                      : "text-[var(--text-muted)] hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition-all hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.98]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </form>
        </div>
      </header>

      <main
        className={`mx-auto w-full px-4 py-6 sm:px-6 ${
          wide ? "max-w-5xl" : "max-w-4xl"
        }`}
      >
        {children}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-3 bottom-3 z-30 rounded-2xl border border-slate-900/10 bg-white/95 p-1.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] backdrop-blur-md sm:hidden"
      >
        <div className="grid grid-cols-3 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-all ${
                  active
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
