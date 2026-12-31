import type {
  EsiCharacter,
  EsiCharacters,
  ImportedCharacter,
  ImportedCharacters,
  NewImportedCharacter,
} from "@eveshipfit/characters";
import { typesInUse, type Character, type Engine, type Fit, type FitStore } from "@eveshipfit/fitting";
import { missingSkills, type MissingSkill } from "@eveshipfit/skills";
import { useContext, useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import {
  CharacterContext,
  EsiCharactersContext,
  ImportedCharactersContext,
  OnLoginContext,
  useRequiredContext,
} from "../context.js";
import { useFitStore } from "./fit.js";
import { useSde } from "./sde.js";

export const ALL_SKILLS_V = "all-skills-v";
const NO_SKILLS = "no-skills";

export interface CharacterChoice {
  readonly id: string;
  readonly name: string;
  /** For a character logged in through EVE's login. */
  readonly login: EsiCharacter | undefined;
  /** For a character imported from a share link or a skill list. */
  readonly imported: ImportedCharacter | undefined;
}

export interface CharactersControls {
  /** The logged-in characters, then the imported ones, then All L5 and All L0. */
  readonly characters: readonly CharacterChoice[];
  readonly current: string;
  /** Fly the fit with this character. */
  readonly select: (id: string) => void;
  /** Starts EVE's login flow via the provider's `onLogin` callback, read-only unless `canSave`; undefined without both `characters` and `onLogin`. */
  readonly login: ((canSave?: boolean) => void) | undefined;
  /** Loads a logged-in character's skills again. */
  readonly refresh: (id: string) => void;
  /** Forgets a logged-in or imported character. */
  readonly remove: (id: string) => void;
  /** Adds an imported character, in place of the one of the same EVE character, and flies the fit with it; undefined without the provider's `importedCharacters`. */
  readonly add: ((character: NewImportedCharacter) => void) | undefined;
}

const generic: readonly CharacterChoice[] = [
  { id: ALL_SKILLS_V, name: "All L5", login: undefined, imported: undefined },
  { id: NO_SKILLS, name: "All L0", login: undefined, imported: undefined },
];

const noSkills: Character = { skills: {} };
const noCharacters: readonly EsiCharacter[] = [];
const noImported: readonly ImportedCharacter[] = [];
const noSubscribe = () => () => {};

export function useCharacters(): CharactersControls {
  const esiCharacters = useContext(EsiCharactersContext);
  const logins = useEsiCharacters(esiCharacters);
  const importedCharacters = useContext(ImportedCharactersContext);
  const imported = useImportedCharacters(importedCharacters);
  const onLogin = useContext(OnLoginContext);
  const { current, setCurrent } = useRequiredContext(CharacterContext);

  return {
    characters: [
      ...logins.map((login) => ({ id: String(login.id), name: login.name, login, imported: undefined })),
      ...imported.map((one) => ({ id: one.id, name: one.name, login: undefined, imported: one })),
      ...generic,
    ],
    current,
    select: (id) => {
      if (esiCharacters !== undefined && /^\d+$/.test(id)) esiCharacters.load(Number(id));
      setCurrent(id);
    },
    login:
      esiCharacters &&
      onLogin &&
      ((canSave) => {
        esiCharacters.login(canSave).then(
          (url) => onLogin(url),
          (error: unknown) => console.error(error),
        );
      }),
    refresh: (id) => esiCharacters?.refresh(Number(id)),
    remove: (id) => {
      if (/^\d+$/.test(id)) esiCharacters?.remove(Number(id));
      else importedCharacters?.remove(id);
      if (id === current) setCurrent(ALL_SKILLS_V);
    },
    add: importedCharacters && ((character) => setCurrent(importedCharacters.add(character))),
  };
}

/** Flies the fit with the character `current` names, once it is picked or `given`. */
export function useFlyCharacter(
  engine: Engine,
  store: FitStore,
  esiCharacters: EsiCharacters | undefined,
  importedCharacters: ImportedCharacters | undefined,
  current: string,
  given: boolean,
) {
  const logins = useEsiCharacters(esiCharacters);
  const imported = useImportedCharacters(importedCharacters);
  const skills =
    logins.find((login) => String(login.id) === current)?.skills ?? imported.find((one) => one.id === current)?.skills;
  const character = useMemo((): Character => {
    if (current === ALL_SKILLS_V) return engine.defaultCharacter;
    if (current === NO_SKILLS || skills === undefined) return noSkills;
    return { skills };
  }, [engine, current, skills]);
  const flown = useRef(given ? undefined : { store, character });

  useEffect(() => {
    if (flown.current?.store === store && flown.current.character === character) return;
    flown.current = { store, character };
    store.setCharacter(character);
  }, [store, character]);
}

export function useEsiCharacters(esiCharacters: EsiCharacters | undefined): readonly EsiCharacter[] {
  return useSyncExternalStore(esiCharacters?.subscribe ?? noSubscribe, esiCharacters?.list ?? (() => noCharacters));
}

function useImportedCharacters(importedCharacters: ImportedCharacters | undefined): readonly ImportedCharacter[] {
  return useSyncExternalStore(
    importedCharacters?.subscribe ?? noSubscribe,
    importedCharacters?.list ?? (() => noImported),
  );
}

/** The skills the fit's character lacks to use some types, or a whole fit; empty when it has them all. */
export function useMissingSkills(): (types: Iterable<number> | Fit) => readonly MissingSkill[] {
  const sde = useSde();
  const store = useFitStore();
  const character = useSyncExternalStore(store.subscribe, () => store.character);
  return useMemo(
    () => (types: Iterable<number> | Fit) => missingSkills(sde, character, "ship" in types ? typesInUse(types) : types),
    [sde, character],
  );
}
