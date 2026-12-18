import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "confirmd",
    supabaseConfigured: isSupabaseConfigured(),
    anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
  });
}
