import { Esi, type MarketPrice } from "@eveshipfit/esi";
import { expect, test, vi } from "vitest";

import { Pricer, esiPrices, type BulkPriceSource, type TypePriceSource } from "../src/index.js";

function mockEsi(entries: readonly MarketPrice[]): Esi {
  const esi = new Esi({ userAgent: "test" });
  vi.spyOn(esi, "marketPrices").mockResolvedValue(new Map(entries.map((entry) => [entry.type_id, entry])));
  return esi;
}

test("esiPrices uses average_price, else adjusted_price, ignoring non-positive values", async () => {
  const esi = mockEsi([
    { type_id: 1, average_price: 300_000, adjusted_price: 200_000 },
    { type_id: 2, adjusted_price: 500_000 },
    { type_id: 3, average_price: 0, adjusted_price: 400_000 },
    { type_id: 4, average_price: 0, adjusted_price: 0 },
    { type_id: 5 },
  ]);

  const prices = await esiPrices(esi).all();
  expect([...prices]).toEqual([
    [1, 300_000],
    [2, 500_000],
    [3, 400_000],
  ]);
});

test("Pricer chains bulk and per-type sources, only calling fallbacks on misses", async () => {
  const esi = mockEsi([
    { type_id: 587, average_price: 300_000 },
    { type_id: 2048, adjusted_price: 0 },
  ]);
  const fallback = vi.fn<TypePriceSource["price"]>(async (typeId) => (typeId === 2048 ? 500_000 : undefined));
  const pricer = new Pricer([esiPrices(esi), { price: fallback }]);

  expect(pricer.getSnapshot().ready).toBe(false);
  expect(pricer.getSnapshot().has(587)).toBe(false);

  const result = await pricer.prices([587, 2048, 9999]);
  expect(result).toEqual(
    new Map<number, number | undefined>([
      [587, 300_000],
      [2048, 500_000],
      [9999, undefined],
    ]),
  );
  expect(fallback.mock.calls).toEqual([[2048], [9999]]);

  const snapshot = pricer.getSnapshot();
  expect(snapshot.ready).toBe(true);
  expect(snapshot.price(587)).toBe(300_000);
  expect(snapshot.has(587)).toBe(true);
  expect(snapshot.price(2048)).toBe(500_000);
  expect(snapshot.has(2048)).toBe(true);
  expect(snapshot.price(9999)).toBeUndefined();
  expect(snapshot.has(9999)).toBe(true);
  expect(snapshot.has(12345)).toBe(false);
});

test("Pricer caches settled answers (including undefined) and deduplicates in-flight calls", async () => {
  let resolveBulk!: (map: ReadonlyMap<number, number>) => void;
  const bulkAll = vi.fn<BulkPriceSource["all"]>(
    () =>
      new Promise((resolve) => {
        resolveBulk = resolve;
      }),
  );
  let resolveFallback!: (price: number | undefined) => void;
  const fallbackPrice = vi.fn<TypePriceSource["price"]>(
    () =>
      new Promise((resolve) => {
        resolveFallback = resolve;
      }),
  );
  const pricer = new Pricer([{ all: bulkAll }, { price: fallbackPrice }]);

  const first = pricer.price(10);
  const second = pricer.price(10);
  const missing = pricer.price(20);
  const missingAgain = pricer.price(20);
  expect(bulkAll).toHaveBeenCalledTimes(1);
  expect(fallbackPrice).not.toHaveBeenCalled();

  resolveBulk(new Map([[10, 1_000]]));
  await expect(Promise.all([first, second])).resolves.toEqual([1_000, 1_000]);
  expect(fallbackPrice).toHaveBeenCalledTimes(1);
  expect(fallbackPrice).toHaveBeenCalledWith(20);

  resolveFallback(undefined);
  await expect(Promise.all([missing, missingAgain])).resolves.toEqual([undefined, undefined]);

  // Subsequent lookups hit the cache without re-fetching.
  await expect(pricer.price(10)).resolves.toBe(1_000);
  await expect(pricer.price(20)).resolves.toBeUndefined();
  expect(bulkAll).toHaveBeenCalledTimes(1);
  expect(fallbackPrice).toHaveBeenCalledTimes(1);
});

test("Pricer notifies subscribers with new immutable snapshots", async () => {
  const bulk: BulkPriceSource = { all: async () => new Map([[1, 100]]) };
  const fallback: TypePriceSource = { price: async (id) => (id === 2 ? 200 : undefined) };
  const pricer = new Pricer([bulk, fallback]);

  const listener = vi.fn<() => void>();
  const unsubscribe = pricer.subscribe(listener);

  const initial = pricer.getSnapshot();
  expect(initial.ready).toBe(false);
  expect(initial.price(1)).toBeUndefined();

  await pricer.warm();
  expect(listener).toHaveBeenCalledTimes(1);
  const afterBulk = pricer.getSnapshot();
  expect(afterBulk).not.toBe(initial);
  expect(initial.ready).toBe(false);
  expect(initial.price(1)).toBeUndefined();
  expect(afterBulk.ready).toBe(true);
  expect(afterBulk.price(1)).toBe(100);
  expect(afterBulk.price(2)).toBeUndefined();

  await pricer.price(2);
  expect(listener).toHaveBeenCalledTimes(2);
  const afterFallback = pricer.getSnapshot();
  expect(afterFallback).not.toBe(afterBulk);
  expect(afterBulk.price(2)).toBeUndefined();
  expect(afterFallback.price(2)).toBe(200);

  unsubscribe();
  await pricer.price(3);
  expect(listener).toHaveBeenCalledTimes(2);
});

