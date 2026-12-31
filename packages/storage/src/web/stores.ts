import type { Fit } from "@eveshipfit/fitting";

import { DEFAULT_DAMAGE_PROFILES_KEY, DamageProfiles } from "../damage-profiles.js";
import { LocalFits } from "../local-fits.js";
import { keyValueStorage as memoryKeyValueStorage } from "../memory/storage.js";
import { broadcastChannel, storageChannel } from "./channels.js";
import { recordStore } from "./indexeddb.js";
import { keyValueStorage, requestPersistentStorage, safeStorage } from "./storage.js";

export interface WebLocalFitsOptions {
  /** `indexedDB` when left out. */
  factory?: IDBFactory;
  /** The database name, also the channel other tabs hear changes on. */
  name?: string;
}

/** Creates a `LocalFits` backed by IndexedDB, `BroadcastChannel`, and persistent browser storage. */
export function localFits({ factory, name = "eveshipfit" }: WebLocalFitsOptions = {}): LocalFits {
  return new LocalFits({
    store: recordStore<Fit>({ factory, database: name, store: "fits" }),
    channel: broadcastChannel(name),
    onSave: () => {
      void requestPersistentStorage();
    },
  });
}

export interface WebDamageProfilesOptions {
  /** `localStorage` when left out. */
  storage?: Storage;
  key?: string;
}

/** Creates a `DamageProfiles` backed by Web Storage and cross-tab `storage` events. */
export function damageProfiles({
  storage,
  key = DEFAULT_DAMAGE_PROFILES_KEY,
}: WebDamageProfilesOptions = {}): DamageProfiles {
  const area = storage ?? safeStorage(() => globalThis.localStorage);
  return new DamageProfiles({
    storage: area === undefined ? memoryKeyValueStorage() : keyValueStorage(area),
    channel: area === undefined ? undefined : storageChannel(key, { storage: area }),
    key,
  });
}
