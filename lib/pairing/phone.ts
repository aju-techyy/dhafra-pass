const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * A WhatsApp number as typed ("050 123 4567", "+971 50 123 4567") in the form
 * WhatsApp links need ("971501234567"), or null. Local numbers are UAE numbers.
 */
export function normalisePhone(raw: string): string | null {
  const text = raw
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[\s().\-\u200e\u200f\u202a-\u202e]/g, "");
  if (!/^\+?\d+$/.test(text)) return null;
  let digits = text.replace(/^\+/, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (/^05\d{8}$/.test(digits)) digits = `971${digits.slice(1)}`;
  else if (/^5\d{8}$/.test(digits)) digits = `971${digits}`;
  digits = digits.replace(/^9710/, "971");
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
}

/** Opens WhatsApp with the message written; without a number it asks who to send to. */
export function whatsAppLink(message: string, phone: string | null): string {
  return `https://wa.me/${phone ?? ""}?text=${encodeURIComponent(message)}`;
}
