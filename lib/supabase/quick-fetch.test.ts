import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { quickFetch, READ_LIMIT_MS } = await import("./quick-fetch");

const DB = "https://db.test/rest/v1/hosts";
/** A connection that never answers; only giving up ends it. */
const lost = (_url: unknown, init?: RequestInit) =>
  new Promise<Response>((_, reject) =>
    init?.signal?.addEventListener("abort", () =>
      reject(new DOMException("aborted", "AbortError")),
    ),
  );
const sent = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  sent.mockReset();
  vi.stubGlobal("fetch", sent);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("reads again after a lost connection, without the long wait", async () => {
  sent.mockImplementationOnce(lost).mockResolvedValueOnce(new Response("[]"));
  const answer = quickFetch(DB);
  await vi.advanceTimersByTimeAsync(READ_LIMIT_MS);
  expect(await (await answer).text()).toBe("[]");
  expect(sent).toHaveBeenCalledTimes(2);
});

it("sends a normal read once", async () => {
  sent.mockResolvedValue(new Response("[]"));
  await quickFetch(DB);
  await vi.advanceTimersByTimeAsync(READ_LIMIT_MS * 2);
  expect(sent).toHaveBeenCalledTimes(1);
});

it("never sends a write twice", async () => {
  const gaveUp = new AbortController();
  sent.mockImplementation(lost);
  const answer = quickFetch(DB, { method: "POST", signal: gaveUp.signal });
  const failed = expect(answer).rejects.toThrow("aborted");
  await vi.advanceTimersByTimeAsync(READ_LIMIT_MS * 2);
  gaveUp.abort();
  await failed;
  expect(sent).toHaveBeenCalledTimes(1);
});

it("passes on other errors, and stops when the caller gave up", async () => {
  sent.mockRejectedValueOnce(new TypeError("refused"));
  await expect(quickFetch(DB)).rejects.toThrow("refused");
  sent.mockReset().mockImplementation(lost);
  const caller = new AbortController();
  const failed = expect(
    quickFetch(DB, { signal: caller.signal }),
  ).rejects.toThrow("aborted");
  caller.abort();
  await failed;
  expect(sent).toHaveBeenCalledTimes(1);
});
