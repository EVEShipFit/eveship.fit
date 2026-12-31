import type { EsiCharacter } from "@eveshipfit/characters";
import type { Engine, Fit } from "@eveshipfit/fitting";
import type { FitOwner } from "@eveshipfit/storage";
import { useContext, useMemo, useSyncExternalStore } from "react";

import { CharacterContext, EsiCharactersContext, LocalFitsContext, useRequiredContext } from "../context.js";
import { useEsiCharacters } from "./characters.js";
import { useEngine } from "./sde.js";

export interface LocalFitsControls {
  readonly fits: readonly Fit[];
  readonly save: (fit: Fit) => void;
  readonly remove: (fit: Fit) => void;
}

/** A fit in EVE, and the characters that have it. */
export interface PersonalFit {
  readonly fit: Fit;
  /** By name; at least one. */
  readonly owners: readonly EsiCharacter[];
}

export interface PersonalFitsValue {
  /** The fittings of every logged-in character, each fit once, however many characters have it. */
  readonly fits: readonly PersonalFit[];
  /** The logged-in characters, by name; empty without the provider's `characters`. */
  readonly characters: readonly EsiCharacter[];
  /** Deletes the fit of `owner` in EVE; see `canSaveFits` for who may. */
  readonly remove: (fit: Fit, owner: EsiCharacter) => Promise<void>;
}

export interface FitSavingValue {
  /** The logged-in characters; undefined without the provider's `characters`. */
  readonly characters: readonly EsiCharacter[] | undefined;
  /** Who saves go to: a character, or undefined for the local store. */
  readonly target: EsiCharacter | undefined;
  /** The fits saves replace, those of `target`. */
  readonly fits: readonly Fit[];
  /** The fits saves to `owner` replace. */
  readonly fitsOf: (owner: FitOwner) => readonly Fit[];
  /** From now on, saves go here. */
  readonly pick: (owner: FitOwner) => void;
  /** Saves the fit to `owner`, `target` when left out; with `replace`, in place of the character's fit with the same hull and name. */
  readonly save: (fit: Fit, replace?: boolean, owner?: FitOwner) => Promise<void>;
}

const noFits: readonly Fit[] = [];
const esiKeys = new WeakMap<Fit, string>();

/** The fit as EVE keeps it, so a fit two characters saved is one, whatever skills each loaded it with. */
function esiKey(engine: Engine, fit: Fit): string {
  let key = esiKeys.get(fit);
  if (key === undefined) {
    try {
      key = JSON.stringify(engine.saveEsiFitting(fit));
    } catch {
      key = JSON.stringify(fit);
    }
    esiKeys.set(fit, key);
  }
  return key;
}

export function useLocalFits(): LocalFitsControls {
  const localFits = useRequiredContext(LocalFitsContext, "EngineProvider");
  const fits = useSyncExternalStore(localFits.subscribe, localFits.list);

  return {
    fits,
    save: (fit) => void localFits.save(fit),
    remove: (fit) => void localFits.remove(fit),
  };
}

/** Whether saves can go to this character. */
export function canSaveFits(character: EsiCharacter): boolean {
  return character.canWriteFits && character.status !== "expired";
}

export function useFitSaving(): FitSavingValue {
  const localFits = useRequiredContext(LocalFitsContext, "EngineProvider");
  const esiCharacters = useContext(EsiCharactersContext);
  const logins = useEsiCharacters(esiCharacters);
  const { current, saveTo, setSaveTo } = useRequiredContext(CharacterContext);
  const writable = logins.filter(canSaveFits);
  const target = writable.find((login) => (saveTo === undefined ? String(login.id) === current : login.id === saveTo));
  const fits = useSyncExternalStore(localFits.subscribe, () => localFits.list(target?.id));

  return {
    characters: esiCharacters && logins,
    target,
    fits,
    fitsOf: (owner) => localFits.list(owner),
    pick: setSaveTo,
    save: (fit, replace, owner = target?.id ?? "local") =>
      owner === "local" ? localFits.save(fit) : esiCharacters!.saveFit(owner, fit, replace),
  };
}

export function usePersonalFits(): PersonalFitsValue {
  const engine = useEngine();
  const localFits = useRequiredContext(LocalFitsContext, "EngineProvider");
  const esiCharacters = useContext(EsiCharactersContext);
  const characters = useEsiCharacters(esiCharacters);
  const lists = useSyncExternalStore(localFits.subscribe, localFits.lists);
  const fits = useMemo(() => {
    const byKey = new Map<string, { fit: Fit; owners: EsiCharacter[] }>();
    for (const character of characters) {
      for (const fit of lists.get(character.id) ?? noFits) {
        const key = esiKey(engine, fit);
        const known = byKey.get(key);
        if (known === undefined) byKey.set(key, { fit, owners: [character] });
        else if (!known.owners.includes(character)) known.owners.push(character);
      }
    }
    return [...byKey.values()];
  }, [engine, characters, lists]);

  return {
    fits,
    characters,
    remove: (fit, owner) => {
      const own = (lists.get(owner.id) ?? noFits).find((one) => esiKey(engine, one) === esiKey(engine, fit)) ?? fit;
      return esiCharacters!.deleteFit(owner.id, own);
    },
  };
}
