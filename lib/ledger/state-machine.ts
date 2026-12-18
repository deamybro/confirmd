import type { DealStatus, EventActor, Json } from "@/lib/types/database";

export const DEAL_EVENT_TYPES = [
  "DEAL_CREATED",
  "TERMS_CONFIRMED",
  "PAYMENT_REPORTED",
  "PAYMENT_VERIFIED",
  "PAYMENT_NOT_FOUND",
  "PAYMENT_SUSPICIOUS",
  "DISPATCHED",
  "DISPATCH_OVERRIDE",
  "DELIVERED",
] as const;

export type DealEventType = (typeof DEAL_EVENT_TYPES)[number];

type TransitionRule = {
  from: ReadonlyArray<DealStatus | null>;
  allowedActors: ReadonlyArray<EventActor>;
  to: DealStatus;
  requiresReason?: boolean;
};

const TRANSITION_RULES: Record<DealEventType, TransitionRule> = {
  DEAL_CREATED: {
    from: [null],
    allowedActors: ["seller"],
    to: "DEAL_CREATED",
  },
  TERMS_CONFIRMED: {
    from: ["DEAL_CREATED"],
    allowedActors: ["buyer"],
    to: "TERMS_CONFIRMED",
  },
  PAYMENT_REPORTED: {
    from: [
      "TERMS_CONFIRMED",
      "PAYMENT_REPORTED",
      "PAYMENT_NOT_FOUND",
      "PAYMENT_SUSPICIOUS",
    ],
    allowedActors: ["buyer"],
    to: "PAYMENT_REPORTED",
  },
  PAYMENT_VERIFIED: {
    from: [
      "TERMS_CONFIRMED",
      "PAYMENT_REPORTED",
      "PAYMENT_NOT_FOUND",
      "PAYMENT_SUSPICIOUS",
    ],
    allowedActors: ["seller", "system"],
    to: "PAYMENT_VERIFIED",
  },
  PAYMENT_NOT_FOUND: {
    from: [
      "TERMS_CONFIRMED",
      "PAYMENT_REPORTED",
      "PAYMENT_NOT_FOUND",
      "PAYMENT_SUSPICIOUS",
    ],
    allowedActors: ["seller", "system"],
    to: "PAYMENT_NOT_FOUND",
  },
  PAYMENT_SUSPICIOUS: {
    from: [
      "TERMS_CONFIRMED",
      "PAYMENT_REPORTED",
      "PAYMENT_NOT_FOUND",
      "PAYMENT_SUSPICIOUS",
    ],
    allowedActors: ["seller", "system"],
    to: "PAYMENT_SUSPICIOUS",
  },
  DISPATCHED: {
    from: ["PAYMENT_VERIFIED"],
    allowedActors: ["seller"],
    to: "DISPATCHED",
  },
  DISPATCH_OVERRIDE: {
    from: [
      "DEAL_CREATED",
      "TERMS_CONFIRMED",
      "PAYMENT_REPORTED",
      "PAYMENT_NOT_FOUND",
      "PAYMENT_SUSPICIOUS",
    ],
    allowedActors: ["seller"],
    to: "DISPATCHED",
    requiresReason: true,
  },
  DELIVERED: {
    from: ["DISPATCHED"],
    allowedActors: ["buyer", "seller"],
    to: "DELIVERED",
  },
};

export class InvalidTransitionError extends Error {
  readonly code: "UNKNOWN_EVENT" | "INVALID_ACTOR" | "INVALID_STATE" | "MISSING_REASON";
  readonly fromStatus: DealStatus | null;
  readonly eventType: string;
  readonly actor: EventActor;

  constructor(params: {
    code: "UNKNOWN_EVENT" | "INVALID_ACTOR" | "INVALID_STATE" | "MISSING_REASON";
    fromStatus: DealStatus | null;
    eventType: string;
    actor: EventActor;
    message: string;
  }) {
    super(params.message);
    this.name = "InvalidTransitionError";
    this.code = params.code;
    this.fromStatus = params.fromStatus;
    this.eventType = params.eventType;
    this.actor = params.actor;
  }
}

export function isDealEventType(value: string): value is DealEventType {
  return (DEAL_EVENT_TYPES as readonly string[]).includes(value);
}

/**
 * Validates whether `actor` may trigger `eventType` from `currentStatus`.
 * Returns the resulting DealStatus or throws InvalidTransitionError.
 */
export function resolveTransition(
  currentStatus: DealStatus | null,
  eventType: DealEventType,
  actor: EventActor,
  payload: Record<string, Json | undefined> = {},
): { nextStatus: DealStatus } {
  const rule = TRANSITION_RULES[eventType];
  if (!rule) {
    throw new InvalidTransitionError({
      code: "UNKNOWN_EVENT",
      fromStatus: currentStatus,
      eventType,
      actor,
      message: `Unknown deal event type "${eventType}".`,
    });
  }

  if (!rule.allowedActors.includes(actor)) {
    throw new InvalidTransitionError({
      code: "INVALID_ACTOR",
      fromStatus: currentStatus,
      eventType,
      actor,
      message: `Actor "${actor}" is not permitted to record "${eventType}".`,
    });
  }

  if (!rule.from.includes(currentStatus)) {
    const hint =
      eventType === "DISPATCHED" &&
      currentStatus !== "DELIVERED" &&
      currentStatus !== "DISPATCHED"
        ? " Verify payment first or use an explicit Dispatch anyway override (logged)."
        : "";
    throw new InvalidTransitionError({
      code: "INVALID_STATE",
      fromStatus: currentStatus,
      eventType,
      actor,
      message: `Cannot record "${eventType}" from status "${currentStatus ?? "NONE"}".${hint}`,
    });
  }

  if (rule.requiresReason) {
    const reason = payload.reason;
    if (typeof reason !== "string" || reason.trim().length < 3) {
      throw new InvalidTransitionError({
        code: "MISSING_REASON",
        fromStatus: currentStatus,
        eventType,
        actor,
        message: "DISPATCH_OVERRIDE requires a logged reason of at least 3 characters.",
      });
    }
  }

  return { nextStatus: rule.to };
}
