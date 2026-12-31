import type { Fit } from "@eveshipfit/fitting";

import { compareRecordKeys, sameRecordKey } from "./keys.js";
import type { ChangeChannel, RecordEntry, RecordKey, RecordMutation, RecordStore } from "./types.js";

/** Who a fit belongs to: the local store (`"local"`), or a logged-in character by its ID. */
export type FitOwner = "local" | number;

const LEGACY_LOCAL_OWNER = "browser";

export interface LocalFitsOptions {
  /** Backing record store (for example from `@eveshipfit/storage/web` or `@eveshipfit/storage/memory`). */
  store: RecordStore<Fit>;
  /** Cross-instance change notifications (such as `BroadcastChannel` on web). */
  channel?: ChangeChannel;
  /** Called when a user saves a fit (for example, to request persistent browser storage). */
  onSave?: () => void;
}

const noFits: readonly Fit[] = [];

/** Fits kept in a `RecordStore`: local fits by ship and name, character fits by ESI fitting ID. */
export class LocalFits {
  readonly #store: RecordStore<Fit>;
  readonly #channel: ChangeChannel | undefined;
  readonly #onSave: (() => void) | undefined;
  readonly #unsubscribeChannel: (() => void) | undefined;
  readonly #listeners = new Set<() => void>();
  #entries: readonly RecordEntry<Fit>[] = [];
  #lists = new Map<FitOwner, readonly Fit[]>();
  #reads = 0;
  #pendingWrites = 0;

  constructor({ store, channel, onSave }: LocalFitsOptions) {
    this.#store = store;
    this.#channel = channel;
    this.#onSave = onSave;
    this.#unsubscribeChannel = channel?.subscribe(() => void this.#reload());
    void this.#reload();
  }

  /** The fits of `owner`; local fits (`"local"`) when left out. */
  list = (owner: FitOwner = "local"): readonly Fit[] => this.#lists.get(owner) ?? noFits;

  /** The fits of every owner; the same map until the fits change. */
  lists = (): ReadonlyMap<FitOwner, readonly Fit[]> => this.#lists;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Saves the fit locally. */
  save(fit: Fit): Promise<void> {
    const key = localKey(fit);
    const index = this.#entries.findIndex((entry) => sameRecordKey(entry.key, key));
    this.#onSave?.();
    return this.#change(
      index === -1 ? [...this.#entries, { key, value: fit }] : this.#entries.with(index, { key, value: fit }),
      () => this.#store.put(key, fit),
    );
  }

