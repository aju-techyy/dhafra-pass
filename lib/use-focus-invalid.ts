"use client";

import { useEffect, useRef } from "react";

/** After a form came back with problems: jumps to the first field to fix. */
export function useFocusInvalid(problem: unknown) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (problem)
      form.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [problem]);
  return form;
}
