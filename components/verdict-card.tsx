import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
} from "lucide-react";
import type { VerificationResult } from "@/lib/verification";

const FIELD_LABELS: Record<string, string> = {
  alert: "Bank alert",
  amount: "Amount",
  deal_total: "Deal total",
  sender_name: "Sender name",
  reference: "Reference",
  timestamp: "Timestamp",
  currency: "Currency",
  direction: "Alert type",
  duplicate: "Duplicate check",
};

export function VerdictCard({ result }: { result: VerificationResult }) {
  const palette =
    result.verdict === "VERIFIED"
      ? {
          shell: "border-green-200 bg-green-50/70",
          iconBg: "bg-green-100 text-green-700",
          title: "text-green-900",
          label: "Verified",
          summary:
            "Matching credit alert found with exact deal amount and no hard mismatches.",
          icon: <CheckCircle2 className="h-7 w-7" aria-hidden="true" />,
        }
      : result.verdict === "NOT_FOUND_YET"
        ? {
            shell: "border-amber-200 bg-amber-50/70",
            iconBg: "bg-amber-100 text-amber-700",
            title: "text-amber-900",
            label: "Not found yet",
            summary:
              "Bank alerts can be delayed. Wait a moment or check your bank app directly before pasting again.",
            icon: <Clock className="h-7 w-7" aria-hidden="true" />,
          }
        : {
            shell: "border-red-200 bg-red-50/70",
            iconBg: "bg-red-100 text-red-700",
            title: "text-red-900",
            label: "Suspicious",
            summary:
              "One or more hard mismatches or reuse signals were detected. Do not release goods yet.",
            icon: <AlertTriangle className="h-7 w-7" aria-hidden="true" />,
          };

  return (
    <section
      aria-live="polite"
      className={`rounded-2xl border p-4 sm:p-5 ${palette.shell}`}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${palette.iconBg}`}
        >
          {palette.icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
            Payment verdict
          </p>
          <h3 className={`text-2xl font-semibold tracking-tight ${palette.title}`}>
            {palette.label}
          </h3>
          <p className="mt-1 text-sm text-slate-700">{palette.summary}</p>
        </div>
      </div>

      <ul className="mt-4 space-y-2">
        {result.reasons.map((reason, idx) => {
          const dotClass =
            reason.severity === "ok"
              ? "border-green-200 bg-white text-green-800"
              : reason.severity === "mismatch"
                ? "border-red-200 bg-white text-red-800"
                : reason.severity === "warning"
                  ? "border-amber-200 bg-white text-amber-900"
                  : "border-slate-200 bg-white/80 text-slate-700";

          const pillClass =
            reason.severity === "ok"
              ? "bg-green-100 text-green-800"
              : reason.severity === "mismatch"
                ? "bg-red-100 text-red-800"
                : reason.severity === "warning"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-100 text-slate-600";

          return (
            <li
              key={`${reason.code}-${idx}`}
              className={`rounded-xl border px-3 py-2.5 text-sm ${dotClass}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${pillClass}`}
                >
                  {FIELD_LABELS[reason.field] ?? reason.field}
                </span>
                <span className="leading-snug">{reason.message}</span>
              </div>
            </li>
          );
        })}
      </ul>

      {result.extraSignals.length > 0 ? (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white/80 p-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Info className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Extra signals (informational only — never trigger Suspicious alone)
          </div>
          <ul className="space-y-1 text-xs text-slate-600">
            {result.extraSignals.map((signal, idx) => (
              <li key={`${signal.code}-${idx}`} className="flex items-start gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                <span>{signal.message}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-300/70 bg-white/90 px-3 py-2.5 text-xs font-medium text-slate-800">
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <p>{result.disclaimer}</p>
      </div>
    </section>
  );
}
