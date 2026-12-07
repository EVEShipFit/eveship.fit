import { expect, test, vi } from "vitest";

import { ImportedCharacters, type CharacterStorage } from "../src/index.js";

const GUNNERY = 3300;

function memoryStorage(): CharacterStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

test("imported characters are kept, by name", () => {
  const storage = memoryStorage();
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
  const storage = memoryStorage();
  storage.setItem(
    "eveshipfit.imported-characters",
    JSON.stringify([{ id: "list:1" }, null, { id: "list:2", name: "Amy", skills: {}, updated: 1 }]),
  );
  expect(new ImportedCharacters({ storage }).list().map((one) => one.name)).toEqual(["Amy"]);
});

test("a link of the same character replaces it, a skill list never does", () => {
  const characters = new ImportedCharacters({ storage: memoryStorage() });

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