  /** Removes the fit from the local store. */
  remove(fit: Fit): Promise<void> {
    const key = localKey(fit);
    return this.#change(
      this.#entries.filter((entry) => !sameRecordKey(entry.key, key)),
      () => this.#store.delete(key),
    );
  }

  /** Replaces all fits of the character with `fits`, by ESI fitting ID. */
  setCharacterFits(characterId: number, fits: ReadonlyMap<number, Fit>): Promise<void> {
    const added = [...fits]
      .toSorted(([a], [b]) => a - b)
      .map(([fittingId, fit]): RecordEntry<Fit> => ({ key: [characterId, fittingId], value: fit }));
    return this.#change([...this.#entries.filter((entry) => ownerOf(entry.key) !== characterId), ...added], () =>
      this.#store.batch([
        { type: "deletePrefix", prefix: [characterId] },
        ...added.map(({ key, value }): RecordMutation<Fit> => ({ type: "put", key, value })),
      ]),
    );
  }

  /** The ESI fitting ID of the character's `fit`, or else of its fit with that hull and name. */
  fittingId(characterId: number, fit: Fit): number | undefined {
    const owned = this.#entries.filter(({ key }) => ownerOf(key) === characterId);
    const entry =
      owned.find((one) => JSON.stringify(one.value) === JSON.stringify(fit)) ??
      owned.find((one) => one.value.ship.type_id === fit.ship.type_id && one.value.name === fit.name);
    return entry === undefined ? undefined : (entry.key[1] as number);
  }

  /** Adds a fit of the character by ESI fitting ID, in place of the fitting with ID `replaces`. */
  addCharacterFit(characterId: number, fittingId: number, fit: Fit, replaces?: number): Promise<void> {
    const key: RecordKey = [characterId, fittingId];
    const old: RecordKey | undefined = replaces === undefined ? undefined : [characterId, replaces];
    return this.#change(
      [
        ...this.#entries.filter(
          (entry) => !sameRecordKey(entry.key, key) && (old === undefined || !sameRecordKey(entry.key, old)),
        ),
        { key, value: fit },
      ],
      () =>
        old === undefined
          ? this.#store.put(key, fit)
          : this.#store.batch([
              { type: "delete", key: old },
              { type: "put", key, value: fit },
            ]),
    );
  }

  /** Removes a fit of the character by ESI fitting ID. */
  removeCharacterFit(characterId: number, fittingId: number): Promise<void> {
    const key: RecordKey = [characterId, fittingId];
    return this.#change(
      this.#entries.filter((entry) => !sameRecordKey(entry.key, key)),
      () => this.#store.delete(key),
    );
  }

  /** Stops listening for changes and closes the backing store. */
  async close(): Promise<void> {
    this.#unsubscribeChannel?.();
    this.#channel?.close?.();
    await this.#store.close?.();
  }

  async #change(entries: readonly RecordEntry<Fit>[], write: () => Promise<void>): Promise<void> {
    this.#reads++;
    this.#pendingWrites++;
    this.#publish(entries);
    try {
      await write();
      this.#channel?.notify();
    } finally {
      this.#pendingWrites--;
    }
    if (this.#pendingWrites === 0) await this.#reload();
  }

  async #reload(): Promise<void> {
    if (this.#pendingWrites > 0) return;
    const read = ++this.#reads;
    let entries: readonly RecordEntry<Fit>[];
    try {
      entries = await this.#store.all();
    } catch (error) {
      console.error(error);
      return;
    }
    if (read !== this.#reads || this.#pendingWrites > 0) return;
    const { entries: normalized, mutations } = migrateLegacyEntries(entries);
    if (mutations.length > 0) {
      try {
        await this.#store.batch(mutations);
        this.#channel?.notify();
      } catch (error) {
        console.error(error);
      }
      if (read !== this.#reads || this.#pendingWrites > 0) return;
    }
    if (normalized.length === 0 && this.#entries.length === 0) return;
    this.#publish(normalized);
  }

  #publish(entries: readonly RecordEntry<Fit>[]): void {
    this.#entries = entries;
    this.#lists = new Map(
      [...Map.groupBy(entries, (entry) => ownerOf(entry.key))].map(([owner, owned]) => [
        owner,
        owned.map((entry) => entry.value),
      ]),
    );
    for (const listener of this.#listeners) listener();
  }
}

function localKey(fit: Fit): RecordKey {
  return ["local", fit.ship.type_id, fit.name ?? ""];
}

function ownerOf(key: RecordKey): FitOwner {
  return key[0] as FitOwner;
}

/** Rewrites legacy `["browser", ...]` keys into `["local", ...]` without overwriting newer `"local"` entries. */
function migrateLegacyEntries(entries: readonly RecordEntry<Fit>[]): {
  entries: readonly RecordEntry<Fit>[];
  mutations: readonly RecordMutation<Fit>[];
} {
  const legacy = entries.filter((entry) => entry.key[0] === LEGACY_LOCAL_OWNER);
  if (legacy.length === 0) return { entries, mutations: [] };

  const kept = entries.filter((entry) => entry.key[0] !== LEGACY_LOCAL_OWNER);
  const mutations: RecordMutation<Fit>[] = [];
  const migrated: RecordEntry<Fit>[] = [];

  for (const entry of legacy) {
    const key: RecordKey = ["local", ...entry.key.slice(1)];
    if (!kept.some((existing) => sameRecordKey(existing.key, key))) {
      migrated.push({ key, value: entry.value });
      mutations.push({ type: "put", key, value: entry.value });
    }
    mutations.push({ type: "delete", key: entry.key });
  }

  return {
    entries: [...kept, ...migrated].toSorted((a, b) => compareRecordKeys(a.key, b.key)),
    mutations,
  };
}
