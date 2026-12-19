/** Same limit as the database check on offering prices. */
export const MAX_AMOUNT_AED = 10_000;

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * An amount as typed on a phone, in dirhams, or null if it isn't a valid one
 * (more than 0, at most 10,000, at most 2 decimals). Understands Arabic digits
 * and both "1,250" and "12,50".
 */
export function parseAmount(raw: string): number | null {
  const text = raw
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",")
    .replace(/\s/g, "");
  const plain = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(text)
    ? text.replace(/,/g, "")
    : text.replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(plain)) return null;
  const value = Number(plain);
  return value > 0 && value <= MAX_AMOUNT_AED ? value : null;
}
