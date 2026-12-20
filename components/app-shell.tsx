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
    <div className="min-h-dvh pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-12">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[#060b14]/82 backdrop-blur-xl">
        <div
          className={`mx-auto flex h-14 sm:h-16 items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-6 lg:px-8 ${
            wide ? "max-w-6xl" : "max-w-5xl"
          }`}
        >
          <Link
            href="/"
            className="min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <ConfirmdLogo
              dark
              size="sm"
              label={businessName?.trim() || undefined}
              sublabel={userEmail ?? undefined}
              hideSublabelOnMobile
            />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 sm:flex"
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
                      ? "bg-[#10E59B] text-[#06131c] shadow-sm"
                      : "text-slate-300 hover:bg-white/8 hover:text-white"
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
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-semibold text-slate-200 transition-all hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.98]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </form>
        </div>
      </header>

      <main
        className={`mx-auto w-full px-3.5 py-5 sm:px-6 sm:py-7 lg:px-8 ${
          wide ? "max-w-6xl" : "max-w-5xl"
        }`}
      >
        {children}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 rounded-2xl border border-white/12 bg-[#0b1424]/92 p-1.5 shadow-[0_18px_40px_-8px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:hidden"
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
                    ? "bg-[#10E59B] text-[#06131c] shadow-sm"
                    : "text-slate-400 hover:bg-white/6 hover:text-white"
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
