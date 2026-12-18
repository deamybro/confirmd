import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { ChainVerificationResult } from "@/lib/ledger";

export function ChainBadge({ check }: { check: ChainVerificationResult }) {
  if (check.valid) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700"
        title="Every event hash matches its parent and payload."
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Timeline verified
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"
      title={check.reason ?? "Hash chain mismatch detected."}
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Timeline broken
      {check.brokenAtSeq !== null ? ` (#${check.brokenAtSeq})` : ""}
    </span>
  );
}
