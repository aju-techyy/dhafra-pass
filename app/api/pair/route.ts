import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { networkKey, takeAttempt } from "@/lib/limits";
import { hashPairingToken, PAIRING_TOKEN_RE } from "@/lib/pairing/tokens";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ token: z.string().regex(PAIRING_TOKEN_RE) });

/**
 * Pairs this device with a host (BUILD_SPEC §2).
 * 1. Consume the one-time token (unused, not expired) atomically.
 * 2. If this device is already a host device, just add the host (family stall).
 *    Otherwise create a host device user (placeholder email, never emailed),
 *    give it role 'host', and sign this browser in via a server-side magic link.
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "expired" }, { status: 400 });
  }

  const admin = createAdminClient();
  // Codes can't be guessed; this only stops a flood. Generous, because a whole
  // event may pair on one Wi-Fi. Checked before the one-time code is used up.
  const allowed = await networkKey("pair")
    .then((key) => takeAttempt(admin, key, 120, 10 * 60))
    .catch((e) => {
      console.error("pair limit", e);
      return true;
    });
  if (!allowed)
    return NextResponse.json({ ok: false, error: "busy" }, { status: 429 });

  const { data: token, error: tokenError } = await admin
    .from("pairing_tokens")
    .update({ used_at: new Date().toISOString() })
    .eq("token_hash", hashPairingToken(parsed.data.token))
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("host_id")
    .maybeSingle();
  if (tokenError || !token) {
    return NextResponse.json({ ok: false, error: "expired" }, { status: 410 });
  }
  const hostId = token.host_id as string;

  const supabase = await createClient();
  const {
    data: { user: current },
  } = await supabase.auth.getUser();

  // Already a host device → add this host to it.
  if (current) {
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", current.id)
      .maybeSingle();
    if (profile?.role === "host") {
      const { error } = await admin
        .from("host_managers")
        .upsert(
          { host_id: hostId, user_id: current.id },
          { onConflict: "host_id,user_id", ignoreDuplicates: true },
        );
      if (error)
        return NextResponse.json(
          { ok: false, error: "failed" },
          { status: 500 },
        );
      return NextResponse.json({ ok: true, hostId });
    }
  }

  // New host device user.
  const email = `host-${randomUUID()}@hosts.invalid`;
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
  if (createError || !created.user) {
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
  const userId = created.user.id;

  const [{ error: roleError }, { error: managerError }] = await Promise.all([
    admin.from("profiles").update({ role: "host" }).eq("id", userId),
    admin.from("host_managers").insert({ host_id: hostId, user_id: userId }),
  ]);
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  const tokenHash = link?.properties?.hashed_token;
  if (roleError || managerError || linkError || !tokenHash) {
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }

  // Sign this browser in as the host device (sets the session cookies).
  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "email",
  });
  if (verifyError) {
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, hostId });
}
