import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getAppBaseUrl, isSupabaseConfigured } from "@/lib/env";
import { verifyEventChain } from "@/lib/ledger";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  verificationResultSchema,
  type VerificationResult,
} from "@/lib/verification";
import { DealDetailClient } from "./deal-detail-client";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function DealDetailPage({ params }: PageProps) {
  const { id } = await params;

  if (!isSupabaseConfigured()) {
    redirect("/login?setup=missing");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/deal/${id}`);
  }

  const [{ data: profile }, { data: deal }] = await Promise.all([
    supabase
      .from("profiles")
      .select("business_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("deals")
      .select("*")
      .eq("id", id)
      .eq("seller_id", user.id)
      .maybeSingle(),
  ]);

  if (!deal) {
    notFound();
  }

  const [{ data: events }, { data: screenshots }, { data: receipt }] =
    await Promise.all([
      supabase
        .from("deal_events")
        .select("*")
        .eq("deal_id", deal.id)
        .order("seq", { ascending: true }),
      supabase
        .from("screenshots")
        .select("*")
        .eq("deal_id", deal.id)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase
        .from("receipts")
        .select("public_token")
        .eq("deal_id", deal.id)
        .maybeSingle(),
    ]);

  let screenshotUrl: string | null = null;
  const latestShot = screenshots?.[0];
  if (latestShot) {
    const admin = createSupabaseAdminClient();
    const { data: signed } = await admin.storage
      .from("payment-screenshots")
      .createSignedUrl(latestShot.storage_path, 300);
    screenshotUrl = signed?.signedUrl ?? null;
  }

  const chainCheck = verifyEventChain(events ?? []);
  const shareUrl = `${getAppBaseUrl()}/d/${deal.public_token}`;
  const sharePath = `/d/${deal.public_token}`;

  let initialVerdictResult: VerificationResult | null = null;
  for (let i = (events?.length ?? 0) - 1; i >= 0; i -= 1) {
    const ev = events?.[i];
    if (
      ev &&
      (ev.type === "PAYMENT_VERIFIED" ||
        ev.type === "PAYMENT_NOT_FOUND" ||
        ev.type === "PAYMENT_SUSPICIOUS")
    ) {
      const candidate = ev.payload.verdict_result;
      const parsed = verificationResultSchema.safeParse(candidate);
      if (parsed.success) {
        initialVerdictResult = parsed.data;
        break;
      }
    }
  }

  return (
    <AppShell
      businessName={profile?.business_name}
      userEmail={user.email}
      activeNav="deals"
      wide
    >
      <DealDetailClient
        shareUrl={shareUrl}
        sharePath={sharePath}
        initialDeal={{
          id: deal.id,
          buyer_name: deal.buyer_name,
          status: deal.status,
          items: deal.items,
          delivery_fee_kobo: deal.delivery_fee_kobo,
          total_kobo: deal.total_kobo,
          delivery_location: deal.delivery_location,
          notes: deal.notes,
          created_at: deal.created_at,
        }}
        initialEvents={(events ?? []).map((event) => ({
          seq: event.seq,
          type: event.type,
          actor: event.actor,
          created_at: event.created_at,
          hash: event.hash,
          payload: event.payload,
        }))}
        initialChainCheck={chainCheck}
        initialScreenshotUrl={screenshotUrl}
        initialScreenshotExtracted={latestShot?.extracted ?? null}
        initialReceiptToken={receipt?.public_token ?? null}
        initialVerdictResult={initialVerdictResult}
      />
    </AppShell>
  );
}
