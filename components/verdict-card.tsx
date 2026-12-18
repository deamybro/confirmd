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
          stripe: "bg-emerald-500",
          shell: "border-emerald-200/90 bg-white",
          header: "bg-emerald-50/80 border-b border-emerald-100",
          iconBg: "bg-emerald-600 text-white shadow-sm shadow-emerald-600/25",
          title: "text-emerald-950",
          badge: "bg-emerald-100 text-emerald-800",
          label: "Verified",
          summary:
            "Matching credit alert found with exact deal amount and zero hard mismatches.",
          icon: <CheckCircle2 className="h-6 w-6" aria-hidden="true" />,
        }
      : result.verdict === "NOT_FOUND_YET"
        ? {
            stripe: "bg-amber-500",
            shell: "border-amber-200/90 bg-white",
            header: "bg-amber-50/80 border-b border-amber-100",
            iconBg: "bg-amber-500 text-white shadow-sm shadow-amber-500/25",
            title: "text-amber-950",
            badge: "bg-amber-100 text-amber-800",
            label: "Not found yet",
            summary:
              "Bank alerts can be delayed. Wait a moment or check your bank app before pasting again.",
            icon: <Clock className="h-6 w-6" aria-hidden="true" />,
          }
        : {
            stripe: "bg-red-500",
            shell: "border-red-200/90 bg-white",
            header: "bg-red-50/80 border-b border-red-100",
            iconBg: "bg-red-600 text-white shadow-sm shadow-red-600/25",
            title: "text-red-950",
            badge: "bg-red-100 text-red-800",
            label: "Suspicious",
            summary:
              "Hard mismatch or reuse detected. Hold goods until funds settle in your bank app.",
            icon: <AlertTriangle className="h-6 w-6" aria-hidden="true" />,
          };

  return (
    <section
      aria-live="polite"
      className={`overflow-hidden rounded-2xl border shadow-[0_12px_32px_-16px_rgba(15,23,42,0.18)] ${palette.shell}`}
    >
      <div className={`h-1.5 w-full ${palette.stripe}`} />

      <div className={`flex items-start gap-3.5 p-5 ${palette.header}`}>
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${palette.iconBg}`}
        >
          {palette.icon}
        </div>
        <div className="min-w-0 flex-1">
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${palette.badge}`}
          >
            Payment verdict
          </span>
          <h3 className={`mt-1 text-2xl font-bold tracking-tight ${palette.title}`}>
            {palette.label}
          </h3>
          <p className="mt-1 text-sm leading-snug text-slate-700">
            {palette.summary}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <ul className="space-y-2">
          {result.reasons.map((reason, idx) => {
            const rowClass =
              reason.severity === "ok"
                ? "border-emerald-200/70 bg-emerald-50/40 text-emerald-950"
                : reason.severity === "mismatch"
                  ? "border-red-200 bg-red-50/50 text-red-950"
                  : reason.severity === "warning"
                    ? "border-amber-200 bg-amber-50/50 text-amber-950"
                    : "border-slate-200 bg-slate-50/70 text-slate-700";

            const pillClass =
              reason.severity === "ok"
                ? "bg-emerald-100 text-emerald-800"
                : reason.severity === "mismatch"
                  ? "bg-red-100 text-red-800"
                  : reason.severity === "warning"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-200/80 text-slate-700";

            return (
              <li
                key={`${reason.code}-${idx}`}
                className={`rounded-xl border px-3.5 py-2.5 text-sm ${rowClass}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${pillClass}`}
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
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Info className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Extra signals (informational only — never trigger Suspicious alone)
            </div>
            <ul className="space-y-1 text-xs text-slate-600">
              {result.extraSignals.map((signal, idx) => (
                <li key={`${signal.code}-${idx}`} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                  <span>{signal.message}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs font-medium text-amber-950">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <p>{result.disclaimer}</p>
        </div>
      </div>
    </section>
  );
}
