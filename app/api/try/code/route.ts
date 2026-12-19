import { NextResponse } from "next/server";
import { getTryCode } from "@/lib/try/try-host";

export const dynamic = "force-dynamic";

/** The live code of the one sample host on /try. Takes no input on purpose. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const code = await getTryCode(Date.now());
    if (!code)
      return NextResponse.json({ ok: false }, { status: 404, headers });
    return NextResponse.json({ ok: true, ...code }, { headers });
  } catch (e) {
    console.error("try code", e);
    return NextResponse.json({ ok: false }, { status: 500, headers });
  }
}
