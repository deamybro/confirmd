import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/12 bg-white/6 text-slate-300">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-bold tracking-tight text-white">
        Link not found
      </h1>
      <p className="mt-1.5 text-sm text-[var(--text-muted)]">
        That deal or receipt link doesn&apos;t exist or may have been mistyped.
      </p>
      <Link
        href="/"
        className="btn-primary mt-5 inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-bold"
      >
        Go to dashboard
      </Link>
    </main>
  );
}
