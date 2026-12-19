"use client";

import { useSyncExternalStore } from "react";

const never = () => () => undefined;

/** False in the page as the server sent it, true once it runs in the browser. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}
