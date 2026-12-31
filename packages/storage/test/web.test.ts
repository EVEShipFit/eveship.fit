import type { Fit } from "@eveshipfit/fitting";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, expect, test, vi } from "vitest";

import { LocalFits } from "../src/index.js";
import {
  broadcastChannel,
  damageProfiles,
  keyValueStorage,
  localFits,
  lockProvider,
  recordStore,
  requestPersistentStorage,
  secretStorage,
  storageChannel,
  type WebLocalFitsOptions,
} from "../src/web/index.js";

const opened: LocalFits[] = [];
let databases = 0;

function database(): Required<WebLocalFitsOptions> {
  return { factory: new IDBFactory(), name: `fits-${++databases}` };
}

function open(options: WebLocalFitsOptions): LocalFits {
  const fits = localFits(options);
  opened.push(fits);
  return fits;
}

afterEach(async () => {
  await Promise.all(opened.splice(0).map((fits) => fits.close()));
});

const brawler: Fit = { name: "Brawler", ship: { type_id: 587 }, items: [] };
const kiter: Fit = { name: "Kiter", ship: { type_id: 587 }, items: [] };
const em = { em: 1, thermal: 0, kinetic: 0, explosive: 0 };

function fakeStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

test("recordStore supports put, get, delete, ordered all, and atomic batch in IndexedDB", async () => {
  const factory = new IDBFactory();
  const store = recordStore<string>({ factory, database: "records-test", store: "records" });
  try {
    await store.put(["local", 587, "Kiter"], "k");
    await store.put(["local", 587, "Brawler"], "b");
    await store.put([1, 2], "c2");
    await store.put([1, 1], "c1");
    await store.put([2, 1], "other");

    expect(await store.get([1, 2])).toBe("c2");
    expect(await store.get([9, 9])).toBeUndefined();
    expect(await store.all()).toEqual([
      { key: [1, 1], value: "c1" },
      { key: [1, 2], value: "c2" },
      { key: [2, 1], value: "other" },
      { key: ["local", 587, "Brawler"], value: "b" },
      { key: ["local", 587, "Kiter"], value: "k" },
    ]);

    await store.batch([
      { type: "deletePrefix", prefix: [1] },
      { type: "put", key: [1, 3], value: "c3" },
      { type: "delete", key: ["local", 587, "Kiter"] },
    ]);
    expect(await store.all()).toEqual([
      { key: [1, 3], value: "c3" },
      { key: [2, 1], value: "other" },
      { key: ["local", 587, "Brawler"], value: "b" },
    ]);
  } finally {
    await store.close?.();
  }
});

test("localFits persists fits in IndexedDB and syncs across tabs over BroadcastChannel", async () => {
  const db = database();
  const one = open(db);
  const other = open(db);
  expect(one).toBeInstanceOf(LocalFits);

  await one.save(brawler);
  await other.save(kiter);

  await vi.waitFor(() => expect(one.list()).toEqual([brawler, kiter]));
  expect(other.list()).toEqual([brawler, kiter]);

  const reopened = open(db);
  await vi.waitFor(() => expect(reopened.list()).toEqual([brawler, kiter]));
});

test("localFits handles character fit replacement and removal in IndexedDB", async () => {
  const db = database();
  const fits = open(db);
  await fits.save(brawler);
  await fits.setCharacterFits(
    90000001,
    new Map([
      [1, brawler],
      [2, kiter],
    ]),
  );
  await fits.setCharacterFits(90000001, new Map([[2, kiter]]));
  await fits.addCharacterFit(90000001, 3, brawler, 2);

  const reopened = open(db);
  await vi.waitFor(() => expect(reopened.list(90000001)).toEqual([brawler]));
  expect(reopened.list()).toEqual([brawler]);
});

