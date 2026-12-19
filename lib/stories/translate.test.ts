import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { canTranslate, translateStory, withoutPersonalDetails } =
  await import("./translate");

const HOST = { en: "Umm Saeed", ar: "أم سعيد" };
const request = vi.fn<typeof fetch>();
const answer = (translatedText: unknown) =>
  Response.json({ data: { translations: [{ translatedText }] } });

beforeEach(() => {
  request.mockReset();
  vi.stubGlobal("fetch", request);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("withoutPersonalDetails", () => {
  it("takes out names, phone numbers and emails", () => {
    const sent = withoutPersonalDetails(
      "أنا أم سعيد، رقمي 050 123 4567 أو ٠٥٠١٢٣٤٥٦٧ أو +971-50-123-4567، وبريدي a.b@mail.com",
      HOST,
    );
    expect(sent).toBe("أنا [1]، رقمي […] أو […] أو […]، وبريدي […]");
  });

  it("leaves the story itself alone", () => {
    const story = "في سنة 1970 كان عمري 10 سنوات، ومشينا 120 كيلو.";
    expect(withoutPersonalDetails(story, HOST)).toBe(story);
  });
});

describe("translateStory", () => {
  it("is off without a key and sends nothing", async () => {
    vi.stubEnv("TRANSLATE_API_KEY", "");
    expect(canTranslate()).toBe(false);
    await expect(translateStory("حكاية", HOST)).rejects.toThrow("not set");
    expect(request).not.toHaveBeenCalled();
  });

  it("sends only the cleaned text, and puts the name back afterwards", async () => {
    vi.stubEnv("TRANSLATE_API_KEY", "secret-key");
    request.mockResolvedValue(answer("I am [1], call me on […]."));
    await expect(
      translateStory("أنا أم سعيد، اتصل بي 0501234567", HOST),
    ).resolves.toBe("I am Umm Saeed, call me on […].");
    const [url, init] = request.mock.calls[0];
    expect(String(url)).not.toContain("secret-key");
    expect(JSON.parse(String(init?.body))).toEqual({
      q: "أنا [1]، اتصل بي […]",
      source: "ar",
      target: "en",
      format: "text",
    });
  });

  it("fails on an error or an empty answer", async () => {
    vi.stubEnv("TRANSLATE_API_KEY", "secret-key");
    request.mockResolvedValue(new Response("no", { status: 403 }));
    await expect(translateStory("حكاية", HOST)).rejects.toThrow("403");
    request.mockResolvedValue(answer(" "));
    await expect(translateStory("حكاية", HOST)).rejects.toThrow("empty");
  });
});
