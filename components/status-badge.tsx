import { DEAL_STATUS_META } from "@/lib/deals/schemas";
import type { DealStatus } from "@/lib/types/database";

const DARK_TONE_CLASSES: Record<
  "neutral" | "info" | "success" | "warning" | "danger",
  { wrap: string; dot: string }
> = {
  neutral: {
    wrap: "bg-white/8 text-slate-100 border-white/15",
    dot: "bg-slate-300",
  },
  info: {
    wrap: "bg-sky-400/14 text-sky-200 border-sky-400/30",
    dot: "bg-sky-300",
  },
  success: {
    wrap: "bg-[#10E59B]/15 text-[#9FFBD7] border-[#10E59B]/35",
    dot: "bg-[#34F5B0]",
  },
  warning: {
    wrap: "bg-amber-400/15 text-amber-200 border-amber-400/30",
    dot: "bg-amber-300",
  },
  danger: {
    wrap: "bg-rose-500/20 text-rose-100 border-rose-400/35",
    dot: "bg-rose-400",
  },
};

export function StatusBadge({
  status,
}: {
  status: DealStatus;
  variant?: "light" | "dark";
}) {
  const meta = DEAL_STATUS_META[status];
  const palette = DARK_TONE_CLASSES[meta.tone];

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
