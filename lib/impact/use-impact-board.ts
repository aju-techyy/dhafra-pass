"use client";

import { useEffect, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { IMPACT_CHANNEL, IMPACT_EVENT, type ImpactBoardData } from "./board";
import { createImpactClient, loadBoard } from "./load";

/** Many stamps at once become one read. */
const MIN_GAP_MS = 1_500;
/** Looks by itself too, in case a message got lost. */
const CHECK_EVERY_MS = 60_000;
const MAX_WAIT_MS = 30_000;

/**
 * The board's numbers, kept up to date. Realtime only says "something changed";
 * the numbers always come from the database. Supabase ends public connections
 * after at most 24 hours, so any lost connection is replaced by a new one, and
 * the numbers are read again as soon as it is back.
 */
export function useImpactBoard(
  initial: ImpactBoardData | null,
  sample: boolean | null,
): { board: ImpactBoardData | null; live: boolean } {
  const [board, setBoard] = useState(initial);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const client = createImpactClient();
    let stopped = false;
    let channel: RealtimeChannel | null = null;
    let failures = 0;
    let retryTimer: number | undefined;
    let readTimer: number | undefined;
    let lastRead = 0;
    let reading = false;
    let again = false;

    async function read() {
      readTimer = undefined;
      if (reading) {
        again = true;
        return;
      }
      reading = true;
      lastRead = Date.now();
      const next = await loadBoard(client, sample).catch(() => null);
      reading = false;
      if (stopped) return;
      if (next) setBoard(next); // otherwise keep showing the last numbers
      if (again) {
        again = false;
        refresh();
      }
    }

    function refresh() {
      if (stopped || readTimer !== undefined) return;
      const wait = Math.max(0, lastRead + MIN_GAP_MS - Date.now());
      readTimer = window.setTimeout(() => void read(), wait);
    }

    function connect() {
      retryTimer = undefined;
      const mine = client.channel(IMPACT_CHANNEL);
      channel = mine;
      mine
        .on("broadcast", { event: IMPACT_EVENT }, refresh)
        .subscribe((status) => {
          if (stopped || channel !== mine) return;
          if (status === "SUBSCRIBED") {
            failures = 0;
            setLive(true);
            refresh(); // whatever happened while there was no connection
            return;
          }
          // Closed, timed out or refused: start over with a new connection.
          setLive(false);
          channel = null;
          const wait = Math.min(1_000 * 2 ** failures++, MAX_WAIT_MS);
          void client.removeChannel(mine).finally(() => {
            if (!stopped) retryTimer = window.setTimeout(connect, wait);
          });
        });
    }

    const onReturn = () => {
      if (document.visibilityState === "visible") refresh();
    };
    connect();
    const check = window.setInterval(onReturn, CHECK_EVERY_MS);
    window.addEventListener("online", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      stopped = true;
      window.clearInterval(check);
      window.clearTimeout(retryTimer);
      window.clearTimeout(readTimer);
      window.removeEventListener("online", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
      void client.removeAllChannels();
    };
  }, [sample]);

  return { board, live };
}
