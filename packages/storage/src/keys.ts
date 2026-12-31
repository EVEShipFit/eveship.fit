import type { RecordKey, RecordKeyPart } from "./types.js";

/** Whether `value` is a composite `RecordKey` of strings and numbers. */
export function isRecordKey(value: unknown): value is RecordKey {
  return Array.isArray(value) && value.every((part) => typeof part === "string" || typeof part === "number");
}

/** Whether two composite keys have identical parts. */
export function sameRecordKey(a: RecordKey, b: RecordKey): boolean {
  return a.length === b.length && a.every((part, index) => part === b[index]);
}

/** Whether `key` begins with every part of `prefix`. */
export function hasRecordKeyPrefix(key: RecordKey, prefix: RecordKey): boolean {
  return key.length >= prefix.length && prefix.every((part, index) => key[index] === part);
}

/** Compares two composite keys in IndexedDB order: numbers before strings, then lexicographically. */
export function compareRecordKeys(a: RecordKey, b: RecordKey): number {
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index++) {
    const order = comparePart(a[index]!, b[index]!);
    if (order !== 0) return order;
  }
  return a.length - b.length;
}

function comparePart(a: RecordKeyPart, b: RecordKeyPart): number {
  if (typeof a === typeof b) {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
  }
  return typeof a === "number" ? -1 : 1;
}
