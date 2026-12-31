import type { Fit } from "@eveshipfit/fitting";

import { DEFAULT_DAMAGE_PROFILES_KEY, DamageProfiles } from "./damage-profiles.js";
import { hasRecordKeyPrefix, isRecordKey } from "./keys.js";
import { LocalFits } from "./local-fits.js";
import { memoryLockProvider } from "./memory.js";
import type {
  ChangeChannel,
  KeyValueStorage,
  LockProvider,
  RecordEntry,
  RecordKey,
  RecordMutation,
  RecordStore,
  SecretStorage,
} from "./types.js";

export interface IndexedDbRecordStoreOptions {
  /** `indexedDB` when left out. */
  factory?: IDBFactory;
  /** The IndexedDB database name; `"eveshipfit"` when left out. */
  database?: string;
  /** The object store name inside the database; `"fits"` when left out. */
  store?: string;
  /** The database schema version; `1` when left out. */
  version?: number;
}

/** A `RecordStore` backed by IndexedDB. */
export function indexedDbRecordStore<T>({
  factory,
  database = "eveshipfit",
  store: storeName = "fits",
  version = 1,
}: IndexedDbRecordStoreOptions = {}): RecordStore<T> {
  const db = openDatabase(factory, database, storeName, version);
  // Prevent unhandled rejection before the first read or write awaits `db`.
  db.catch(() => {});

  return {
    async all(): Promise<readonly RecordEntry<T>[]> {
      const store = (await db).transaction(storeName).objectStore(storeName);
      const [keys, values] = await Promise.all([requestResult(store.getAllKeys()), requestResult<T[]>(store.getAll())]);
      const entries: RecordEntry<T>[] = [];
      for (let index = 0; index < keys.length; index++) {
        const key = keys[index];
        if (isRecordKey(key)) entries.push({ key, value: values[index]! });
      }
      return entries;
    },

    async get(key: RecordKey): Promise<T | undefined> {
      const store = (await db).transaction(storeName).objectStore(storeName);
      return requestResult<T | undefined>(store.get([...key]));
    },

    async put(key: RecordKey, value: T): Promise<void> {
      const tx = (await db).transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(value, [...key]);
      await finishTransaction(tx);
    },

    async delete(key: RecordKey): Promise<void> {
      const tx = (await db).transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete([...key]);
      await finishTransaction(tx);
    },

    async batch(operations: readonly RecordMutation<T>[]): Promise<void> {
      if (operations.length === 0) return;
      const tx = (await db).transaction(storeName, "readwrite");
      applyMutations(tx.objectStore(storeName), operations);
      await finishTransaction(tx);
    },

    async close(): Promise<void> {
      (await db.catch(() => undefined))?.close();
    },
  };
}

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

/** A `LockProvider` backed by `navigator.locks`, falling back to in-process locking when unavailable. */
export function webLockProvider(
  locks: Pick<LockManager, "request"> | undefined = globalThis.navigator?.locks,
): LockProvider {
  if (locks === undefined) return memoryLockProvider();
  return {
    request: (name, task) => locks.request(name, () => task()),
  };
}

