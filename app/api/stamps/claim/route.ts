import { NextResponse } from "next/server";
import { z } from "zod";
import { mapStampView, STAMP_VIEW_SELECT } from "@/lib/data/mappers";
import { tellImpactBoards } from "@/lib/impact/notify";
import { claimStamp, type ClaimError } from "@/lib/stamps/claim-service";
import { supabaseClaimRepo } from "@/lib/stamps/supabase-claim-repo";
import { getFeaturedStory } from "@/lib/stories/featured";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z
  .object({
    payload: z.string().trim().min(1).max(300).optional(),
    code: z.string().trim().min(1).max(40).optional(),
    scannedAt: z.number().int().positive().optional(),
    clientId: z.uuid().optional(),
  })
  .refine((b) => Boolean(b.payload) !== Boolean(b.code), {
    message: "Send exactly one of payload or code",
  });

const STATUS: Record<ClaimError, number> = {
  invalid_code: 400,
  unknown_host: 404,
  own_stamp: 403,
  rate_limited: 429,
  offline_limit: 429,
  expired: 422,
  not_yet_valid: 422,
  future_scan: 422,
  too_old: 422,
};

/**
 * Called when a scanner opens, so this function and its database connection are
 * awake by the time there is a stamp to collect. Gives nothing away.
 */
export async function GET() {
  await createAdminClient().from("towns").select("id").limit(1);
  return new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "no_session" },
      { status: 401 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "invalid_code" },
      { status: 400 },
    );
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "invalid_code" },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const body = parsed.data;
  const result = await claimStamp(
    supabaseClaimRepo(admin),
    user.id,
    body.payload
      ? { kind: "payload", payload: body.payload, scannedAtMs: body.scannedAt }
      : { kind: "manual", code: body.code ?? "" },
    Date.now(),
  );

  if (!result.ok) {
    return NextResponse.json(result, { status: STATUS[result.error] });
  }
  if (!result.duplicate) tellImpactBoards();

  const readStamp = () =>
    admin
      .from("stamps")
      .select(STAMP_VIEW_SELECT)
      .eq("id", result.stamp.id)
      .single();
  const [first, story, { count: totalStamps }, { data: profile }] =
    await Promise.all([
      readStamp(),
      getFeaturedStory(admin, user.id, result.stamp.hostId),
      admin
        .from("stamps")
        .select("id", { count: "exact", head: true })
        .eq("visitor_id", user.id),
      admin
        .from("profiles")
        .select("display_name")
        .eq("id", user.id)
        .maybeSingle(),
    ]);
  // The stamp is saved by now, so a hiccup here must not look like a failure.
  const row = first.data ?? (await readStamp()).data;
  const stamp = mapStampView(row);

  return NextResponse.json({
    ok: true,
    duplicate: result.duplicate,
    isFirst: !result.duplicate && totalStamps === 1,
    needsName: !profile?.display_name,
    isAnonymous: user.is_anonymous === true,
    stamp,
    newlyEarned: result.newlyEarned,
    story,
  });
}
