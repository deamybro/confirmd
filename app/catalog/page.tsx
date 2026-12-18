import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CatalogClient } from "./catalog-client";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login?setup=missing");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/catalog");
  }

  const [{ data: profile }, { data: items }] = await Promise.all([
    supabase
      .from("profiles")
      .select("business_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("catalog_items")
      .select("id, name, price_kobo")
      .eq("seller_id", user.id)
      .order("name", { ascending: true }),
  ]);

  return (
    <AppShell
      businessName={profile?.business_name}
      userEmail={user.email}
      activeNav="catalog"
    >
      <CatalogClient initialItems={items ?? []} />
    </AppShell>
  );
}
