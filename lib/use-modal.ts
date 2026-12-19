"use client";

import { useEffect, useRef } from "react";

/**
 * For a full-screen moment that isn't a Radix dialog: everything behind it can't
 * be reached with a keyboard or a screen reader while it is open, and reading
 * starts at the element with `data-autofocus`.
 */
export function useModal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const behind: HTMLElement[] = [];
    for (
      let node: HTMLElement | null = ref.current;
      node?.parentElement && node !== document.body;
      node = node.parentElement
    ) {
      for (const other of node.parentElement.children) {
        if (other === node || !(other instanceof HTMLElement) || other.inert)
          continue;
        // Short messages still have to be announced.
        if (other.matches("[aria-live]")) continue;
        other.inert = true;
        behind.push(other);
      }
    }
    ref.current
      ?.querySelector<HTMLElement>("[data-autofocus]")
      ?.focus({ preventScroll: true });
    return () => behind.forEach((el) => (el.inert = false));
  }, []);
  return ref;
}
