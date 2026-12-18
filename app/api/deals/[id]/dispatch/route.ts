import { NextResponse, type NextRequest } from "next/server";
import { dispatchOverrideSchema } from "@/lib/deals/schemas";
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
    .select("id, status")
    .eq("id", id)
    .eq("seller_id", auth.user.id)
    .maybeSingle();

  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  let body: { override?: boolean; reason?: string; note?: string } = {};
  try {
    const raw = await request.text();
    if (raw.trim()) {
      body = JSON.parse(raw) as typeof body;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    if (body.override) {
      const parsed = dispatchOverrideSchema.safeParse({ reason: body.reason });
      if (!parsed.success) {
        return NextResponse.json(
          {
            error:
              parsed.error.issues[0]?.message ??
              "Override reason is required.",
          },
          { status: 400 },
        );
      }

      const event = await appendEvent(deal.id, "DISPATCH_OVERRIDE", "seller", {
        reason: parsed.data.reason,
        previous_status: deal.status,
        note: typeof body.note === "string" ? body.note.trim().slice(0, 300) : null,
      });

      return NextResponse.json({ status: "DISPATCHED", event });
    }

    const event = await appendEvent(deal.id, "DISPATCHED", "seller", {
      note: typeof body.note === "string" ? body.note.trim().slice(0, 300) : null,
    });

    return NextResponse.json({ status: "DISPATCHED", event });
  } catch (err) {
    if (err instanceof InvalidTransitionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not dispatch deal." },
      { status: 500 },
    );
  }
}
