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
  // CSRF defence-in-depth for cookie-authenticated API mutations.
  // SameSite=Lax already withholds the session cookie on cross-site POSTs
  // in modern browsers, but the server must not rely on that alone:
  // a mutating /api/* request whose Origin (or Sec-Fetch-Site) is
  // cross-site is rejected outright. Bearer-authenticated cron/draw
  // routes are exempt (no cookie involved). Requests with no Origin
  // header (non-browser clients) pass; browsers always send Origin on
  // cross-site POSTs.
  const method = request.method.toUpperCase();
  if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(method) &&
    request.nextUrl.pathname.startsWith("/api/") &&
    !request.nextUrl.pathname.startsWith("/api/cron") &&
    !/^\/api\/rooms\/[^/]+\/draw$/.test(request.nextUrl.pathname)
  ) {
    const origin = request.headers.get("origin");
    const fetchSite = request.headers.get("sec-fetch-site");
    let originHost: string | null = null;
    try { originHost = origin ? new URL(origin).host : null; } catch { originHost = "invalid"; }
    if ((originHost && originHost !== request.nextUrl.host) || fetchSite === "cross-site") {
      return NextResponse.json(
        { error: { code: "FORBIDDEN", message: "Cross-site request rejected." } },
        { status: 403 }
      );
    }
  }

  if (request.nextUrl.pathname.startsWith('/release/') || request.nextUrl.pathname.endsWith('.apk')) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const hasSessionCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
  const alwaysPublic =
    pathname === "/terms" ||
    pathname === "/privacy" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js" ||
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon");
  // No session cookie on a public page: nothing to refresh or verify.
  // Saves a US -> Singapore Auth round trip for every signed-out visit.
  if (alwaysPublic || (!hasSessionCookie && ["/", "/login", "/register", "/terms", "/privacy"].includes(pathname))) {
    return NextResponse.next();
  }

  // No session cookie on a protected route: redirect immediately instead
  // of asking the Auth server about a session that cannot exist.
  const publicPaths = ["/", "/login", "/register", "/terms", "/privacy", "/robots.txt", "/sitemap.xml"];
  if (
    !hasSessionCookie &&
    !publicPaths.includes(pathname) &&
    !pathname.startsWith("/room/") &&
    !pathname.startsWith("/api/auth")
  ) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirectedFrom", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Tab pages are static shells; data reads go browser -> Supabase and the
  // browser client refreshes the session. Skip the US function entirely
  // when a session cookie exists so tab switches never wait on it.
  const tabPaths = ["/rooms", "/chat", "/rooms/history", "/profile"];
  if (hasSessionCookie && tabPaths.includes(pathname)) {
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
            supabaseResponse.cookies.set(name, value, { ...options, maxAge: 60 * 60 * 24 * 400, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" })
          );
        },
      },
    }
  );

  // Fast path: verify the JWT locally with cached JWKS (getClaims) instead
  // of a US function -> Singapore Auth round trip on every navigation.
  // Fall back to getUser() when claims are missing/expired so the session
  // still refreshes exactly as before.
  let user: { id: string } | null = null;
  try {
    const { data: claimsData } = await supabase.auth.getClaims();
    if (claimsData?.claims?.sub) user = { id: claimsData.claims.sub };
  } catch {
    user = null;
  }
  if (!user) {
    const {
      data: { user: fetchedUser },
    } = await supabase.auth.getUser();
    user = fetchedUser;
  }

  // Define public routes — everything else requires auth
  const isPublicRoute =
    pathname === "/" ||         // Landing page — always public
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/terms" ||
    pathname === "/privacy" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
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