/** A `ChangeChannel` backed by `BroadcastChannel`. */
export function broadcastChangeChannel(name: string): ChangeChannel {
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(name) : undefined;
  const listeners = new Set<() => void>();
  const onMessage = () => {
    for (const listener of listeners) listener();
  };
  channel?.addEventListener("message", onMessage);

  return {
    notify() {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- A BroadcastChannel has no target origin.
      channel?.postMessage(null);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    close() {
      listeners.clear();
      channel?.removeEventListener("message", onMessage);
      channel?.close();
    },
  };
}

export interface StorageChangeChannelOptions {
  /** The Web Storage area to filter for; `localStorage` when left out. */
  storage?: Storage;
  /** Event target emitting `storage` events; `globalThis` when left out. */
  target?: Pick<EventTarget, "addEventListener" | "removeEventListener">;
}

/** A `ChangeChannel` driven by browser `storage` events for `key`. */
export function storageChangeChannel(key: string, options: StorageChangeChannelOptions = {}): ChangeChannel {
  const listeners = new Set<() => void>();
  const area = options.storage ?? safeStorage(() => globalThis.localStorage);
  const target = options.target ?? globalThis;
  const onStorage = (event: Event) => {
    const storageEvent = event as StorageEvent;
    if (area !== undefined && storageEvent.storageArea !== null && storageEvent.storageArea !== area) return;
    if (storageEvent.key !== key && storageEvent.key !== null) return;
    for (const listener of listeners) listener();
  };
  let listening = false;

  const detach = () => {
    if (!listening || typeof target.removeEventListener !== "function") return;
    target.removeEventListener("storage", onStorage);
    listening = false;
  };

  return {
    // Web Storage dispatches `storage` events to other tabs automatically on write.
    notify() {},
    subscribe(listener) {
      if (!listening && typeof target.addEventListener === "function") {
        target.addEventListener("storage", onStorage);
        listening = true;
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) detach();
      };
    },
    close() {
      listeners.clear();
      detach();
    },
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

export interface WebLocalFitsOptions {
  /** `indexedDB` when left out. */
  factory?: IDBFactory;
  /** The database name, also the channel other tabs hear changes on. */
  name?: string;
}

/** Creates a `LocalFits` backed by IndexedDB, `BroadcastChannel`, and persistent browser storage. */
export function webLocalFits({ factory, name = "eveshipfit" }: WebLocalFitsOptions = {}): LocalFits {
  return new LocalFits({
    store: indexedDbRecordStore<Fit>({ factory, database: name, store: "fits" }),
    channel: broadcastChangeChannel(name),
    onSave: () => {
      void requestPersistentStorage();
    },
  });
}

export interface WebDamageProfilesOptions {
  /** `localStorage` when left out. */
  storage?: Storage;
  key?: string;
}

/** Creates a `DamageProfiles` backed by Web Storage and cross-tab `storage` events. */
export function webDamageProfiles({
  storage,
  key = DEFAULT_DAMAGE_PROFILES_KEY,
}: WebDamageProfilesOptions = {}): DamageProfiles {
  const area = storage ?? safeStorage(() => globalThis.localStorage);
  return new DamageProfiles({
    storage: area === undefined ? undefined : webKeyValueStorage(area),
    channel: area === undefined ? undefined : storageChangeChannel(key, { storage: area }),
    key,
  });
}

async function openDatabase(
  factory: IDBFactory | undefined,
  database: string,
  storeName: string,
  version: number,
): Promise<IDBDatabase> {
  const idb = factory ?? globalThis.indexedDB;
  if (idb === undefined) throw new Error("IndexedDB is not available");
  const request = idb.open(database, version);
  request.addEventListener("upgradeneeded", () => {
    if (!request.result.objectStoreNames.contains(storeName)) {
      request.result.createObjectStore(storeName);
    }
  });
  return requestResult(request);
}

function applyMutations<T>(store: IDBObjectStore, operations: readonly RecordMutation<T>[], index = 0): void {
  for (let i = index; i < operations.length; i++) {
    const operation = operations[i]!;
    if (operation.type === "put") {
      store.put(operation.value, [...operation.key]);
    } else if (operation.type === "delete") {
      store.delete([...operation.key]);
    } else {
      const keys = store.getAllKeys();
      keys.addEventListener("success", () => {
        for (const key of keys.result) {
          if (isRecordKey(key) && hasRecordKeyPrefix(key, operation.prefix)) store.delete(key);
        }
        applyMutations(store, operations, i + 1);
      });
      return;
    }
  }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error));
  });
}

function finishTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve());
    transaction.addEventListener("error", () => reject(transaction.error));
    transaction.addEventListener("abort", () => reject(transaction.error));
  });
}

function safeStorage(read: () => Storage | undefined): Storage | undefined {
  try {
    return read();
  } catch (error) {
    console.error(error);
    return undefined;
  }
}
