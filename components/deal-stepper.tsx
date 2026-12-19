import { Check, AlertTriangle, Clock } from "lucide-react";
import type { DealStatus } from "@/lib/types/database";

const STEPS = [
  { key: "created", label: "Deal" },
  { key: "terms", label: "Terms" },
  { key: "payment", label: "Proof" },
  { key: "verified", label: "Verified" },
  { key: "delivered", label: "Delivered" },
] as const;

function getStepState(status: DealStatus): {
  activeIndex: number;
  issueAtProof: "warning" | "danger" | null;
} {
  switch (status) {
    case "DEAL_CREATED":
      return { activeIndex: 0, issueAtProof: null };
    case "TERMS_CONFIRMED":
      return { activeIndex: 1, issueAtProof: null };
    case "PAYMENT_REPORTED":
      return { activeIndex: 2, issueAtProof: null };
    case "PAYMENT_NOT_FOUND":
      return { activeIndex: 2, issueAtProof: "warning" };
    case "PAYMENT_SUSPICIOUS":
      return { activeIndex: 2, issueAtProof: "danger" };
    case "PAYMENT_VERIFIED":
      return { activeIndex: 3, issueAtProof: null };
    case "DISPATCHED":
      return { activeIndex: 3, issueAtProof: null };
    case "DELIVERED":
      return { activeIndex: 4, issueAtProof: null };
  }
}

export function DealStepper({
  status,
  variant = "light",
}: {
  status: DealStatus;
  variant?: "light" | "dark";
}) {
  const { activeIndex, issueAtProof } = getStepState(status);
  const isDark = variant === "dark";

  return (
    <nav aria-label="Deal progress" className="w-full">
      <ol className="flex items-start justify-between gap-1">
        {STEPS.map((step, index) => {
          const completed =
            index < activeIndex ||
            (status === "DELIVERED" && index === 4);
          const isCurrent =
            index === activeIndex && status !== "DELIVERED";
          const hasDanger = isCurrent && issueAtProof === "danger";
          const hasWarning = isCurrent && issueAtProof === "warning";

          const connectorDone = index < activeIndex;

          let circleClass = "";
          if (hasDanger) {
            circleClass = isDark
              ? "bg-rose-500 text-white ring-4 ring-rose-400/30"
              : "bg-rose-600 text-white ring-4 ring-rose-100";
          } else if (hasWarning) {
            circleClass = isDark
              ? "bg-amber-400 text-amber-950 ring-4 ring-amber-300/30"
              : "bg-amber-500 text-white ring-4 ring-amber-100";
          } else if (completed) {
            circleClass = isDark
              ? "bg-[#10E59B] text-[#0A1222]"
              : "bg-[var(--accent)] text-white";
          } else if (isCurrent) {
            circleClass = isDark
              ? "bg-white text-[#0A1222] ring-4 ring-[#10E59B]/25"
              : "bg-white text-[var(--accent)] border-2 border-[var(--accent)] ring-4 ring-[var(--accent-soft)]";
          } else {
            circleClass = isDark
              ? "bg-white/8 text-slate-300/55 border border-white/15"
              : "bg-slate-100 text-slate-400 border border-slate-200";
          }

          return (
            <li
              key={step.key}
              className="relative flex min-w-0 flex-1 flex-col items-center"
            >
              {index < STEPS.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={`absolute left-[calc(50%+14px)] right-[calc(-50%+14px)] top-3.5 h-[2px] rounded-full ${
                    connectorDone
                      ? isDark
                        ? "bg-[#10E59B]"
                        : "bg-[var(--accent)]"
                      : isDark
                        ? "bg-white/15"
                        : "bg-slate-200"
                  }`}
                />
              ) : null}

              <span
                className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold transition-all ${circleClass}`}
              >
                {hasDanger ? (
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : hasWarning ? (
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : completed ? (
                  <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>

              <span
                className={`mt-1.5 truncate text-[10px] font-medium tracking-tight ${
                  hasDanger
                    ? isDark
                      ? "text-red-200"
                      : "text-red-700"
                    : hasWarning
                      ? isDark
                        ? "text-amber-200"
                        : "text-amber-700"
                      : completed || isCurrent
                        ? isDark
                          ? "text-white"
                          : "text-slate-900"
                        : isDark
                          ? "text-white/45"
                          : "text-slate-400"
                }`}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
