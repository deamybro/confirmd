import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NewDealClient } from "./new-deal-client";

export const dynamic = "force-dynamic";

export default async function NewDealPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login?setup=missing");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/new");
  }

  const [{ data: profile }, { count }] = await Promise.all([
    supabase
      .from("profiles")
      .select("business_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("catalog_items")
      .select("id", { count: "exact", head: true })
      .eq("seller_id", user.id),
  ]);

  return (
    <AppShell
      businessName={profile?.business_name}
      userEmail={user.email}
      activeNav="new"
      wide
    >
      <NewDealClient catalogCount={count ?? 0} />
    </AppShell>
  );
}
