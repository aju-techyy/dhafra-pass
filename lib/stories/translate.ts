import "server-only";

// Optional "machine draft" of English subtitles, with Google Cloud Translation.
// Off (and the button hidden) unless TRANSLATE_API_KEY is set. A draft is never
// shown to visitors until an organiser has checked and approved it.

const ENDPOINT = "https://translation.googleapis.com/language/translate/v2";
const TIMEOUT_MS = 15_000;
const HOST_MARK = "[1]";
const REMOVED = "[…]";

export const canTranslate = () => Boolean(process.env.TRANSLATE_API_KEY);

type Names = { en: string; ar: string };

// Eight or more digits (Western or Arabic), also with spaces, dots or dashes.
const PHONE = /\+?[0-9٠-٩](?:[\s().-]{0,3}[0-9٠-٩]){7,}/g;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

/** Takes the host's name, phone numbers and emails out before anything is sent. */
export function withoutPersonalDetails(text: string, host: Names): string {
  let result = text.replace(EMAIL, REMOVED).replace(PHONE, REMOVED);
  for (const name of [host.ar, host.en])
    if (name.trim()) result = result.replaceAll(name.trim(), HOST_MARK);
  return result;
}

/** Arabic to English. Only the story's text leaves the app. Throws if it fails. */
export async function translateStory(
  textAr: string,
  host: Names,
): Promise<string> {
  const key = process.env.TRANSLATE_API_KEY;
  if (!key) throw new Error("TRANSLATE_API_KEY is not set");
  const response = await fetch(ENDPOINT, {
    method: "POST",
    // In a header, not the address, so the key never lands in a log.
    headers: { "Content-Type": "application/json", "X-goog-api-key": key },
    body: JSON.stringify({
      q: withoutPersonalDetails(textAr, host),
      source: "ar",
      target: "en",
      format: "text",
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`translate: HTTP ${response.status}`);
  const body = (await response.json()) as {
    data?: { translations?: { translatedText?: unknown }[] };
  };
  const english = body.data?.translations?.[0]?.translatedText;
  if (typeof english !== "string" || !english.trim())
    throw new Error("translate: empty answer");
  // The name goes back in here, on our own server.
  return english.replaceAll(HOST_MARK, () => host.en).trim();
}
