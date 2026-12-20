import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getAppBaseUrl, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DashboardClient } from "./dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login?setup=missing");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, { data: deals }] = await Promise.all([
    supabase
      .from("profiles")
      .select("business_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("deals")
      .select(
        "id, public_token, buyer_name, status, total_kobo, delivery_location, created_at",
      )
      .eq("seller_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <AppShell
      businessName={profile?.business_name}
      userEmail={user.email}
      activeNav="deals"
      wide
    >
      <DashboardClient deals={deals ?? []} appBaseUrl={getAppBaseUrl()} />
    </AppShell>
  );
}
