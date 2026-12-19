"use client";

import { useEffect, useState } from "react";
import { usePathname } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

/** Fired after a conversation was opened, so the badges update at once. */
export const READ_EVENT = "dp-messages-read";

const EVERY_MS = 30_000;

/**
 * How many conversations have something new: for one host with `hostId`, else
 * for this visitor. Counted in the browser (RLS: own conversations only), so it
 * stays correct on pages kept for offline use. A failed count shows no badge.
 */
export function useUnread(hostId?: string): number {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    let current = true;
    async function load() {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const query = supabase
        .from("enquiries")
        .select("id", { count: "exact", head: true });
      const { count: found, error } = await (hostId
        ? query.eq("host_id", hostId).eq("host_unread", true)
        : query
            .eq("visitor_id", data.session.user.id)
            .eq("visitor_unread", true));
      if (current && !error) setCount(found ?? 0);
    }
    const run = () => void load().catch(() => undefined);
    run();
    const timer = setInterval(run, EVERY_MS);
    window.addEventListener(READ_EVENT, run);
    document.addEventListener("visibilitychange", run);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener(READ_EVENT, run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [hostId, pathname]);

  return count;
}
