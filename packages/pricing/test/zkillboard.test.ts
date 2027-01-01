import { afterEach, beforeEach, expect, test, vi, type Mock } from "vitest";

import { ZKillboardPriceSource, zKillboardPrices } from "../src/index.js";

let fetch: Mock<typeof globalThis.fetch>;

beforeEach(() => {
  fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("a price is zKillboard's current price", async () => {
  fetch.mockResolvedValue(Response.json({ "2026-09-01": 144_800_000, currentPrice: "136063333.33", typeID: 41511 }));

  await expect(zKillboardPrices().price(41511)).resolves.toBe(136_063_333.33);
  expect(fetch).toHaveBeenCalledWith("https://zkillboard.com/api/prices/41511/", expect.anything());
  expect(fetch.mock.calls[0]?.[1]).not.toHaveProperty("headers");
});

test("a price zKillboard does not know is undefined", async () => {
  fetch.mockResolvedValue(Response.json({ currentPrice: 0.01 }));

  await expect(new ZKillboardPriceSource().price(123)).resolves.toBeUndefined();
});

test("a type is asked for once", async () => {
  fetch.mockImplementation(async () => Response.json({ currentPrice: 1_000 }));
  const zkillboard = zKillboardPrices();

  await Promise.all([zkillboard.price(123), zkillboard.price(123)]);
  await zkillboard.price(123);

  expect(fetch).toHaveBeenCalledTimes(1);
});

test("requests go one at a time, a second apart", async () => {
  vi.useFakeTimers();
  fetch.mockImplementation(async () => Response.json({ currentPrice: 1_000 }));
  const zkillboard = zKillboardPrices();

  const prices = [zkillboard.price(1), zkillboard.price(2), zkillboard.price(3)];
  await vi.advanceTimersByTimeAsync(0);
  expect(fetch).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(999);
  expect(fetch).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(1);
  expect(fetch).toHaveBeenCalledTimes(2);

  await vi.advanceTimersByTimeAsync(1_000);
  await Promise.all(prices);
  expect(fetch).toHaveBeenCalledTimes(3);
});

test("a failed request rejects, and the next still waits its turn", async () => {
  vi.useFakeTimers();
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }));
  fetch.mockImplementation(async () => Response.json({ currentPrice: 1_000 }));
  const zkillboard = zKillboardPrices();

  const failed = zkillboard.price(1).catch((caught: unknown) => caught);
  const next = zkillboard.price(2);
  await vi.advanceTimersByTimeAsync(0);
  expect(await failed).toMatchObject({ message: "zKillboard /prices/1/: HTTP 500" });
  expect(fetch).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(1_000);
  await expect(next).resolves.toBe(1_000);
});

test("a failed price is asked for again", async () => {
  vi.useFakeTimers();
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }));
  fetch.mockImplementation(async () => Response.json({ currentPrice: 1_000 }));
  const zkillboard = zKillboardPrices();

  const failed = zkillboard.price(1).catch(() => undefined);
  await vi.advanceTimersByTimeAsync(0);
  await failed;

  const retried = zkillboard.price(1);
  await vi.advanceTimersByTimeAsync(1_000);
  await expect(retried).resolves.toBe(1_000);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("a hanging request aborts when its timeout expires", async () => {
  vi.useFakeTimers();
  let signal: AbortSignal | undefined;
  fetch.mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        signal = init?.signal ?? undefined;
        signal?.addEventListener("abort", () => reject(signal?.reason));
      }),
  );

  const pending = zKillboardPrices({ timeout: 2_500 })
    .price(1)
    .catch((caught: unknown) => caught);
  await vi.advanceTimersByTimeAsync(2_499);
  expect(signal?.aborted).toBe(false);

  await vi.advanceTimersByTimeAsync(1);
  expect(signal?.aborted).toBe(true);
  expect(await pending).toMatchObject({ name: "TimeoutError" });
});

test("timeout timers are cleared once a request settles", async () => {
  vi.useFakeTimers();
  const zkillboard = zKillboardPrices({ spacing: 1_000, timeout: 10_000 });

  fetch.mockResolvedValueOnce(Response.json({ currentPrice: 1_000 }));
  await expect(zkillboard.price(1)).resolves.toBe(1_000);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(vi.getTimerCount()).toBe(0);

  fetch.mockRejectedValueOnce(new Error("network down"));
  await expect(zkillboard.price(2)).rejects.toThrow("network down");
  await vi.advanceTimersByTimeAsync(1_000);
  expect(vi.getTimerCount()).toBe(0);
});
