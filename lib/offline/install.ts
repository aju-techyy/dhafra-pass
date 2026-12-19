"use client";

import { useSyncExternalStore } from "react";

// "Add to my phone". Chrome and Edge announce that they can install the app,
// once and early, so the listener is set as soon as this file loads.

type InstallEvent = Event & { prompt: () => Promise<unknown> };

let ready: InstallEvent | null = null;
const listeners = new Set<() => void>();

function set(event: InstallEvent | null) {
  ready = event;
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // our own button instead of the browser's banner
    set(e as InstallEvent);
  });
  window.addEventListener("appinstalled", () => set(null));
}

/** Opens the browser's install question, or null where that isn't possible. */
export function useInstall(): (() => void) | null {
  const event = useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => ready,
    () => null,
  );
  if (!event) return null;
  return () => {
    set(null); // it can be used only once
    void event.prompt().catch(() => undefined);
  };
}
