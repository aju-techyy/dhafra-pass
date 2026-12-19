import "server-only";

import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { IMPACT_CHANNEL, IMPACT_EVENT } from "./board";

async function send(): Promise<void> {
  const admin = createAdminClient();
  const channel = admin.channel(IMPACT_CHANNEL);
  try {
    await channel.httpSend(IMPACT_EVENT, {}, { timeout: 5_000 });
  } catch (e) {
    console.error("tellImpactBoards", e);
  } finally {
    await admin.removeChannel(channel);
  }
}

/**
 * Tells open boards that a number changed, once the visitor has their answer.
 * The message is empty on purpose: anyone can write to a public channel, so the
 * boards never trust it and read the totals from the database instead. If it
 * gets lost, the board still looks again by itself every minute.
 */
export function tellImpactBoards(): void {
  try {
    after(send);
  } catch (e) {
    // The stamp or story is already saved, so this must never fail it.
    console.error("tellImpactBoards", e);
  }
}
