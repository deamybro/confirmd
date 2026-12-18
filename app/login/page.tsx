import { AlertTriangle, ShieldCheck } from "lucide-react";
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
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-8 space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white px-3 py-1 text-xs font-semibold tracking-tight text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <ShieldCheck
            className="h-3.5 w-3.5 text-[var(--accent)]"
            aria-hidden="true"
          />
          Confirmd
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Sign in to your seller desk
        </h1>
        <p className="text-sm leading-relaxed text-[var(--text-muted)]">
          Turn customer chats into shareable deal links and check transfer
          screenshots against your real bank alerts. Buyers never need an
          account.
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
        {!supabaseReady || params.setup === "missing" ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-medium">Supabase setup required</p>
              <p className="text-xs leading-relaxed text-amber-800">
                Copy <code className="font-mono">.env.example</code> to{" "}
                <code className="font-mono">.env.local</code>, add your project
                URL and keys, and apply{" "}
                <code className="font-mono">
                  supabase/migrations/0001_initial_schema.sql
                </code>
                .
              </p>
            </div>
          </div>
        ) : null}

        <LoginForm
          nextPath={nextPath}
          supabaseReady={supabaseReady}
          initialError={initialError}
        />
      </div>

      <p className="mt-6 text-center text-xs leading-relaxed text-slate-500">
        Risk signals, not a guarantee. Confirm funds in your bank app before
        releasing goods.
      </p>
    </main>
  );
}
