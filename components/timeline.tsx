import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FilePlus2,
  Handshake,
  PackageCheck,
  Truck,
  Upload,
} from "lucide-react";
import { formatShortDateTime } from "@/lib/format";
import type { EventActor, Json } from "@/lib/types/database";

export type TimelineEventItem = {
  seq: number;
  type: string;
  actor: EventActor;
  created_at: string;
  hash?: string;
  payload?: Record<string, Json | undefined>;
};

const EVENT_LABELS: Record<string, string> = {
  DEAL_CREATED: "Deal created",
  TERMS_CONFIRMED: "Buyer confirmed terms",
  PAYMENT_REPORTED: "Transfer screenshot uploaded",
  PAYMENT_VERIFIED: "Payment verified",
  PAYMENT_NOT_FOUND: "Bank alert not found yet",
  PAYMENT_SUSPICIOUS: "Payment flagged suspicious",
  DISPATCHED: "Order dispatched",
  DISPATCH_OVERRIDE: "Dispatched without verification (override)",
  DELIVERED: "Order delivered",
};

function renderEventIcon(type: string) {
  switch (type) {
    case "DEAL_CREATED":
      return <FilePlus2 className="h-4 w-4 text-slate-600" aria-hidden="true" />;
    case "TERMS_CONFIRMED":
      return <Handshake className="h-4 w-4 text-teal-700" aria-hidden="true" />;
    case "PAYMENT_REPORTED":
      return <Upload className="h-4 w-4 text-amber-700" aria-hidden="true" />;
    case "PAYMENT_VERIFIED":
      return <CheckCircle2 className="h-4 w-4 text-green-700" aria-hidden="true" />;
    case "PAYMENT_NOT_FOUND":
      return <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />;
    case "PAYMENT_SUSPICIOUS":
      return <AlertTriangle className="h-4 w-4 text-red-700" aria-hidden="true" />;
    case "DISPATCHED":
      return <Truck className="h-4 w-4 text-teal-700" aria-hidden="true" />;
    case "DISPATCH_OVERRIDE":
      return <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />;
    case "DELIVERED":
      return <PackageCheck className="h-4 w-4 text-green-700" aria-hidden="true" />;
    default:
      return <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />;
  }
}

function getEventSubtext(event: TimelineEventItem): string | null {
  const payload = event.payload;
  if (!payload) return null;
  if (event.type === "DISPATCH_OVERRIDE" && typeof payload.reason === "string") {
    return `Reason: ${payload.reason}`;
  }
  if (typeof payload.note === "string" && payload.note.trim()) {
    return payload.note;
  }
  if (
    event.type === "DELIVERED" &&
    payload.manual_seller_confirmation === true
  ) {
    return "Marked delivered manually by seller.";
  }
  return null;
}

export function Timeline({ events }: { events: ReadonlyArray<TimelineEventItem> }) {
  if (events.length === 0) {
    return (
      <p className="text-sm text-[var(--text-muted)]">
        No timeline events recorded yet.
      </p>
    );
  }

  return (
    <ol className="space-y-0">
      {events.map((event, index) => {
        const isLast = index === events.length - 1;
        const subtext = getEventSubtext(event);
        return (
          <li key={`${event.seq}-${event.type}`} className="relative flex gap-3 pb-4 last:pb-0">
            {!isLast ? (
              <span
                aria-hidden="true"
                className="absolute left-4 top-8 h-[calc(100%-1.5rem)] w-px bg-[var(--border)]"
              />
            ) : null}
            <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-white">
              {renderEventIcon(event.type)}
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <p className="text-sm font-medium text-slate-900">
                  {EVENT_LABELS[event.type] ?? event.type}
                </p>
                <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  {event.actor}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                {formatShortDateTime(event.created_at)}
                {event.hash ? (
                  <span className="ml-2 font-mono text-[10px] text-slate-400">
                    #{event.seq} · {event.hash.slice(0, 8)}
                  </span>
                ) : null}
              </p>
              {subtext ? (
                <p className="mt-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                  {subtext}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
