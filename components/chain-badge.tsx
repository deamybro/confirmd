import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { ChainVerificationResult } from "@/lib/ledger";

export function ChainBadge({
  check,
}: {
  check: ChainVerificationResult;
  variant?: "light" | "dark";
}) {
  if (check.valid) {
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#10E59B]/35 bg-[#10E59B]/12 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-[#9FFBD7] whitespace-nowrap backdrop-blur"
        title="Every event hash matches its parent and payload."
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#34F5B0]" aria-hidden="true" />
        Timeline verified
      </span>
    );
  }

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-rose-100 whitespace-nowrap backdrop-blur"
      title={check.reason ?? "Hash chain mismatch detected."}
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-hidden="true" />
      Timeline broken
      {check.brokenAtSeq !== null ? ` (#${check.brokenAtSeq})` : ""}
    </span>
  );
}