test("a failed lookup rejects, does not cache the failure, and can be retried", async () => {
  const bulkAll = vi
    .fn<BulkPriceSource["all"]>()
    .mockRejectedValueOnce(new Error("esi down"))
    .mockResolvedValueOnce(new Map([[1, 100]]));
  const fallbackPrice = vi
    .fn<TypePriceSource["price"]>()
    .mockRejectedValueOnce(new Error("zkill down"))
    .mockResolvedValueOnce(500);
  const pricer = new Pricer([{ all: bulkAll }, { price: fallbackPrice }]);

  const listener = vi.fn<() => void>();
  pricer.subscribe(listener);

  await expect(pricer.price(1)).rejects.toThrow("esi down");
  expect(pricer.getSnapshot().ready).toBe(false);
  expect(listener).not.toHaveBeenCalled();

  await expect(pricer.price(1)).resolves.toBe(100);
  expect(listener).toHaveBeenCalledTimes(1);

  await expect(pricer.price(2)).rejects.toThrow("zkill down");
  expect(pricer.getSnapshot().has(2)).toBe(false);
  expect(listener).toHaveBeenCalledTimes(1);

  await expect(pricer.price(2)).resolves.toBe(500);
  expect(pricer.getSnapshot().has(2)).toBe(true);
  expect(pricer.getSnapshot().price(2)).toBe(500);
  expect(listener).toHaveBeenCalledTimes(2);
});

test("request reports errors to onError and loads unsettled types in the background", async () => {
  const onError = vi.fn<(error: unknown) => void>();
  const bulk: BulkPriceSource = { all: async () => new Map([[1, 100]]) };
  const fallbackPrice = vi
    .fn<TypePriceSource["price"]>()
    .mockRejectedValueOnce(new Error("boom"))
    .mockResolvedValueOnce(200);
  const pricer = new Pricer([bulk, { price: fallbackPrice }], { onError });

  pricer.request([1, 2]);
  await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
  expect(onError.mock.calls[0]?.[0]).toMatchObject({ message: "boom" });
  expect(pricer.getSnapshot().price(1)).toBe(100);
  expect(pricer.getSnapshot().has(2)).toBe(false);

  pricer.request([2]);
  await vi.waitFor(() => expect(pricer.getSnapshot().price(2)).toBe(200));
  expect(fallbackPrice).toHaveBeenCalledTimes(2);
});

test("a bulk-only pricer settles missing types once loaded", async () => {
  const pricer = new Pricer([{ all: async () => new Map([[1, 100]]) }]);

  await pricer.warm();
  const snapshot = pricer.getSnapshot();
  expect(snapshot.ready).toBe(true);
  expect(snapshot.has(1)).toBe(true);
  expect(snapshot.price(1)).toBe(100);
  expect(snapshot.has(999)).toBe(true);
  expect(snapshot.price(999)).toBeUndefined();
});

test("a per-type-only pricer is ready immediately and an empty pricer is never ready", async () => {
  const empty = new Pricer([]);
  expect(empty.getSnapshot().ready).toBe(false);
  expect(empty.getSnapshot().has(1)).toBe(false);
  await expect(empty.price(1)).resolves.toBeUndefined();

  const perType = new Pricer([{ price: async (id) => id * 10 }]);
  expect(perType.getSnapshot().ready).toBe(true);
  expect(perType.getSnapshot().has(5)).toBe(false);
  await expect(perType.price(5)).resolves.toBe(50);
  expect(perType.getSnapshot().has(5)).toBe(true);
  expect(perType.getSnapshot().price(5)).toBe(50);
});

test("clear discards cached prices and ignores stale in-flight responses", async () => {
  let resolveFirst!: (price: number | undefined) => void;
  const fallbackPrice = vi
    .fn<TypePriceSource["price"]>()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    )
    .mockResolvedValueOnce(900);
  const pricer = new Pricer([{ price: fallbackPrice }]);

  const pending = pricer.price(1);
  pricer.clear();
  resolveFirst(100);
  await expect(pending).resolves.toBe(100);

  // The stale response must not populate the cleared cache.
  expect(pricer.getSnapshot().has(1)).toBe(false);
  expect(pricer.getSnapshot().price(1)).toBeUndefined();

  await expect(pricer.price(1)).resolves.toBe(900);
  expect(pricer.getSnapshot().price(1)).toBe(900);
});
