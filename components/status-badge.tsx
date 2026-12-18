import { DEAL_STATUS_META } from "@/lib/deals/schemas";
import type { DealStatus } from "@/lib/types/database";

const TONE_CLASSES: Record<
  "neutral" | "info" | "success" | "warning" | "danger",
  { wrap: string; dot: string }
> = {
  neutral: {
    wrap: "bg-slate-100 text-slate-700 border-slate-200/80",
    dot: "bg-slate-400",
  },
  info: {
    wrap: "bg-teal-50 text-teal-800 border-teal-200/80",
    dot: "bg-teal-600",
  },
  success: {
    wrap: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
    dot: "bg-emerald-500",
  },
  warning: {
    wrap: "bg-amber-50 text-amber-800 border-amber-200/80",
    dot: "bg-amber-500",
  },
  danger: {
    wrap: "bg-red-50 text-red-700 border-red-200/80",
    dot: "bg-red-500",
  },
};

const DARK_TONE_CLASSES: Record<
  "neutral" | "info" | "success" | "warning" | "danger",
  { wrap: string; dot: string }
> = {
  neutral: {
    wrap: "bg-white/10 text-white border-white/20",
    dot: "bg-slate-300",
  },
  info: {
    wrap: "bg-teal-400/15 text-teal-100 border-teal-300/30",
    dot: "bg-teal-300",
  },
  success: {
    wrap: "bg-emerald-400/20 text-emerald-100 border-emerald-300/35",
    dot: "bg-emerald-300",
  },
  warning: {
    wrap: "bg-amber-400/20 text-amber-100 border-amber-300/35",
    dot: "bg-amber-300",
  },
  danger: {
    wrap: "bg-red-500/25 text-red-50 border-red-300/40",
    dot: "bg-red-300",
  },
};

export function StatusBadge({
  status,
  variant = "light",
}: {
  status: DealStatus;
  variant?: "light" | "dark";
}) {
  const meta = DEAL_STATUS_META[status];
  const palette =
    variant === "dark" ? DARK_TONE_CLASSES[meta.tone] : TONE_CLASSES[meta.tone];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${palette.wrap}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${palette.dot}`}
      />
      {meta.label}
    </span>
  );
}
