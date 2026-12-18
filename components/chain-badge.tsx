import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { ChainVerificationResult } from "@/lib/ledger";

export function ChainBadge({
  check,
  variant = "light",
}: {
  check: ChainVerificationResult;
  variant?: "light" | "dark";
}) {
  if (check.valid) {
    const cls =
      variant === "dark"
        ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-100 backdrop-blur"
        : "border-emerald-200 bg-emerald-50 text-emerald-800";
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-tight whitespace-nowrap ${cls}`}
        title="Every event hash matches its parent and payload."
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Timeline verified
      </span>
    );
  }

  const cls =
    variant === "dark"
      ? "border-red-300/40 bg-red-500/25 text-red-50 backdrop-blur"
      : "border-red-200 bg-red-50 text-red-700";

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-tight whitespace-nowrap ${cls}`}
      title={check.reason ?? "Hash chain mismatch detected."}
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Timeline broken
      {check.brokenAtSeq !== null ? ` (#${check.brokenAtSeq})` : ""}
    </span>
  );
}
