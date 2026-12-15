import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

// Keep-alive (BUILD_SPEC §13). Never cached.
export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: "Missing Supabase env vars" },
      { status: 500 },
    );
  }
  const supabase = createClient(url, key);
  const { error } = await supabase.rpc("ping_heartbeat");
  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true, timestamp: new Date().toISOString() });
}
