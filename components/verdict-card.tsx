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
          stripe: "bg-[#10E59B]",
          shell: "border-[#10E59B]/30 bg-[#0d1626]",
          header: "bg-[#10E59B]/10 border-b border-[#10E59B]/20",
          iconBg: "bg-[#10E59B] text-[#06131c] shadow-lg shadow-[#10E59B]/25",
          title: "text-[#9FFBD7]",
          badge: "bg-[#10E59B]/18 text-[#9FFBD7]",
          label: "Verified",
          summary:
            "Matching credit alert found with exact deal amount and zero hard mismatches.",
          icon: <CheckCircle2 className="h-6 w-6" aria-hidden="true" />,
        }
      : result.verdict === "NOT_FOUND_YET"
        ? {
            stripe: "bg-amber-400",
            shell: "border-amber-400/30 bg-[#0d1626]",
            header: "bg-amber-400/10 border-b border-amber-400/20",
            iconBg: "bg-amber-400 text-amber-950 shadow-lg shadow-amber-400/20",
            title: "text-amber-200",
            badge: "bg-amber-400/18 text-amber-200",
            label: "Not found yet",
            summary:
              "Bank alerts can be delayed. Wait a moment or check your bank app before pasting again.",
            icon: <Clock className="h-6 w-6" aria-hidden="true" />,
          }
        : {
            stripe: "bg-rose-500",
            shell: "border-rose-400/35 bg-[#0d1626]",
            header: "bg-rose-500/12 border-b border-rose-400/22",
            iconBg: "bg-rose-500 text-white shadow-lg shadow-rose-500/25",
            title: "text-rose-100",
            badge: "bg-rose-500/22 text-rose-100",
            label: "Suspicious",
            summary:
              "Hard mismatch or reuse detected. Hold goods until funds settle in your bank app.",
            icon: <AlertTriangle className="h-6 w-6" aria-hidden="true" />,
          };

  return (
    <section
      aria-live="polite"
      className={`overflow-hidden rounded-3xl border shadow-[0_20px_48px_-20px_rgba(0,0,0,0.8)] ${palette.shell}`}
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
          <p className="mt-1 text-sm leading-snug text-slate-200">
            {palette.summary}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <ul className="space-y-2">
          {result.reasons.map((reason, idx) => {
            const rowClass =
              reason.severity === "ok"
                ? "border-[#10E59B]/22 bg-[#10E59B]/8 text-emerald-50"
                : reason.severity === "mismatch"
                  ? "border-rose-400/28 bg-rose-500/12 text-rose-50"
                  : reason.severity === "warning"
                    ? "border-amber-400/25 bg-amber-400/10 text-amber-50"
                    : "border-white/10 bg-[#14223a]/70 text-slate-200";

            const pillClass =
              reason.severity === "ok"
                ? "bg-[#10E59B]/20 text-[#9FFBD7]"
                : reason.severity === "mismatch"
                  ? "bg-rose-500/25 text-rose-100"
                  : reason.severity === "warning"
                    ? "bg-amber-400/22 text-amber-200"
                    : "bg-white/10 text-slate-300";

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
          <div className="rounded-xl border border-white/10 bg-[#14223a]/70 p-3.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Info className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Extra signals (informational only — never trigger Suspicious alone)
            </div>
            <ul className="space-y-1 text-xs text-slate-300">
              {result.extraSignals.map((signal, idx) => (
                <li key={`${signal.code}-${idx}`} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                  <span>{signal.message}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3.5 py-2.5 text-xs font-medium text-amber-100">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
            aria-hidden="true"
          />
          <p>{result.disclaimer}</p>
        </div>
      </div>
    </section>
  );
}
