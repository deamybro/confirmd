"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Loader2, Mail } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/security/redirect";

type LoginFormProps = {
  nextPath: string;
  supabaseReady: boolean;
  initialError?: string | null;
};

export function LoginForm({
  nextPath,
  supabaseReady,
  initialError,
}: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    initialError ? "error" : "idle",
  );
  const [message, setMessage] = useState<string | null>(initialError ?? null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabaseReady) {
      setStatus("error");
      setMessage(
        "Supabase is not configured yet. Add your environment variables in .env.local and restart the server.",
      );
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setStatus("error");
      setMessage("Enter a valid email address to receive your sign-in link.");
      return;
    }

    setStatus("sending");
    setMessage(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const safeNext = sanitizeNextPath(nextPath);
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (safeNext !== "/") {
        callbackUrl.searchParams.set("next", safeNext);
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          emailRedirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setStatus("error");
        setMessage(error.message);
        return;
      }

      setStatus("sent");
      setMessage(
        `We sent a one-time sign-in link to ${trimmedEmail}. Open it on this device to continue.`,
      );
    } catch {
      setStatus("error");
      setMessage("Could not send the sign-in link right now. Try again shortly.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-sm font-medium text-slate-900"
        >
          Seller email
        </label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (status === "error") {
                setStatus("idle");
                setMessage(null);
              }
            }}
            placeholder="you@shopname.ng"
            disabled={status === "sending" || status === "sent" || !supabaseReady}
            className="h-12 w-full rounded-xl border border-[var(--border-strong)] bg-white pl-10 pr-3.5 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>
      </div>

      {status === "sent" && message ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 p-3.5 text-sm text-teal-900"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
            aria-hidden="true"
          />
          <p>{message}</p>
        </div>
      ) : null}

      {status === "error" && message ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          {message}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={status === "sending" || status === "sent" || !supabaseReady}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-transform hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "sending" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Sending sign-in link…
          </>
        ) : status === "sent" ? (
          "Check your inbox"
        ) : (
          <>
            Send magic link
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </>
        )}
      </button>

      {status === "sent" ? (
        <button
          type="button"
          onClick={() => {
            setStatus("idle");
            setMessage(null);
          }}
          className="h-10 w-full rounded-lg text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          Use a different email
        </button>
      ) : null}
    </form>
  );
}
