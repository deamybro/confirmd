import { NextResponse } from "next/server";
import { detectConfiguredAiProvider } from "@/lib/ai/provider";
import { isSupabaseConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "confirmd",
    supabaseConfigured: isSupabaseConfigured(),
    aiProvider: detectConfiguredAiProvider(),
  });
}
