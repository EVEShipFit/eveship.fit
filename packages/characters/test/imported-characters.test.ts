import * as memory from "@eveshipfit/storage/memory";
import { expect, test, vi } from "vitest";

import { DEFAULT_IMPORTED_CHARACTERS_KEY, ImportedCharacters } from "../src/index.js";

const GUNNERY = 3300;

test("imported characters are kept, by name", () => {
  const storage = memory.keyValueStorage();
  const characters = new ImportedCharacters({ storage });
  const listener = vi.fn<() => void>();
  characters.subscribe(listener);

  const zed = characters.add({ name: "Zed", skills: { [GUNNERY]: 5 }, updated: 1 });
  const amy = characters.add({ name: "Amy", characterId: 90000001, skills: { [GUNNERY]: 1 }, updated: 2 });

  expect(amy).toBe("link:90000001");
  expect(zed).toMatch(/^list:/);
  expect(listener).toHaveBeenCalledTimes(2);
  expect(new ImportedCharacters({ storage }).list().map((one) => one.name)).toEqual(["Amy", "Zed"]);
});

test("stored entries that are not characters are left out", () => {
  const storage = memory.keyValueStorage();
  storage.setItem(
    DEFAULT_IMPORTED_CHARACTERS_KEY,
    JSON.stringify([{ id: "list:1" }, null, { id: "list:2", name: "Amy", skills: {}, updated: 1 }]),
  );
  expect(new ImportedCharacters({ storage }).list().map((one) => one.name)).toEqual(["Amy"]);
});

test("a link of the same character replaces it, a skill list never does", () => {
  const characters = new ImportedCharacters({ storage: memory.keyValueStorage() });

  characters.add({ name: "Amy", characterId: 90000001, skills: { [GUNNERY]: 1 }, updated: 1 });
  characters.add({ name: "Amy", characterId: 90000001, skills: { [GUNNERY]: 2 }, updated: 2 });
  const first = characters.add({ name: "Zed", skills: {}, updated: 3 });
  const second = characters.add({ name: "Zed", skills: {}, updated: 3 });

  expect(first).not.toBe(second);
  expect(characters.list()).toHaveLength(3);
  expect(characters.list()[0]).toMatchObject({ skills: { [GUNNERY]: 2 }, updated: 2 });

  characters.remove(first);
  expect(characters.list().map((one) => one.id)).toEqual(["link:90000001", second]);
});

test("a change channel syncs imported characters across instances until closed", () => {
  const storage = memory.keyValueStorage();
  const hub = new memory.ChangeHub();
  const first = new ImportedCharacters({ storage, channel: hub.channel() });
  const second = new ImportedCharacters({ storage, channel: hub.channel() });
  const listener = vi.fn<() => void>();
  second.subscribe(listener);

  const id = first.add({ name: "Amy", skills: { [GUNNERY]: 3 }, updated: 1 });
  expect(second.list().map((one) => one.name)).toEqual(["Amy"]);
  expect(listener).toHaveBeenCalledTimes(1);

  second.close();
  first.remove(id);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(second.list().map((one) => one.name)).toEqual(["Amy"]);
  first.close();
});