test("localFits migrates legacy IndexedDB 'browser' keys to 'local'", async () => {
  const db = database();
  const raw = recordStore<Fit>({ factory: db.factory, database: db.name, store: "fits" });
  try {
    await raw.put(["browser", 587, "Brawler"], brawler);
    await raw.put(["browser", 587, "Kiter"], kiter);
    await raw.put([90000001, 1], brawler);
  } finally {
    await raw.close?.();
  }

  const fits = open(db);
  await vi.waitFor(() => expect(fits.list()).toEqual([brawler, kiter]));
  expect(fits.list(90000001)).toEqual([brawler]);

  const check = recordStore<Fit>({ factory: db.factory, database: db.name, store: "fits" });
  try {
    expect(await check.all()).toEqual([
      { key: [90000001, 1], value: brawler },
      { key: ["local", 587, "Brawler"], value: brawler },
      { key: ["local", 587, "Kiter"], value: kiter },
    ]);
  } finally {
    await check.close?.();
  }
});

test("localFits works in memory where the browser blocks IndexedDB", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const blocked = {
    open: () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    },
  } as unknown as IDBFactory;
  const fits = open({ factory: blocked, name: "blocked" });

  await expect(fits.save(brawler)).rejects.toThrow("insecure");
  expect(fits.list()).toEqual([brawler]);
});

test("keyValueStorage and secretStorage adapt Web Storage", async () => {
  const raw = fakeStorage();
  const kv = keyValueStorage(raw);
  kv.setItem("a", "1");
  expect(kv.getItem("a")).toBe("1");
  kv.removeItem("a");
  expect(kv.getItem("a")).toBeNull();

  const secrets = secretStorage(kv);
  await secrets.set("refresh", "secret");
  expect(await secrets.get("refresh")).toBe("secret");
  await secrets.remove("refresh");
  expect(await secrets.get("refresh")).toBeUndefined();
});

test("lockProvider delegates to navigator.locks and falls back in memory when unavailable", async () => {
  const seen: string[] = [];
  const fakeLocks = {
    request: async <T>(name: string, callback: () => Promise<T>) => {
      seen.push(name);
      return callback();
    },
  } as Pick<LockManager, "request">;

  const locks = lockProvider(fakeLocks);
  expect(await locks.request("esi:1", async () => "ok")).toBe("ok");
  expect(seen).toEqual(["esi:1"]);

  const fallback = lockProvider(undefined);
  expect(await fallback.request("esi:2", async () => "in-memory")).toBe("in-memory");
});

test("broadcastChannel relays notifications between open channels", async () => {
  const name = `channel-${++databases}`;
  const one = broadcastChannel(name);
  const other = broadcastChannel(name);
  const onOther = vi.fn<() => void>();
  other.subscribe(onOther);

  try {
    one.notify();
    await vi.waitFor(() => expect(onOther).toHaveBeenCalledOnce());
  } finally {
    one.close?.();
    other.close?.();
  }
});

test("storageChannel reacts to matching storage events and detaches on close", () => {
  const area = fakeStorage();
  const otherArea = fakeStorage();
  const target = new EventTarget();
  const channel = storageChannel("k", { storage: area, target });
  const listener = vi.fn<() => void>();
  channel.subscribe(listener);

  const dispatch = (key: string | null, storageArea: Storage | null) => {
    const event = new Event("storage");
    Object.defineProperties(event, {
      key: { value: key },
      storageArea: { value: storageArea },
    });
    target.dispatchEvent(event);
  };

  dispatch("other", area);
  dispatch("k", otherArea);
  expect(listener).not.toHaveBeenCalled();

  dispatch("k", area);
  expect(listener).toHaveBeenCalledOnce();

  dispatch(null, area);
  expect(listener).toHaveBeenCalledTimes(2);

  channel.close?.();
  dispatch("k", area);
  expect(listener).toHaveBeenCalledTimes(2);
});

test("damageProfiles persists to Web Storage", () => {
  const storage = fakeStorage();
  const profiles = damageProfiles({ storage });
  profiles.save({ name: "EM", profile: em });
  profiles.close();

  const again = damageProfiles({ storage });
  expect(again.list()).toEqual([{ name: "EM", profile: em }]);
  again.close();
});

test("requestPersistentStorage calls navigator.storage.persist and swallows errors", async () => {
  expect(await requestPersistentStorage({ persist: async () => true })).toBe(true);
  expect(await requestPersistentStorage({ persist: async () => false })).toBe(false);
  expect(
    await requestPersistentStorage({
      persist: async () => {
        throw new Error("denied");
      },
    }),
  ).toBe(false);
  expect(await requestPersistentStorage(undefined)).toBe(false);
});
