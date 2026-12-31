import { hasRecordKeyPrefix, isRecordKey } from "../keys.js";
import type { RecordEntry, RecordKey, RecordMutation, RecordStore } from "../types.js";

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
