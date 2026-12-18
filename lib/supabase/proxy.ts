import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseEnv, isSupabaseConfigured } from "@/lib/env";
import type { Database } from "@/lib/types/database";

const PUBLIC_PAGE_PREFIXES = ["/login", "/auth", "/d/", "/r/"];
const PUBLIC_API_PREFIXES = ["/api/health", "/api/public/"];

function isPublicPage(pathname: string): boolean {
  if (pathname === "/d" || pathname === "/r") return true;
  return PUBLIC_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function updateSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPublicApi(pathname)) {
    return NextResponse.next({ request });
  }

  // Without env vars (e.g. fresh clone before .env.local), avoid 500 crashes
  // while refusing to mock or bypass authentication.
  if (!isSupabaseConfigured()) {
    if (isPublicPage(pathname)) {
      return NextResponse.next({ request });
    }
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Supabase environment variables are not configured." },
        { status: 503 },
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("setup", "missing");
    return NextResponse.redirect(loginUrl);
  }

  let response = NextResponse.next({ request });
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    getPublicSupabaseEnv();

  const supabase = createServerClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Refresh session and verify token server-side with Supabase Auth.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && pathname === "/login") {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  if (!user && !isPublicPage(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    const nextPath = `${pathname}${search}`;
    if (nextPath !== "/") {
      loginUrl.searchParams.set("next", nextPath);
    }
    return NextResponse.redirect(loginUrl);
  }

  return response;
}
