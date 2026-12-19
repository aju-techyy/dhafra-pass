import { hasLocale } from "next-intl";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { routing } from "@/i18n/routing";
import { KEEP_COOKIE } from "@/lib/auth/keep-options";
import { joinPassports } from "@/lib/passport/join-passports";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const linkSchema = z.object({
  token_hash: z.string().min(10).max(200),
  type: z.enum(["email_change", "email", "magiclink", "signup"]),
});

/**
 * Where "Keep your passport" comes back to, from an email link (token_hash) or
 * from Google (code). Signs this browser in on the server, so the session cookie
 * is server-written and Safari keeps it.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const store = await cookies();
  const saved = store.get("NEXT_LOCALE")?.value;
  const locale = hasLocale(routing.locales, saved)
    ? saved
    : routing.defaultLocale;
  const go = (path: string) => {
    store.delete(KEEP_COOKIE);
    return NextResponse.redirect(new URL(`/${locale}${path}`, request.url));
  };

  const supabase = await createClient();
  const {
    data: { user: before },
  } = await supabase.auth.getUser();
  // Problems are shown where the visitor can try again.
  const fail = (reason: string) =>
    go(`${before ? "/me" : "/start/open"}?problem=${reason}`);

  if (params.get("error") || params.get("error_code")) {
    return fail(
      params.get("error_code") === "identity_already_exists"
        ? "google_taken"
        : params.get("error") === "access_denied" &&
            params.get("error_code") !== "otp_expired"
          ? "cancelled"
          : "link",
    );
  }

  const askedHere = store.get(KEEP_COOKIE)?.value === "1";
  const code = params.get("code");
  const link = linkSchema.safeParse(Object.fromEntries(params));

  if (code) {
    // Only works in the browser that started it (PKCE).
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail("browser");
  } else if (link.success) {
    // Someone else's link must never replace the passport on this phone.
    if (before && !askedHere) return fail("browser");
    const { error } = await supabase.auth.verifyOtp(link.data);
    if (error) return fail("link");
  } else {
    return fail("link");
  }

  const {
    data: { user: after },
  } = await supabase.auth.getUser();
  if (!after) return fail("link");
  if (before?.id === after.id) return go("/me?kept=1");

  if (before?.is_anonymous && askedHere) {
    try {
      await joinPassports(createAdminClient(), before.id, after.id);
    } catch (e) {
      console.error(e); // the stamps stay where they were; nothing is lost
    }
  }
  return go(""); // "/" sends each role to its own home
}
