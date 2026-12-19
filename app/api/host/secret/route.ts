import { NextResponse } from "next/server";
import { getStampSecret } from "@/lib/data/host-device";

export const dynamic = "force-dynamic";

/** For the stamp screen of a paired phone. Anyone else gets the same refusal. */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const hostId = new URL(request.url).searchParams.get("h") ?? "";
  const secret = await getStampSecret(hostId).catch(() => null);
  if (!secret)
    return NextResponse.json({ ok: false }, { status: 403, headers });
  return NextResponse.json({ ok: true, secret }, { headers });
}
