import type { Fit } from "@eveshipfit/fitting";
import { afterEach, expect, test, vi } from "vitest";

import type { LocalFits, RecordStore } from "../src/index.js";
import { ChangeHub, localFits, recordStore, type MemoryLocalFitsOptions } from "../src/memory/index.js";

const opened: LocalFits[] = [];

function open(options?: MemoryLocalFitsOptions): LocalFits {
  const fits = localFits(options);
  opened.push(fits);
  return fits;
}

afterEach(async () => {
  await Promise.all(opened.splice(0).map((fits) => fits.close()));
});

const brawler: Fit = { name: "Brawler", ship: { type_id: 587 }, items: [] };
const kiter: Fit = { name: "Kiter", ship: { type_id: 587 }, items: [] };

test("saves and lists", async () => {
  const store = recordStore<Fit>();
  const fits = open({ store });
  const saved = [fits.save(brawler), fits.save(kiter)];
  expect(fits.list()).toEqual([brawler, kiter]);
  await Promise.all(saved);

  const again = open({ store });
  await vi.waitFor(() => expect(again.list()).toEqual([brawler, kiter]));
});

test("the same ship and name overwrites", async () => {
  const fits = open();
  await fits.save(brawler);
  const updated = { ...brawler, items: [{ type_id: 2048, slot: { type: "low", index: 0 }, state: "active" }] } as Fit;
  await fits.save(updated);

  expect(fits.list()).toEqual([updated]);
});

test("removes", async () => {
  const store = recordStore<Fit>();
  const fits = open({ store });
  await fits.save(brawler);
  await fits.save(kiter);
  await fits.remove(brawler);
  expect(fits.list()).toEqual([kiter]);

  const again = open({ store });
  await vi.waitFor(() => expect(again.list()).toEqual([kiter]));
});

test("the list only changes identity when it changes, and says so", async () => {
  const fits = open();
  const listener = vi.fn<() => void>();
  fits.subscribe(listener);

  const before = fits.list();
  expect(fits.list()).toBe(before);
  const saved = fits.save(brawler);
  expect(fits.list()).not.toBe(before);
  expect(listener).toHaveBeenCalledOnce();
  await saved;
});

test("another instance saving keeps what this one saved, and shows up here", async () => {
  const store = recordStore<Fit>();
  const hub = new ChangeHub();
  const one = open({ store, channel: hub.channel() });
  const other = open({ store, channel: hub.channel() });
  await one.save(brawler);
  await other.save(kiter);

  await vi.waitFor(() => expect(one.list()).toEqual([brawler, kiter]));
  expect(other.list()).toEqual([brawler, kiter]);
});

test("a character's fits are kept apart from local fits, by fitting ID", async () => {
  const store = recordStore<Fit>();
  const fits = open({ store });
  await fits.save(brawler);
  await fits.setCharacterFits(
    90000001,
    new Map([
      [1, kiter],
      [2, kiter],
    ]),
  );

  expect(fits.list()).toEqual([brawler]);
  expect(fits.list(90000001)).toEqual([kiter, kiter]);
  expect(fits.list(90000002)).toEqual([]);

  const again = open({ store });
  await vi.waitFor(() => expect(again.list(90000001)).toEqual([kiter, kiter]));
  expect(again.list()).toEqual([brawler]);
});

test("a character's fits replace the ones it had, and leave the others", async () => {
  const store = recordStore<Fit>();
  const fits = open({ store });
  await fits.setCharacterFits(
    90000001,
    new Map([
      [1, brawler],
      [2, kiter],
    ]),
  );
  await fits.setCharacterFits(90000002, new Map([[1, brawler]]));

  await fits.save(brawler);

  await fits.setCharacterFits(90000001, new Map([[2, kiter]]));
  await fits.setCharacterFits(90000002, new Map());

  expect(fits.list(90000001)).toEqual([kiter]);
  const again = open({ store });
  await vi.waitFor(() => expect(again.list(90000001)).toEqual([kiter]));
  expect(again.list(90000002)).toEqual([]);
  expect(again.list()).toEqual([brawler]);
});

test("works in memory when the backing store fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const error = new Error("Storage blocked");
  const blocked: RecordStore<Fit> = {
    all: async () => {
      throw error;
    },
    get: async () => {
      throw error;
    },
    put: async () => {
      throw error;
    },
    delete: async () => {
      throw error;
    },
    batch: async () => {
      throw error;
    },
  };
  const fits = open({ store: blocked });

  await expect(fits.save(brawler)).rejects.toThrow("Storage blocked");
  expect(fits.list()).toEqual([brawler]);
});

test("calls onSave when saving a local fit", async () => {
  const onSave = vi.fn<() => void>();
  const fits = open({ onSave });
  await fits.save(brawler);
  expect(onSave).toHaveBeenCalledOnce();
});

test("adds a character's fit in place of another", async () => {
  const store = recordStore<Fit>();
  const fits = open({ store });
  await fits.setCharacterFits(90000001, new Map([[1, brawler]]));

  expect(fits.fittingId(90000001, brawler)).toBe(1);
  expect(fits.fittingId(90000001, kiter)).toBeUndefined();

  await fits.addCharacterFit(90000001, 2, kiter);
  expect(fits.list(90000001)).toEqual([brawler, kiter]);

  const newer = { ...brawler, items: [] };
  await fits.addCharacterFit(90000001, 3, newer, 1);
  const reopened = open({ store });
  await vi.waitFor(() => expect(reopened.list(90000001)).toEqual([kiter, newer]));
});

test("finds a character's exact fit among those with its hull and name, and removes it", async () => {
  const fits = open();
  const other = { ...brawler, items: [{ type_id: 2048, slot: { type: "low", index: 0 }, state: "online" }] } as Fit;
  await fits.setCharacterFits(
    90000001,
    new Map([
      [1, brawler],
      [2, other],
    ]),
  );

  expect(fits.fittingId(90000001, other)).toBe(2);
  expect(fits.fittingId(90000001, { ...brawler, items: other.items.concat(other.items) })).toBe(1);

  await fits.removeCharacterFit(90000001, 2);
  expect(fits.list(90000001)).toEqual([brawler]);
});

test("migrates legacy 'browser' keys to 'local' without overwriting newer local fits", async () => {
  const store = recordStore<Fit>();
  const newerBrawler = {
    ...brawler,
    items: [{ type_id: 2048, slot: { type: "low", index: 0 }, state: "active" }],
  } as Fit;
  await store.put(["browser", 587, "Brawler"], brawler);
  await store.put(["browser", 587, "Kiter"], kiter);
  await store.put(["local", 587, "Brawler"], newerBrawler);
  await store.put([90000001, 1], brawler);

  const fits = open({ store });
  await vi.waitFor(() => expect(fits.list("local")).toEqual([newerBrawler, kiter]));
  expect(fits.list()).toEqual([newerBrawler, kiter]);
  expect(fits.list(90000001)).toEqual([brawler]);

  expect(await store.all()).toEqual([
    { key: [90000001, 1], value: brawler },
    { key: ["local", 587, "Brawler"], value: newerBrawler },
    { key: ["local", 587, "Kiter"], value: kiter },
  ]);
});
