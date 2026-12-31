import { compareRecordKeys, hasRecordKeyPrefix } from "../keys.js";
import type { RecordEntry, RecordKey, RecordMutation, RecordStore } from "../types.js";

/** An in-memory `RecordStore`, optionally seeded with initial entries. */
export function memoryRecordStore<T>(initial?: Iterable<RecordEntry<T>>): RecordStore<T> {
  const items = new Map<string, RecordEntry<T>>();
  if (initial !== undefined) {
    for (const entry of initial) {
      items.set(serializeKey(entry.key), { key: [...entry.key], value: entry.value });
    }
  }

  return {
    all: async () => [...items.values()].toSorted((a, b) => compareRecordKeys(a.key, b.key)),
    get: async (key) => items.get(serializeKey(key))?.value,
    put: async (key, value) => {
      items.set(serializeKey(key), { key: [...key], value });
    },
    delete: async (key) => {
      items.delete(serializeKey(key));
    },
    batch: async (operations: readonly RecordMutation<T>[]) => {
      for (const operation of operations) {
        if (operation.type === "put") {
          items.set(serializeKey(operation.key), { key: [...operation.key], value: operation.value });
        } else if (operation.type === "delete") {
          items.delete(serializeKey(operation.key));
        } else {
          for (const [serialized, entry] of items) {
            if (hasRecordKeyPrefix(entry.key, operation.prefix)) items.delete(serialized);
          }
        }
      }
    },
  };
}

function serializeKey(key: RecordKey): string {
  return JSON.stringify(key);
}
