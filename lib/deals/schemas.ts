import { z } from "zod";
import type { DealItem, DealStatus } from "@/lib/types/database";

export const dealItemSchema = z.object({
  name: z.string().trim().min(1, "Item name is required").max(120),
  qty: z.number().int().positive("Quantity must be at least 1").max(10000),
  unit_price_kobo: z
    .number()
    .int()
    .positive("Unit price must be greater than ₦0")
    .safe(),
});

export const createDealSchema = z.object({
  buyer_name: z.string().trim().max(100).default(""),
  items: z.array(dealItemSchema).min(1, "Add at least one item"),
  delivery_fee_kobo: z.number().int().min(0).safe().default(0),
  delivery_location: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type CreateDealInput = z.infer<typeof createDealSchema>;

export const dispatchOverrideSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Enter a short reason for dispatching without verification")
    .max(500),
});

export const catalogItemInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  price_kobo: z
    .number()
    .int()
    .positive("Price must be greater than ₦0")
    .safe(),
});

export function computeDealTotalKobo(
  items: ReadonlyArray<DealItem>,
  deliveryFeeKobo: number,
): number {
  let subtotal = 0;
  for (const item of items) {
    subtotal += item.qty * item.unit_price_kobo;
  }
  const total = subtotal + deliveryFeeKobo;
  if (!Number.isSafeInteger(total) || total <= 0) {
    throw new Error("Deal total must be a positive safe integer in kobo.");
  }
  return total;
}

export const DEAL_STATUS_META: Record<
  DealStatus,
  { label: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }
> = {
  DEAL_CREATED: { label: "Awaiting confirmation", tone: "neutral" },
  TERMS_CONFIRMED: { label: "Terms confirmed", tone: "info" },
  PAYMENT_REPORTED: { label: "Payment reported", tone: "warning" },
  PAYMENT_VERIFIED: { label: "Verified", tone: "success" },
  PAYMENT_NOT_FOUND: { label: "Alert not found yet", tone: "warning" },
  PAYMENT_SUSPICIOUS: { label: "Suspicious", tone: "danger" },
  DISPATCHED: { label: "Dispatched", tone: "info" },
  DELIVERED: { label: "Delivered", tone: "success" },
};

export const UNPAID_STATUSES: ReadonlySet<DealStatus> = new Set([
  "DEAL_CREATED",
  "TERMS_CONFIRMED",
  "PAYMENT_REPORTED",
  "PAYMENT_NOT_FOUND",
  "PAYMENT_SUSPICIOUS",
]);

export const ACTIVE_STATUSES: ReadonlySet<DealStatus> = new Set([
  "DEAL_CREATED",
  "TERMS_CONFIRMED",
  "PAYMENT_REPORTED",
  "PAYMENT_VERIFIED",
  "PAYMENT_NOT_FOUND",
  "PAYMENT_SUSPICIOUS",
  "DISPATCHED",
]);

export const COMPLETED_STATUSES: ReadonlySet<DealStatus> = new Set([
  "DELIVERED",
]);
