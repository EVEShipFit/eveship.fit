import type { CharacterStorage } from "./esi-characters.js";

/** Someone else's skills, from a share link or a skill list; they do not update. */
export interface ImportedCharacter {
  /** `link:<characterId>` for a share link, `list:<n>` for a skill list. */
  readonly id: string;
  readonly name: string;
  /** The EVE character, for a share link. */
  readonly characterId?: number;
  /** Levels by skill type ID. */
  readonly skills: Readonly<Record<number, number>>;
  /** When the skills were shared or pasted, in milliseconds since the epoch. */
  readonly updated: number;
}

export type NewImportedCharacter = Omit<ImportedCharacter, "id">;

export interface ImportedCharactersOptions {
  /** Where the characters live; `localStorage` when left out. */
  storage?: CharacterStorage;
}

const KEY = "eveshipfit.imported-characters";

/** Characters imported from a share link or a skill list, kept in the browser. */
export class ImportedCharacters {
  readonly #storage: CharacterStorage;
  readonly #listeners = new Set<() => void>();
  #list: readonly ImportedCharacter[] = [];

  constructor({ storage = localStorage }: ImportedCharactersOptions = {}) {
    this.#storage = storage;
    this.#publish(this.#read());
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (event) => {
        if (event.storageArea !== storage || (event.key !== KEY && event.key !== null)) return;
        this.#publish(this.#read());
      });
    }
  }

  /** Sorted by name. */
  list = (): readonly ImportedCharacter[] => this.#list;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Adds the character, in place of the one of the same EVE character; its ID. */
  add(character: NewImportedCharacter): string {
    const stored = this.#read();
    const id = character.characterId === undefined ? uniqueId(stored, Date.now()) : `link:${character.characterId}`;
    this.#write([...stored.filter((one) => one.id !== id), { ...character, id }]);
    return id;
  }

  remove(id: string) {
    this.#write(this.#read().filter((character) => character.id !== id));
  }

  #write(characters: readonly ImportedCharacter[]) {
    this.#storage.setItem(KEY, JSON.stringify(characters));
    this.#publish(characters);
  }

  #read(): readonly ImportedCharacter[] {
    const stored = this.#storage.getItem(KEY);
    if (stored === null) return [];
    try {
      const characters: unknown = JSON.parse(stored);
      return Array.isArray(characters) ? characters.filter(isImportedCharacter) : [];
    } catch {
      return [];
    }
  }

  #publish(characters: readonly ImportedCharacter[]) {
    this.#list = characters.toSorted((a, b) => a.name.localeCompare(b.name));
    for (const listener of this.#listeners) listener();
  }
}

function isImportedCharacter(value: unknown): value is ImportedCharacter {
  if (typeof value !== "object" || value === null) return false;
  const { id, name, skills, updated } = value as Record<string, unknown>;
  return (
    typeof id === "string" &&
    typeof name === "string" &&
    typeof skills === "object" &&
    skills !== null &&
    typeof updated === "number"
  );
}

function uniqueId(characters: readonly ImportedCharacter[], now: number): string {
  for (let n = now; ; n++) {
    const id = `list:${n.toString(36)}`;
    if (!characters.some((character) => character.id === id)) return id;
  }
}
