import { createServerClient } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { safeReturnTo } from "@/lib/auth/return-to";
import { routing } from "@/i18n/routing";

const handleI18nRouting = createIntlMiddleware(routing);

type PendingCookie = {
  name: string;
  value: string;
  options: Parameters<NextResponse["cookies"]["set"]>[2];
};

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
}

/**
 * Refreshes the Supabase session (if any) and writes the refreshed cookies
 * onto the request so the page render sees them. Uses getSession() here on
 * purpose (BUILD_SPEC §2): getUser() in the proxy caused false logouts.
 * Never use the result for authorisation; pages and APIs call getUser().
 */
async function refreshSupabaseSession(request: NextRequest) {
  const pendingCookies: PendingCookie[] = [];
  const pendingHeaders: Record<string, string> = {};
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          pendingCookies.push({ name, value, options });
        });
        Object.assign(pendingHeaders, headers);
      },
    },
  });

  const {
    data: { session },
  } = await supabase.auth.getSession();

  return { hasSession: Boolean(session), pendingCookies, pendingHeaders };
}

const LOCALE_RE = /^\/(en|ar)(?=\/|$)/;

/**
 * Protected areas need a session. This only checks that one exists (cheap, no
 * DB call); host/admin layouts then verify the ROLE with getUser() + profiles.
 */
function protectedRedirect(
  request: NextRequest,
  hasSession: boolean,
): NextResponse | null {
  if (hasSession) return null;
  const { pathname, search } = request.nextUrl;
  const match = LOCALE_RE.exec(pathname);
  if (!match) return null; // next-intl adds the locale first; we check on that request
  const locale = match[1];
  const rest = pathname.slice(match[0].length) || "/";

  if (
    rest.startsWith("/host") &&
    rest !== "/host/apply" &&
    !rest.startsWith("/host/pair/")
  ) {
    return NextResponse.redirect(new URL(`/${locale}`, request.url));
  }
  if (rest.startsWith("/admin") && rest !== "/admin/login") {
    const url = new URL(`/${locale}/admin/login`, request.url);
    url.searchParams.set(
      "returnTo",
      safeReturnTo(pathname + search, `/${locale}/admin`),
    );
    return NextResponse.redirect(url);
  }
  return null;
}

export async function proxy(request: NextRequest) {
  let refreshed: Awaited<ReturnType<typeof refreshSupabaseSession>> | null =
    null;
  if (hasSupabaseAuthCookie(request)) {
    refreshed = await refreshSupabaseSession(request);
  }

  const response =
    protectedRedirect(request, refreshed?.hasSession ?? false) ??
    handleI18nRouting(request);

  if (refreshed) {
    for (const { name, value, options } of refreshed.pendingCookies) {
      response.cookies.set(name, value, options);
    }
    for (const [key, value] of Object.entries(refreshed.pendingHeaders)) {
      response.headers.set(key, value);
    }
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except API routes, Next internals, Vercel internals and files
    // with an extension (static files, sw.js).
    "/((?!api|_next|_vercel|.*\\..*).*)",
    // Stamp deep links contain dots (DP1.x.y.z), so match them explicitly.
    "/s/:payload*",
    "/(en|ar)/s/:payload*",
  ],
};
