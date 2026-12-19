"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const boxClass =
  "w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export const selectClass = cn(boxClass, "h-11");
export const areaClass = cn(boxClass, "min-h-24 py-2");

/** Label, text input (or text area), hint and error, wired together. */
export function TextField({
  name,
  label,
  hint,
  error,
  defaultValue,
  dir,
  multiline,
  maxLength,
  inputMode,
  type,
  autoComplete = "off",
  className,
}: {
  name: string;
  label: string;
  hint?: string;
  error?: string | null;
  defaultValue?: string;
  /** Set for text in a fixed language; left out, it follows the page. */
  dir?: "ltr" | "rtl";
  multiline?: boolean;
  maxLength: number;
  inputMode?: "decimal" | "numeric" | "tel";
  type?: "text" | "tel";
  autoComplete?: string;
  className?: string;
}) {
  const id = useId();
  const shared = {
    id,
    name,
    dir,
    lang: dir === "rtl" ? "ar" : dir === "ltr" && !inputMode ? "en" : undefined,
    defaultValue,
    maxLength,
    autoComplete,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": hint || error ? `${id}-note` : undefined,
  };
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <textarea {...shared} className={areaClass} />
      ) : (
        <Input
          {...shared}
          type={type}
          inputMode={inputMode}
          className="h-11 text-base"
        />
      )}
      {(error || hint) && (
        <p
          id={`${id}-note`}
          className={cn(
            "text-sm",
            error ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}
