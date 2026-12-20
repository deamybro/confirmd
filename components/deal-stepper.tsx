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
    case "DISPATCHED":
      return { activeIndex: 3, issueAtProof: null };
    case "DELIVERED":
      return { activeIndex: 4, issueAtProof: null };
  }
}

export function DealStepper({
  status,
}: {
  status: DealStatus;
  variant?: "light" | "dark";
}) {
  const { activeIndex, issueAtProof } = getStepState(status);

  return (
    <nav aria-label="Deal progress" className="w-full">
      <ol className="flex items-start justify-between gap-1">
        {STEPS.map((step, index) => {
          const completed =
            index < activeIndex || (status === "DELIVERED" && index === 4);
          const isCurrent = index === activeIndex && status !== "DELIVERED";
          const hasDanger = isCurrent && issueAtProof === "danger";
          const hasWarning = isCurrent && issueAtProof === "warning";
          const connectorDone = index < activeIndex;

          let circleClass = "";
          if (hasDanger) {
            circleClass = "bg-rose-500 text-white ring-4 ring-rose-400/25";
          } else if (hasWarning) {
            circleClass = "bg-amber-400 text-amber-950 ring-4 ring-amber-300/25";
          } else if (completed) {
            circleClass = "bg-[#10E59B] text-[#06131c]";
          } else if (isCurrent) {
            circleClass =
              "bg-white text-[#0A1222] ring-4 ring-[#10E59B]/25";
          } else {
            circleClass = "bg-white/8 text-slate-400 border border-white/14";
          }

          return (
            <li
              key={step.key}
              className="relative flex min-w-0 flex-1 flex-col items-center"
            >
              {index < STEPS.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={`absolute left-[calc(50%+12px)] right-[calc(-50%+12px)] top-3 h-[2px] rounded-full sm:left-[calc(50%+14px)] sm:right-[calc(-50%+14px)] sm:top-3.5 ${
                    connectorDone ? "bg-[#10E59B]" : "bg-white/12"
                  }`}
                />
              ) : null}

              <span
                className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold transition-all sm:h-7 sm:w-7 sm:text-[11px] ${circleClass}`}
              >
                {hasDanger ? (
                  <AlertTriangle className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                ) : hasWarning ? (
                  <Clock className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                ) : completed ? (
                  <Check className="h-3 w-3 stroke-[2.75] sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>

              <span
                className={`mt-1.5 max-w-full truncate text-[9.5px] font-semibold tracking-tight sm:text-[11px] ${
                  hasDanger
                    ? "text-rose-200"
                    : hasWarning
                      ? "text-amber-200"
                      : completed || isCurrent
                        ? "text-white"
                        : "text-slate-400/70"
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
