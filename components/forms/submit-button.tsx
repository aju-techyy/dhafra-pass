"use client";

import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";

/**
 * Submit button for forms that are on the page from the start. Until the page is
 * running, a tap would make the browser send the form by itself: the page would
 * reload, and what was typed would be lost and end up in the address. So it
 * waits that moment, without looking any different.
 */
export function SubmitButton({
  disabled,
  className,
  ...props
}: React.ComponentProps<typeof Button>) {
  const hydrated = useHydrated();
  return (
    <Button
      {...props}
      type="submit"
      disabled={disabled || !hydrated}
      className={cn(
        className,
        !hydrated && !disabled && "disabled:opacity-100",
      )}
    />
  );
}
