import type { KeyValueStorage, SecretStorage } from "../types.js";

/** Wraps a Web Storage (`localStorage` or `sessionStorage`) as a `KeyValueStorage`. */
export function webKeyValueStorage(storage: Storage): KeyValueStorage {
  return {
    getItem: (key) => storage.getItem(key),
    setItem: (key, value) => storage.setItem(key, value),
    removeItem: (key) => storage.removeItem(key),
  };
}

/** `localStorage` as a `KeyValueStorage`, or undefined where the browser blocks Web Storage. */
export function localKeyValueStorage(): KeyValueStorage | undefined {
  const storage = safeStorage(() => globalThis.localStorage);
  return storage === undefined ? undefined : webKeyValueStorage(storage);
}

/** `sessionStorage` as a `KeyValueStorage`, or undefined where the browser blocks Web Storage. */
export function sessionKeyValueStorage(): KeyValueStorage | undefined {
  const storage = safeStorage(() => globalThis.sessionStorage);
  return storage === undefined ? undefined : webKeyValueStorage(storage);
}

/** Adapts a `KeyValueStorage` (such as Web Storage) to the async `SecretStorage` interface. */
export function webSecretStorage(storage: KeyValueStorage): SecretStorage {
  return {
    get: async (key) => storage.getItem(key) ?? undefined,
    set: async (key, value) => storage.setItem(key, value),
    remove: async (key) => storage.removeItem(key),
  };
}

/** Asks the browser for persistent storage via `navigator.storage.persist()`. */
export async function requestPersistentStorage(
  storage: Pick<StorageManager, "persist"> | undefined = globalThis.navigator?.storage,
): Promise<boolean> {
  if (storage?.persist === undefined) return false;
  try {
    return await storage.persist();
  } catch {
    return false;
  }
}

export function safeStorage(read: () => Storage | undefined): Storage | undefined {
  try {
    return read();
  } catch (error) {
    console.error(error);
    return undefined;
  }
}
