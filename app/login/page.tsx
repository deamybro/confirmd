import { AlertTriangle, CheckCircle2, Lock, Sparkles } from "lucide-react";
import { ConfirmdLogo } from "@/components/brand-logo";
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
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl items-center px-3.5 py-6 sm:px-6 sm:py-12">
      <div className="grid w-full grid-cols-1 gap-4 sm:gap-6 md:grid-cols-12 md:items-stretch">
        <section className="hero-obsidian relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 p-5 text-white sm:rounded-3xl sm:p-8 md:col-span-6">
          <div>
            <ConfirmdLogo
              dark
              size="md"
              sublabel="Proof layer for Nigerian sellers"
            />

            <h1 className="mt-5 text-[clamp(1.65rem,5vw,2.35rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-white sm:mt-7">
              Catch fake alerts before goods leave your hand.
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300/85">
              Paste a messy WhatsApp or Instagram chat, share a deal link, and
              match transfer screenshots against your real bank credit alert.
              Every step is hash-chained.
            </p>
          </div>

          <div className="mt-7 space-y-2.5">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-400/25 bg-[#060b14]/65 px-4 py-3 backdrop-blur">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/22 text-rose-200">
                  <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-rose-100">
                    Suspicious · Mismatch detected
                  </p>
                  <p className="truncate font-mono text-[10px] text-rose-200/75">
                    Alert ₦2,500 ≠ Screenshot ₦25,000
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-100">
                HOLD
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#10E59B]/28 bg-[#060b14]/65 px-4 py-3 backdrop-blur">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#10E59B]/20 text-[#34F5B0]">
                  <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#9FFBD7]">
                    Verified · Exact credit match
                  </p>
                  <p className="truncate font-mono text-[10px] text-[#9FFBD7]/75">
                    ₦25,000.00 · Ref matched
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#10E59B]/22 px-2 py-0.5 text-[10px] font-bold text-[#9FFBD7]">
                SEALED
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-[11px] font-medium text-slate-300/75">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-[#34F5B0]" aria-hidden="true" />
                Buyers never log in
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-[#34F5B0]" aria-hidden="true" />
                Nothing moves money
              </span>
            </div>
          </div>
        </section>

        <section className="card-elevated flex flex-col justify-center rounded-2xl p-5 sm:rounded-3xl sm:p-9 md:col-span-6">
          <div className="mb-6 space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Sign in to your seller desk
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Enter your email to get a one-time magic sign-in link. No password
              to remember.
            </p>
          </div>

          {!supabaseReady || params.setup === "missing" ? (
            <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-sm text-amber-100">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold">Supabase setup required</p>
                <p className="text-xs leading-relaxed text-amber-200/85">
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

          <p className="mt-6 border-t border-white/10 pt-4 text-center text-xs leading-relaxed text-[var(--text-muted)]">
            Risk signals, not a guarantee. Confirm funds in your bank app before
            releasing goods.
          </p>
        </section>
      </div>
    </main>
  );
}
