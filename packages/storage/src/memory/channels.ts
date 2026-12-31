import type { ChangeChannel } from "../types.js";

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
