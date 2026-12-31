import { compareRecordKeys, hasRecordKeyPrefix } from "./keys.js";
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

/** An in-process `LockProvider` that queues concurrent tasks sharing a lock name. */
export function memoryLockProvider(): LockProvider {
  const tails = new Map<string, Promise<unknown>>();
  return {
    async request<T>(name: string, task: () => Promise<T>): Promise<T> {
      const previous = tails.get(name) ?? Promise.resolve();
      let release!: () => void;
      const current = new Promise<void>((resolve) => {
        release = resolve;
      });
      const tail = previous.then(() => current);
      tails.set(name, tail);
      await previous;
      try {
        return await task();
      } finally {
        release();
        if (tails.get(name) === tail) tails.delete(name);
      }
    },
  };
}

/** In-memory broadcast bus for multi-instance change sync (matching `BroadcastChannel` semantics). */
export class MemoryChangeHub {
  readonly #endpoints = new Set<Set<() => void>>();

  /** Creates a channel endpoint; `notify()` on one endpoint reaches every other open endpoint on this hub. */
  channel(): ChangeChannel {
    const listeners = new Set<() => void>();
    this.#endpoints.add(listeners);
    return {
      notify: () => {
        for (const other of this.#endpoints) {
          if (other === listeners) continue;
          for (const listener of other) listener();
        }
      },
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      close: () => {
        listeners.clear();
        this.#endpoints.delete(listeners);
      },
    };
  }

  /** Broadcasts a change to every open endpoint on this hub. */
  notify(): void {
    for (const listeners of this.#endpoints) {
      for (const listener of listeners) listener();
    }
  }
}

/** A standalone in-memory `ChangeChannel` where `notify()` invokes its own subscribers. */
export function memoryChangeChannel(): ChangeChannel {
  const listeners = new Set<() => void>();
  return {
    notify: () => {
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    close: () => {
      listeners.clear();
    },
  };
}

function serializeKey(key: RecordKey): string {
  return JSON.stringify(key);
}
