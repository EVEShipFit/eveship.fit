import { lockProvider as memoryLockProvider } from "../memory/locks.js";
import type { LockProvider } from "../types.js";

/** A `LockProvider` backed by `navigator.locks`, falling back to in-process locking when unavailable. */
export function lockProvider(
  locks: Pick<LockManager, "request"> | undefined = globalThis.navigator?.locks,
): LockProvider {
  if (locks === undefined) return memoryLockProvider();
  return {
    request: (name, task) => locks.request(name, () => task()),
  };
}
