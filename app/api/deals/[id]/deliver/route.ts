import { NextResponse, type NextRequest } from "next/server";
import { InvalidTransitionError } from "@/lib/ledger";
import { appendEvent } from "@/lib/ledger/service";
import { requireSellerApi } from "@/lib/supabase/require-seller";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { data: deal } = await auth.supabase
    .from("deals")
    .select("id")
    .eq("id", id)
    .eq("seller_id", auth.user.id)
    .maybeSingle();

  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  let note: string | null = null;
  try {
    const raw = await request.text();
    if (raw.trim()) {
      const json = JSON.parse(raw) as { note?: unknown };
      if (typeof json.note === "string" && json.note.trim()) {
        note = json.note.trim().slice(0, 300);
      }
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const event = await appendEvent(deal.id, "DELIVERED", "seller", {
      manual_seller_confirmation: true,
      note,
    });
    return NextResponse.json({ status: "DELIVERED", event });
  } catch (err) {
    if (err instanceof InvalidTransitionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not mark delivered." },
      { status: 500 },
    );
  }
}
