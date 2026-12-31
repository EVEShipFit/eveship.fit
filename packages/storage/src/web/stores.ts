import type { Fit } from "@eveshipfit/fitting";

import { DEFAULT_DAMAGE_PROFILES_KEY, DamageProfiles } from "../damage-profiles.js";
import { LocalFits } from "../local-fits.js";
import { broadcastChangeChannel, storageChangeChannel } from "./channels.js";
import { indexedDbRecordStore } from "./indexeddb.js";
import { requestPersistentStorage, safeStorage, webKeyValueStorage } from "./storage.js";

export interface WebLocalFitsOptions {
  /** `indexedDB` when left out. */
  factory?: IDBFactory;
  /** The database name, also the channel other tabs hear changes on. */
  name?: string;
}

/** Creates a `LocalFits` backed by IndexedDB, `BroadcastChannel`, and persistent browser storage. */
export function webLocalFits({ factory, name = "eveshipfit" }: WebLocalFitsOptions = {}): LocalFits {
  return new LocalFits({
    store: indexedDbRecordStore<Fit>({ factory, database: name, store: "fits" }),
    channel: broadcastChangeChannel(name),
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
export function webDamageProfiles({
  storage,
  key = DEFAULT_DAMAGE_PROFILES_KEY,
}: WebDamageProfilesOptions = {}): DamageProfiles {
  const area = storage ?? safeStorage(() => globalThis.localStorage);
  return new DamageProfiles({
    storage: area === undefined ? undefined : webKeyValueStorage(area),
    channel: area === undefined ? undefined : storageChangeChannel(key, { storage: area }),
    key,
  });
}
