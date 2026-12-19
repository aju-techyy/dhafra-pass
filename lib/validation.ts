import { z } from "zod";

/** Invisible characters that can flip the direction of the text around them. */
export const FLIPS_TEXT = /[\u202a-\u202e\u2066-\u2069]/g;

/** Text from a form: control characters removed, trimmed, length-limited. */
export const cleanText = (max: number) =>
  z
    .string()
    .transform((s) =>
      s
        .normalize("NFC")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .replace(FLIPS_TEXT, "")
        .trim(),
    )
    .pipe(z.string().max(max));

/** Hosts may fill in one language only; the other then shows the same text. */
export function bothLanguages(en: string, ar: string) {
  return { en: en || ar, ar: ar || en };
}
