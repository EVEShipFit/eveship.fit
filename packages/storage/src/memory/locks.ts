import type { LockProvider } from "../types.js";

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
