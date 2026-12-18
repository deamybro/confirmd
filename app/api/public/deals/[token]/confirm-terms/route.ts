import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { InvalidTransitionError } from "@/lib/ledger";
import { appendEvent } from "@/lib/ledger/service";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { isValidPublicTokenFormat } from "@/lib/security/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const ip = getClientIp(request);
  const rl = checkRateLimit({
    key: `pub-confirm-terms:${ip}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured yet." },
      { status: 503 },
    );
  }

  const { token } = await context.params;
  if (!isValidPublicTokenFormat(token)) {
    return NextResponse.json({ error: "Invalid deal link." }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  const { data: deal } = await admin
    .from("deals")
    .select("id, status")
    .eq("public_token", token)
    .maybeSingle();

  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  try {
    const event = await appendEvent(deal.id, "TERMS_CONFIRMED", "buyer", {
      confirmed_via: "public_link",
    });
    return NextResponse.json({ status: "TERMS_CONFIRMED", event });
  } catch (err) {
    if (err instanceof InvalidTransitionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Could not confirm terms." },
      { status: 500 },
    );
  }
}
