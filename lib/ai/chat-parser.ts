import { z } from "zod";
import { callAiJsonWithRetry, type AiProviderName } from "./provider";

export const parsedChatItemSchema = z.object({
  name: z.string().trim().min(1),
  qty: z.number().int().positive(),
  unit_price_kobo: z.number().int().positive().safe().nullable(),
});

export const parsedChatResultSchema = z.object({
  items: z.array(parsedChatItemSchema),
  delivery_fee_kobo: z.number().int().min(0).safe().nullable(),
  delivery_location: z.string().trim().nullable(),
  notes: z.string().trim(),
  ambiguities: z.array(z.string().trim()),
});

export type ParsedChatResult = z.infer<typeof parsedChatResultSchema>;

export type CatalogItemForAi = {
  name: string;
  price_kobo: number;
};

const CHAT_PARSER_SYSTEM_PROMPT = `You extract structured sales deal drafts from messy Nigerian WhatsApp/Instagram customer chats.

You understand Nigerian English and Pidgin expressions including:
- "how much for", "abeg", "boss", "oya", "send account", "waybill", "dispatch"
- Shorthand money: "2k" = ₦2,000 (200000 kobo), "15.5k" = ₦15,500 (1550000 kobo), "N5k" = 500000 kobo
- All returned prices MUST be integer kobo (1 Naira = 100 kobo).

Return ONLY a valid JSON object matching this exact schema (no markdown, no explanation):
{
  "items": [{ "name": string, "qty": integer >= 1, "unit_price_kobo": integer > 0 | null }],
  "delivery_fee_kobo": integer >= 0 | null,
  "delivery_location": string | null,
  "notes": string,
  "ambiguities": string[]
}

Strict rules:
- Use the seller's catalog prices ONLY when an item clearly matches a catalog item (use exact unit_price_kobo from the catalog).
- Otherwise use prices explicitly stated in the chat text.
- If an item's price or delivery fee is NOT in the catalog or text, set it to null and add a short clear question to "ambiguities" (NEVER silently guess prices!).
- If quantity is unclear, default qty to 1 ONLY while adding a clarifying question to "ambiguities".
- If delivery location is mentioned (e.g. "Awka", "Lekki Phase 1", "Wuse II"), capture it cleanly.
- Keep "notes" concise for any extra preferences (color, size, pickup/waybill notes).`;

export async function parseCustomerChat(params: {
  chatText: string;
  catalog: ReadonlyArray<CatalogItemForAi>;
}): Promise<
  | { ok: true; draft: ParsedChatResult; provider: AiProviderName }
  | { ok: false; error: string }
> {
  const catalogSummary =
    params.catalog.length > 0
      ? params.catalog
          .map(
            (item) =>
              `- ${item.name}: ${item.price_kobo} kobo (₦${(item.price_kobo / 100).toLocaleString("en-NG")})`,
          )
          .join("\n")
      : "(Seller catalog is empty.)";

  const userText = `Seller catalog:\n${catalogSummary}\n\nCustomer chat:\n${params.chatText.trim()}`;

  try {
    const result = await callAiJsonWithRetry<ParsedChatResult>({
      options: {
        systemPrompt: CHAT_PARSER_SYSTEM_PROMPT,
        userText,
        maxTokens: 900,
      },
      parseAndValidate: (raw) => parsedChatResultSchema.parse(raw),
    });

    return { ok: true, draft: result.data, provider: result.provider };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Could not parse chat automatically. Fill in the deal fields manually.",
    };
  }
}
