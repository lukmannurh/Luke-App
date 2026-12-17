import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Application proxy (Next.js 16 replacement for middleware).
 * Refreshes the Supabase session on every request and protects dashboard routes.
 *
 * Public routes: /login, /api/auth/*, /api/cron/*
 * Protected routes: everything else
 */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/release/') || request.nextUrl.pathname.endsWith('.apk')) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const hasSessionCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
  const alwaysPublic =
    pathname === "/manifest.webmanifest" ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js" ||
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon");
  // No session cookie on a public page: nothing to refresh or verify.
  // Saves a US -> Singapore Auth round trip for every signed-out visit.
  if (alwaysPublic || (!hasSessionCookie && ["/", "/login", "/register"].includes(pathname))) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, { ...options, maxAge: 60 * 60 * 24 * 400, sameSite: "lax", path: "/" })
          );
        },
      },
    }
  );

  // IMPORTANT: Do not add any logic between createServerClient and getUser().
  // Supabase refreshes the session token here.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Define public routes — everything else requires auth
  const isPublicRoute =
    pathname === "/" ||         // Landing page — always public
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/room/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js" ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon");

  if (!user && !isPublicRoute) {
    // Unauthenticated user hitting a protected route → redirect to login
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirectedFrom", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    // Already authenticated user visiting login/register → redirect to rooms
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/rooms";
    return NextResponse.redirect(homeUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
