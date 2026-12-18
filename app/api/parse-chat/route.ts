import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseCustomerChat } from "@/lib/ai/chat-parser";
import { requireSellerApi } from "@/lib/supabase/require-seller";

const parseChatInputSchema = z.object({
  chat_text: z.string().trim().min(2, "Paste a customer message first.").max(6000),
});

export async function POST(request: NextRequest) {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = parseChatInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid chat text." },
      { status: 400 },
    );
  }

  const { data: catalogItems } = await auth.supabase
    .from("catalog_items")
    .select("name, price_kobo")
    .eq("seller_id", auth.user.id)
    .order("name", { ascending: true });

  const result = await parseCustomerChat({
    chatText: parsed.data.chat_text,
    catalog: catalogItems ?? [],
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        fallback: "manual",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({
    draft: result.draft,
    provider: result.provider,
    catalogCount: catalogItems?.length ?? 0,
  });
}
