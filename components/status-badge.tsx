import { DEAL_STATUS_META } from "@/lib/deals/schemas";
import type { DealStatus } from "@/lib/types/database";

const TONE_CLASSES: Record<
  "neutral" | "info" | "success" | "warning" | "danger",
  string
> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  info: "bg-teal-50 text-teal-800 border-teal-200",
  success: "bg-green-50 text-green-700 border-green-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-red-50 text-red-700 border-red-200",
};

export function StatusBadge({ status }: { status: DealStatus }) {
  const meta = DEAL_STATUS_META[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASSES[meta.tone]}`}
    >
      {meta.label}
    </span>
  );
}
