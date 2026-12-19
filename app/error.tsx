"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/30 bg-rose-500/18 text-rose-200">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-bold tracking-tight text-white">
        Something went wrong
      </h1>
      <p className="mt-1.5 text-sm text-[var(--text-muted)]">
        We couldn&apos;t load this view right now. Try again in a moment.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="btn-primary mt-5 inline-flex h-11 items-center gap-2 rounded-2xl px-5 text-sm font-bold"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Try again
      </button>
    </main>
  );
}
