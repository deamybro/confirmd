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
  PAYMENT_REPORTED: "Screenshot uploaded",
  PAYMENT_VERIFIED: "Payment verified",
  PAYMENT_NOT_FOUND: "Alert not found yet",
  PAYMENT_SUSPICIOUS: "Flagged suspicious",
  DISPATCHED: "Order dispatched",
  DISPATCH_OVERRIDE: "Dispatch override (logged)",
  DELIVERED: "Order delivered",
};

function getEventNode(type: string): { icon: React.ReactNode; ring: string } {
  switch (type) {
    case "DEAL_CREATED":
      return {
        icon: <FilePlus2 className="h-3.5 w-3.5 text-slate-200" aria-hidden="true" />,
        ring: "border-white/15 bg-white/6",
      };
    case "TERMS_CONFIRMED":
      return {
        icon: <Handshake className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />,
        ring: "border-sky-400/30 bg-sky-400/12",
      };
    case "PAYMENT_REPORTED":
      return {
        icon: <Upload className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />,
        ring: "border-amber-400/30 bg-amber-400/12",
      };
    case "PAYMENT_VERIFIED":
      return {
        icon: <CheckCircle2 className="h-3.5 w-3.5 text-[#34F5B0]" aria-hidden="true" />,
        ring: "border-[#10E59B]/35 bg-[#10E59B]/14",
      };
    case "PAYMENT_NOT_FOUND":
      return {
        icon: <Clock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />,
        ring: "border-amber-400/30 bg-amber-400/12",
      };
    case "PAYMENT_SUSPICIOUS":
      return {
        icon: <AlertTriangle className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />,
        ring: "border-rose-400/35 bg-rose-500/18",
      };
    case "DISPATCHED":
      return {
        icon: <Truck className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />,
        ring: "border-sky-400/30 bg-sky-400/12",
      };
    case "DISPATCH_OVERRIDE":
      return {
        icon: <AlertTriangle className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />,
        ring: "border-amber-400/40 bg-amber-500/20",
      };
    case "DELIVERED":
      return {
        icon: <PackageCheck className="h-3.5 w-3.5 text-[#34F5B0]" aria-hidden="true" />,
        ring: "border-[#10E59B]/35 bg-[#10E59B]/14",
      };
    default:
      return {
        icon: <Clock className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />,
        ring: "border-white/15 bg-white/6",
      };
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
        const node = getEventNode(event.type);

        return (
          <li
            key={`${event.seq}-${event.type}`}
            className="relative flex gap-3 pb-4 last:pb-0"
          >
            {!isLast ? (
              <span
                aria-hidden="true"
                className="absolute left-[15px] top-8 h-[calc(100%-1.5rem)] w-[2px] rounded-full bg-white/10"
              />
            ) : null}
            <div
              className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${node.ring}`}
            >
              {node.icon}
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <p className="text-sm font-semibold tracking-tight text-slate-50">
                  {EVENT_LABELS[event.type] ?? event.type}
                </p>
                <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                  {event.actor}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                <span>{formatShortDateTime(event.created_at)}</span>
                {event.hash ? (
                  <span className="rounded border border-white/8 bg-[#14223a] px-1.5 py-0.5 font-mono text-[10px] text-[#9FFBD7]/80">
                    #{event.seq} · {event.hash.slice(0, 8)}
                  </span>
                ) : null}
              </div>
              {subtext ? (
                <p className="mt-1.5 rounded-lg border border-white/8 bg-[#14223a]/80 px-2.5 py-1.5 text-xs text-slate-200">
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
