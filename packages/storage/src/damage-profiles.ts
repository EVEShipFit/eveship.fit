import type { DamageProfile } from "@eveshipfit/fitting";

import { memoryKeyValueStorage } from "./memory/storage.js";
import type { ChangeChannel, KeyValueStorage } from "./types.js";

export interface NamedDamageProfile {
  readonly name: string;
  readonly profile: DamageProfile;
}

export const DEFAULT_DAMAGE_PROFILES_KEY = "eveshipfit.damage-profiles";

export interface DamageProfilesOptions {
  /** Backing key-value store; in-memory when left out. */
  storage?: KeyValueStorage;
  /** Cross-instance change notifications (such as Web Storage `storage` events). */
  channel?: ChangeChannel;
  key?: string;
}

const damageTypes = ["em", "thermal", "kinetic", "explosive"] as const;

/** The damage profiles people made, kept in a `KeyValueStorage` by name. */
export class DamageProfiles {
  readonly #storage: KeyValueStorage;
  readonly #channel: ChangeChannel | undefined;
  readonly #unsubscribeChannel: (() => void) | undefined;
  readonly #key: string;
  readonly #listeners = new Set<() => void>();
  #profiles: readonly NamedDamageProfile[];

  constructor({ storage, channel, key = DEFAULT_DAMAGE_PROFILES_KEY }: DamageProfilesOptions = {}) {
    this.#storage = storage ?? memoryKeyValueStorage();
    this.#channel = channel;
    this.#key = key;
    this.#profiles = this.#read();
    this.#unsubscribeChannel = channel?.subscribe(() => {
      this.#profiles = this.#read();
      this.#notify();
    });
  }

  list = (): readonly NamedDamageProfile[] => this.#profiles;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Takes the place of `replacing`, or of the profile with the same name; otherwise goes at the end. */
  save(profile: NamedDamageProfile, replacing = profile.name): void {
    const others = this.#profiles.filter((one) => one.name !== profile.name || one.name === replacing);
    const index = others.findIndex((one) => one.name === replacing);
    this.#write(index === -1 ? [...others, profile] : others.with(index, profile));
  }

  remove(name: string): void {
    this.#write(this.#profiles.filter((one) => one.name !== name));
  }

  /** Stops listening for external changes. */
  close(): void {
    this.#unsubscribeChannel?.();
    this.#channel?.close?.();
  }

  #read(): readonly NamedDamageProfile[] {
    try {
      const parsed: unknown = JSON.parse(this.#storage.getItem(this.#key) ?? "[]");
      return Array.isArray(parsed) ? parsed.filter(isNamedDamageProfile) : [];
    } catch (error) {
      console.error(error);
      return [];
    }
  }

  #write(profiles: readonly NamedDamageProfile[]): void {
    this.#profiles = profiles;
    try {
      this.#storage.setItem(this.#key, JSON.stringify(profiles));
      this.#channel?.notify();
    } catch (error) {
      console.error(error);
    }
    this.#notify();
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }
}

function isNamedDamageProfile(value: unknown): value is NamedDamageProfile {
  if (typeof value !== "object" || value === null) return false;
  const { name, profile } = value as Record<string, unknown>;
  if (typeof name !== "string" || typeof profile !== "object" || profile === null) return false;
  const amounts = damageTypes.map((type) => (profile as Record<string, unknown>)[type]);
  return (
    amounts.every((amount) => typeof amount === "number" && Number.isFinite(amount) && amount >= 0) &&
    amounts.some((amount) => (amount as number) > 0)
  );
}
