import { NextResponse, type NextRequest } from "next/server";
import { catalogItemInputSchema } from "@/lib/deals/schemas";
import { requireSellerApi } from "@/lib/supabase/require-seller";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = catalogItemInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid catalog item." },
      { status: 400 },
    );
  }

  const { data: item, error } = await auth.supabase
    .from("catalog_items")
    .update({
      name: parsed.data.name,
      price_kobo: parsed.data.price_kobo,
    })
    .eq("id", id)
    .eq("seller_id", auth.user.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!item) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }

  return NextResponse.json({ item });
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.supabase
    .from("catalog_items")
    .delete()
    .eq("id", id)
    .eq("seller_id", auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
