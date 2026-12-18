import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/security/redirect";
import { LoginForm } from "./login-form";

type LoginPageProps = {
  searchParams: Promise<{
    next?: string;
    error?: string;
    setup?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const supabaseReady = isSupabaseConfigured();
  const nextPath = sanitizeNextPath(params.next);
  const initialError =
    params.error === "auth_failed"
      ? "That sign-in link was invalid or expired. Request a fresh link below."
      : null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl items-center px-4 py-8 sm:px-6 sm:py-12">
      <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left: Obsidian-Emerald Proof Showcase */}
        <section className="hero-obsidian relative flex flex-col justify-between overflow-hidden rounded-3xl p-6 text-white sm:p-8 lg:col-span-6">
          <div>
            <div className="glass-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold text-emerald-100">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              Confirmd · Proof layer for Nigerian sellers
            </div>

            <h1 className="mt-5 text-3xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-4xl">
              Catch fake alerts before goods leave your hand.
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-emerald-100/80">
              Paste a messy WhatsApp or Instagram chat, share a deal link, and
              match transfer screenshots against your real bank credit alert.
              Every step is hash-chained.
            </p>
          </div>

          {/* Floating mini verdict showcase */}
          <div className="mt-7 space-y-2.5">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-300/25 bg-slate-950/45 px-4 py-3 backdrop-blur">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/25 text-red-200">
                  <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-red-100">
                    Suspicious · Mismatch detected
                  </p>
                  <p className="truncate font-mono text-[10px] text-red-100/70">
                    Alert ₦2,500 ≠ Screenshot ₦25,000
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-red-500/30 px-2 py-0.5 text-[10px] font-bold text-red-100">
                HOLD
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-300/25 bg-slate-950/45 px-4 py-3 backdrop-blur">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/25 text-emerald-200">
                  <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-emerald-100">
                    Verified · Exact credit match
                  </p>
                  <p className="truncate font-mono text-[10px] text-emerald-100/70">
                    ₦25,000.00 · Ref matched
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-400/25 px-2 py-0.5 text-[10px] font-bold text-emerald-100">
                SEALED
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 text-[11px] font-medium text-emerald-100/70">
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                Buyers never log in
              </span>
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                Nothing moves money
              </span>
            </div>
          </div>
        </section>

        {/* Right: Elevated Sign-In Card */}
        <section className="card-elevated flex flex-col justify-center rounded-3xl p-6 sm:p-9 lg:col-span-6">
          <div className="mb-6 space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950">
              Sign in to your seller desk
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Enter your email to get a one-time magic sign-in link. No password
              to remember.
            </p>
          </div>

          {!supabaseReady || params.setup === "missing" ? (
            <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold">Supabase setup required</p>
                <p className="text-xs leading-relaxed text-amber-800">
                  Copy <code className="font-mono break-all">.env.example</code> to{" "}
                  <code className="font-mono break-all">.env.local</code>, add your
                  project URL and keys, and apply the SQL migrations in{" "}
                  <code className="font-mono break-all">supabase/migrations/</code>.
                </p>
              </div>
            </div>
          ) : null}

          <LoginForm
            nextPath={nextPath}
            supabaseReady={supabaseReady}
            initialError={initialError}
          />

          <p className="mt-6 border-t border-[var(--border)] pt-4 text-center text-xs leading-relaxed text-slate-500">
            Risk signals, not a guarantee. Confirm funds in your bank app before
            releasing goods.
          </p>
        </section>
      </div>
    </main>
  );
}
