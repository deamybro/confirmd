import { NextResponse, type NextRequest } from "next/server";
import { catalogItemInputSchema } from "@/lib/deals/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSellerApi } from "@/lib/supabase/require-seller";

export async function GET() {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("catalog_items")
    .select("*")
    .eq("seller_id", auth.user.id)
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ items: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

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

  const admin = createSupabaseAdminClient();
  await admin
    .from("profiles")
    .upsert({ id: auth.user.id }, { onConflict: "id", ignoreDuplicates: true });

  const { data: item, error } = await auth.supabase
    .from("catalog_items")
    .insert({
      seller_id: auth.user.id,
      name: parsed.data.name,
      price_kobo: parsed.data.price_kobo,
    })
    .select("*")
    .single();

  if (error || !item) {
    return NextResponse.json(
      { error: error?.message ?? "Could not save catalog item." },
      { status: 500 },
    );
  }

  return NextResponse.json({ item }, { status: 201 });
}
