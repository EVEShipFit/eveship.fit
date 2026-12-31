/** Synchronous string key-value store (such as Web Storage, a file-backed map, or memory). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Async storage for sensitive values such as OAuth refresh tokens (for example an OS keychain or Web Storage). */
export interface SecretStorage {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** One segment of a composite `RecordKey`. */
export type RecordKeyPart = string | number;

/** A composite key identifying a record in a `RecordStore`. */
export type RecordKey = readonly RecordKeyPart[];

/** A key and its stored value in a `RecordStore`. */
export interface RecordEntry<T> {
  readonly key: RecordKey;
  readonly value: T;
}

/** One write operation inside `RecordStore.batch`. */
export type RecordMutation<T> =
  | { readonly type: "put"; readonly key: RecordKey; readonly value: T }
  | { readonly type: "delete"; readonly key: RecordKey }
  | { readonly type: "deletePrefix"; readonly prefix: RecordKey };

/** Async structured record store keyed by composite tuples (such as IndexedDB, SQLite, or memory). */
export interface RecordStore<T> {
  /** Every stored entry, ordered by key. */
  all(): Promise<readonly RecordEntry<T>[]>;
  /** The stored value for `key`, or undefined if absent. */
  get(key: RecordKey): Promise<T | undefined>;
  /** Stores `value` at `key`, replacing any existing entry. */
  put(key: RecordKey, value: T): Promise<void>;
  /** Removes the entry at `key`, if present. */
  delete(key: RecordKey): Promise<void>;
  /** Applies a sequence of mutations in order, atomically where the backend supports transactions. */
  batch(operations: readonly RecordMutation<T>[]): Promise<void>;
  /** Releases underlying resources such as an open database connection. */
  close?(): Promise<void>;
}

/** Coordinates exclusive async work across tabs or processes by lock name. */
export interface LockProvider {
  request<T>(name: string, task: () => Promise<T>): Promise<T>;
}

/** Notifies other instances (such as other browser tabs) when stored data changes. */
export interface ChangeChannel {
  /** Broadcasts that stored data changed. */
  notify(): void;
  /** Runs `listener` when another instance notifies this channel; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Releases underlying resources such as a `BroadcastChannel` or event listener. */
  close?(): void;
}
