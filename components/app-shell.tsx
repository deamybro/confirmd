import Link from "next/link";
import { LayoutList, LogOut, Plus, Tag } from "lucide-react";
import { ConfirmdLogo } from "./brand-logo";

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
            className="min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <ConfirmdLogo
              label={businessName?.trim() || undefined}
              sublabel={userEmail ?? undefined}
            />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1 sm:flex"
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
                      ? "bg-[#0A1222] text-white shadow-sm"
                      : "text-[var(--text-muted)] hover:text-[#0A1120]"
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
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition-all hover:bg-slate-50 hover:text-[#0A1120] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.98]"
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
        className="fixed inset-x-3 bottom-3 z-30 rounded-2xl border border-[#0A1222]/12 bg-white/95 p-1.5 shadow-[0_14px_34px_-10px_rgba(10,17,32,0.28)] backdrop-blur-md sm:hidden"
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
                    ? "bg-[#0A1222] text-[#34F5B0] shadow-sm"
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
