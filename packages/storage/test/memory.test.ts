import { expect, test, vi } from "vitest";

import { compareRecordKeys, hasRecordKeyPrefix, isRecordKey, sameRecordKey } from "../src/index.js";
import {
  ChangeHub,
  changeChannel,
  keyValueStorage,
  lockProvider,
  recordStore,
  secretStorage,
} from "../src/memory/index.js";

test("record key helpers compare, match, and validate keys", () => {
  expect(isRecordKey(["browser", 587, "Brawler"])).toBe(true);
  expect(isRecordKey([90000001, 1])).toBe(true);
  expect(isRecordKey(["ok", null])).toBe(false);
  expect(isRecordKey("not-an-array")).toBe(false);

  expect(sameRecordKey([1, "a"], [1, "a"])).toBe(true);
  expect(sameRecordKey([1, "a"], [1, "b"])).toBe(false);
  expect(sameRecordKey([1], [1, "a"])).toBe(false);

  expect(hasRecordKeyPrefix([90000001, 1], [90000001])).toBe(true);
  expect(hasRecordKeyPrefix([90000001, 1], [90000002])).toBe(false);
  expect(hasRecordKeyPrefix([90000001], [90000001, 1])).toBe(false);

  const sorted = [["browser", 587, "Kiter"], [2, 1], ["browser", 587, "Brawler"], [1, 2], [1, 1], [1]].toSorted(
    compareRecordKeys,
  );
  expect(sorted).toEqual([[1], [1, 1], [1, 2], [2, 1], ["browser", 587, "Brawler"], ["browser", 587, "Kiter"]]);
});

test("keyValueStorage gets, sets, and removes string values", () => {
  const storage = keyValueStorage([["existing", "1"]]);
  expect(storage.getItem("existing")).toBe("1");
  expect(storage.getItem("missing")).toBeNull();

  storage.setItem("key", "value");
  expect(storage.getItem("key")).toBe("value");

  storage.removeItem("key");
  expect(storage.getItem("key")).toBeNull();
});

test("secretStorage gets, sets, and removes secrets asynchronously", async () => {
  const secrets = secretStorage([["token", "abc"]]);
  expect(await secrets.get("token")).toBe("abc");
  expect(await secrets.get("missing")).toBeUndefined();

  await secrets.set("other", "xyz");
  expect(await secrets.get("other")).toBe("xyz");

  await secrets.remove("other");
  expect(await secrets.get("other")).toBeUndefined();
});

test("recordStore supports put, get, delete, ordered all, and atomic batch", async () => {
  const store = recordStore<string>();
  await store.put(["browser", 587, "Kiter"], "k");
  await store.put(["browser", 587, "Brawler"], "b");
  await store.put([1, 2], "c2");
  await store.put([1, 1], "c1");
  await store.put([2, 1], "other");

  expect(await store.get([1, 2])).toBe("c2");
  expect(await store.get([9, 9])).toBeUndefined();
  expect(await store.all()).toEqual([
    { key: [1, 1], value: "c1" },
    { key: [1, 2], value: "c2" },
    { key: [2, 1], value: "other" },
    { key: ["browser", 587, "Brawler"], value: "b" },
    { key: ["browser", 587, "Kiter"], value: "k" },
  ]);

  await store.batch([
    { type: "deletePrefix", prefix: [1] },
    { type: "put", key: [1, 3], value: "c3" },
    { type: "delete", key: ["browser", 587, "Kiter"] },
  ]);
  expect(await store.all()).toEqual([
    { key: [1, 3], value: "c3" },
    { key: [2, 1], value: "other" },
    { key: ["browser", 587, "Brawler"], value: "b" },
  ]);
});

test("lockProvider serializes tasks sharing a lock name and allows distinct names concurrently", async () => {
  const locks = lockProvider();
  const events: string[] = [];
  let releaseFirst!: () => void;
  const holdFirst = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });

  const first = locks.request("pilot:1", async () => {
    events.push("first:start");
    await holdFirst;
    events.push("first:end");
    return 1;
  });
  const second = locks.request("pilot:1", async () => {
    events.push("second:start");
    events.push("second:end");
    return 2;
  });
  const other = locks.request("pilot:2", async () => {
    events.push("other");
    return 3;
  });

  expect(await other).toBe(3);
  expect(events).toEqual(["first:start", "other"]);

  releaseFirst();
  expect(await Promise.all([first, second])).toEqual([1, 2]);
  expect(events).toEqual(["first:start", "other", "first:end", "second:start", "second:end"]);
});

test("lockProvider releases the lock when a task throws", async () => {
  const locks = lockProvider();
  await expect(
    locks.request("pilot:1", async () => {
      throw new Error("boom");
    }),
  ).rejects.toThrow("boom");

  expect(await locks.request("pilot:1", async () => "recovered")).toBe("recovered");
});

test("ChangeHub broadcasts to other endpoints without self-echo", () => {
  const hub = new ChangeHub();
  const a = hub.channel();
  const b = hub.channel();
  const onA = vi.fn<() => void>();
  const onB = vi.fn<() => void>();
  a.subscribe(onA);
  b.subscribe(onB);

  a.notify();
  expect(onA).not.toHaveBeenCalled();
  expect(onB).toHaveBeenCalledOnce();

  hub.notify();
  expect(onA).toHaveBeenCalledOnce();
  expect(onB).toHaveBeenCalledTimes(2);

  b.close?.();
  a.notify();
  expect(onB).toHaveBeenCalledTimes(2);
});

test("changeChannel notifies its subscribers until unsubscribed or closed", () => {
  const channel = changeChannel();
  const listener = vi.fn<() => void>();
  const unsubscribe = channel.subscribe(listener);

  channel.notify();
  expect(listener).toHaveBeenCalledOnce();

  unsubscribe();
  channel.notify();
  expect(listener).toHaveBeenCalledOnce();
});
