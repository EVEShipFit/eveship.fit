import type { KeyValueStorage, SecretStorage } from "../types.js";

/** An in-memory `KeyValueStorage`, optionally seeded with initial entries. */
export function memoryKeyValueStorage(initial?: Iterable<readonly [string, string]>): KeyValueStorage {
  const items = new Map<string, string>(initial);
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

/** An in-memory `SecretStorage`, optionally seeded with initial entries. */
export function memorySecretStorage(initial?: Iterable<readonly [string, string]>): SecretStorage {
  const items = new Map<string, string>(initial);
  return {
    get: async (key) => items.get(key),
    set: async (key, value) => void items.set(key, value),
    remove: async (key) => void items.delete(key),
  };
}
