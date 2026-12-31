import type { Fit } from "@eveshipfit/fitting";

import { DamageProfiles, type DamageProfilesOptions } from "../damage-profiles.js";
import { LocalFits, type LocalFitsOptions } from "../local-fits.js";
import { recordStore } from "./records.js";
import { keyValueStorage } from "./storage.js";

export type MemoryLocalFitsOptions = Partial<LocalFitsOptions>;

/** Creates a `LocalFits` backed by an in-memory `RecordStore`. */
export function localFits({ store = recordStore<Fit>(), channel, onSave }: MemoryLocalFitsOptions = {}): LocalFits {
  return new LocalFits({ store, channel, onSave });
}

export type MemoryDamageProfilesOptions = Partial<DamageProfilesOptions>;

/** Creates a `DamageProfiles` backed by an in-memory `KeyValueStorage`. */
export function damageProfiles({
  storage = keyValueStorage(),
  channel,
  key,
}: MemoryDamageProfilesOptions = {}): DamageProfiles {
  return new DamageProfiles({ storage, channel, key });
}
