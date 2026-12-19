"use client";

import { useEffect, useState } from "react";
import { MAC_LENGTH } from "@/lib/crypto/stamp-code";

type Answer = {
  payload: string;
  shortId: string;
  digits: string;
  msLeft: number;
};

/** Checked by hand: the usual library would be a tenth of this page. */
function readAnswer(body: unknown): Answer {
  const b = (body ?? {}) as Record<string, unknown>;
  const { payload, shortId, digits, msLeft } = b;
  if (
    b.ok !== true ||
    typeof payload !== "string" ||
    payload.length < MAC_LENGTH ||
    typeof shortId !== "string" ||
    shortId.length !== 10 ||
    typeof digits !== "string" ||
    digits.length !== 6 ||
    typeof msLeft !== "number" ||
    !(msLeft > 0)
  )
    throw new Error("try code: unexpected answer");
  return { payload, shortId, digits, msLeft };
}

export type LiveCode = Omit<Answer, "msLeft"> & {
  /** When the next code is due, on this page's own clock. */
  nextAt: number;
};

export async function fetchTryCode(): Promise<LiveCode> {
  const asked = performance.now();
  const res = await fetch("/api/try/code", {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const { payload, shortId, digits, msLeft } = readAnswer(await res.json());
  // Counted from when it was asked for, so a slow answer is never shown longer.
  return { payload, shortId, digits, nextAt: asked + msLeft };
}

/** The sample host's live code, replaced every 30 seconds while on screen. */
export function useTryCode(): {
  code: LiveCode | null;
  seconds: number;
  failed: boolean;
} {
  const [code, setCode] = useState<LiveCode | null>(null);
  const [failed, setFailed] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let stopped = false;
    let next: number | undefined;
    let due = 0;
    const countDown = () =>
      setSeconds(Math.max(0, Math.ceil((due - performance.now()) / 1_000)));

    async function load() {
      let wait = 3_000; // after a failed try
      try {
        const fresh = await fetchTryCode();
        if (stopped) return;
        due = fresh.nextAt;
        setCode(fresh);
        countDown();
        setFailed(false);
        // A moment after the change, so the new code is really the new one.
        wait = Math.max(500, due - performance.now() + 250);
      } catch {
        if (stopped) return;
        setFailed(true);
      }
      next = window.setTimeout(() => void load(), wait);
    }
    void load();

    const tick = window.setInterval(countDown, 250);
    // Timers sleep in a hidden tab: get the current code when it is back.
    const onReturn = () => {
      if (document.visibilityState !== "visible" || performance.now() < due)
        return;
      window.clearTimeout(next);
      void load();
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      stopped = true;
      window.clearTimeout(next);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);

  return { code, seconds, failed };
}
