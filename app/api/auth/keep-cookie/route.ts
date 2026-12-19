import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const AUTH_COOKIE_RE = /^sb-[a-z0-9-]+-auth-token(\.\d+)?$/;
const MAX_AGE_S = 400 * 24 * 60 * 60; // the longest browsers allow

/** Writes this browser's own session cookies back, unchanged, from the server. */
export async function POST(request: Request) {
  const secure = new URL(request.url).protocol === "https:";
  const store = await cookies();
  for (const { name, value } of store.getAll()) {
    if (!AUTH_COOKIE_RE.test(name)) continue;
    store.set(name, value, {
      path: "/",
      sameSite: "lax",
      secure,
      maxAge: MAX_AGE_S,
    });
  }
  return new NextResponse(null, { status: 204 });
}
