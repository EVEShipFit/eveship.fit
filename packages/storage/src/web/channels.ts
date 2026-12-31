import type { ChangeChannel } from "../types.js";
import { safeStorage } from "./storage.js";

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
