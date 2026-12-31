import {
  EsiError,
  SsoError,
  type CharacterFitting,
  type CharacterSkills,
  type Esi,
  type SkillQueueEntry,
  type Sso,
  type SsoLogin,
} from "@eveshipfit/esi";
import type { Character, Engine, Fit } from "@eveshipfit/fitting";
import { writeSkillLink, type SkillLink } from "@eveshipfit/skills";
import type { LocalFits } from "@eveshipfit/storage";

/** The part of the Web Storage API this needs. */
export type CharacterStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The part of the Web Locks API this needs. */
export interface CharacterLocks {
  request(name: string, task: () => Promise<void>): Promise<void>;
}

export interface EsiCharactersOptions {
  esi: Esi;
  sso: Sso;
  /** Turns the characters' fittings into fits. */
  engine: Promise<Engine>;
  /** Where the characters' fittings live. */
  localFits: LocalFits;
  /** Where the characters live; `localStorage` when left out. */
  storage?: CharacterStorage;
  /** Where a login in progress lives; `sessionStorage` when left out. */
  session?: CharacterStorage;
  /** Keeps tabs from refreshing a login at once; `navigator.locks` when left out. */
  locks?: CharacterLocks;
}

export type EsiCharacterStatus = "loading" | "ready" | "expired" | "failed";

/** A character logged in through EVE's login. */
export interface EsiCharacter {
  readonly id: number;
  readonly name: string;
  /** Levels by skill type ID, with what the skill queue finished; undefined until first loaded. */
  readonly skills: Readonly<Record<number, number>> | undefined;
  /** When `skills` were loaded, in milliseconds since the epoch. */
  readonly updated: number | undefined;
  readonly status: EsiCharacterStatus;
  /** Whether the login may read the character's fittings. */
  readonly canReadFits: boolean;
  /** Whether the login may save fittings for the character. */
  readonly canWriteFits: boolean;
}

interface Stored {
  id: number;
  name: string;
  /** Undefined once EVE no longer accepts it. */
  refreshToken: string | undefined;
  scopes?: readonly string[];
  skills?: Record<number, number>;
  /** The skill queue when `skills` were loaded. */
  queue?: SkillQueueEntry[];
  totalSp?: number;
  updated?: number;
  /** When a fitting was last saved or deleted, in milliseconds since the epoch. */
  fitsChanged?: number;
}

const FITTINGS_SCOPE = "esi-fittings.read_fittings.v1";
const WRITE_FITTINGS_SCOPE = "esi-fittings.write_fittings.v1";
const FITTINGS_CACHE_MS = 300_000;
const SCOPES = ["esi-skills.read_skills.v1", "esi-skills.read_skillqueue.v1", FITTINGS_SCOPE];
const KEY = "eveshipfit.characters";
const LOGIN_KEY = "eveshipfit.login";
const LOCK_PREFIX = "eveshipfit.esi.";

/** Characters logged in through EVE's login, kept in the browser. */
export class EsiCharacters {
  readonly #esi: Esi;
  readonly #sso: Sso;
  readonly #engine: Promise<Engine>;
  readonly #localFits: LocalFits;
  readonly #storage: CharacterStorage;
  readonly #session: CharacterStorage;
  readonly #locks: CharacterLocks | undefined;
  readonly #listeners = new Set<() => void>();
  readonly #status = new Map<number, EsiCharacterStatus>();
  readonly #loaded = new Set<number>();
  #stored: readonly Stored[];
  #list: readonly EsiCharacter[] = [];

  constructor({
    esi,
    sso,
    engine,
    localFits,
    storage = localStorage,
    session = sessionStorage,
    locks = "locks" in navigator ? navigator.locks : undefined,
  }: EsiCharactersOptions) {
    this.#esi = esi;
    this.#sso = sso;
    this.#engine = engine;
    this.#localFits = localFits;
    this.#storage = storage;
    this.#session = session;
    this.#locks = locks;
    this.#stored = this.#read();
    this.#publish();
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (event) => {
        if (event.storageArea !== storage || (event.key !== KEY && event.key !== null)) return;
        this.#stored = this.#read();
        this.#publish();
      });
    }
  }

  /** Sorted by name. */
  list = (): readonly EsiCharacter[] => this.#list;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** The URL of EVE's login, to send the user to. */
  async login(canSave = false): Promise<string> {
    const { url, state, verifier } = await this.#sso.authorize(canSave ? [...SCOPES, WRITE_FITTINGS_SCOPE] : SCOPES);
    this.#session.setItem(LOGIN_KEY, JSON.stringify({ state, verifier }));
    return url;
  }

  /** Finishes a login with the `code` and `state` EVE sent the user back with; the character's ID. */
  async finishLogin(code: string, state: string): Promise<number> {
    const pending = this.#session.getItem(LOGIN_KEY);
    this.#session.removeItem(LOGIN_KEY);
    const { state: expected, verifier } = (pending === null ? {} : JSON.parse(pending)) as {
      state?: string;
      verifier?: string;
    };
    if (verifier === undefined || state !== expected) throw new Error("This login was not started here");

    const login = await this.#sso.login(code, verifier);
    this.#loaded.add(login.characterId);
    this.#change(login.characterId, (known) => ({
      ...known,
      id: login.characterId,
      name: login.name,
      refreshToken: login.refreshToken,
      scopes: login.scopes,
    }));
    void this.#load(login);
    return login.characterId;
  }

  /** Loads the character's skills and fittings from ESI, once per page. */
  load(id: number) {
    if (!this.#loaded.has(id)) this.refresh(id);
  }

  /** Loads every character's skills and fittings from ESI, once per page; this also keeps their logins alive. */
  loadAll() {
    for (const { id } of this.#stored) this.load(id);
  }

  /** Loads the character's skills and fittings from ESI again. */
  refresh(id: number) {
    const refreshToken = this.#stored.find((character) => character.id === id)?.refreshToken;
    if (refreshToken === undefined || this.#status.get(id) === "loading") return;
    this.#loaded.add(id);
    this.#setStatus(id, "loading");
    const task = async () => {
      const latest = this.#read().find((character) => character.id === id)?.refreshToken;
      if (latest === undefined) {
        this.#status.delete(id);
        this.#publish();
        return;
      }
      await this.#refresh(id, latest);
    };
    void this.#locked(id, task);
  }

  /** Saves the fit for the character in EVE; with `replace`, in place of its fit with the same hull and name. */
  saveFit(id: number, fit: Fit, replace = false): Promise<void> {
    return this.#locked(id, async () => {
      const character = this.#read().find((one) => one.id === id);
      const login = character?.refreshToken === undefined ? undefined : await this.#renew(id, character.refreshToken);
      if (login === undefined) throw new Error("This character needs to log in again");

      const engine = await this.#engine;
      const replaces = replace ? this.#localFits.fittingId(id, fit) : undefined;
      const description =
        replaces === undefined
          ? ""
          : ((await this.#esi.characterFittings(id, login.accessToken)).find((one) => one.fitting_id === replaces)
              ?.description ?? "");
      const fitting = { ...engine.saveEsiFitting(fit), description };
      const fittingId = await this.#esi.addCharacterFitting(id, fitting, login.accessToken);
      this.#update(id, { fitsChanged: Date.now() });
      const replaced =
        replaces !== undefined &&
        (await this.#esi.deleteCharacterFitting(id, replaces, login.accessToken).then(
          () => true,
          (error: unknown) => {
            if (error instanceof EsiError && error.status === 404) return true;
            console.error(error);
            return false;
          },
        ));
      await this.#localFits.addCharacterFit(
        id,
        fittingId,
        engine.loadEsiFitting({ fitting_id: fittingId, ...fitting }, this.#flownBy(engine, id)),
        replaced ? replaces : undefined,
      );
    });
  }

  /** Deletes the character's fit in EVE. */
  deleteFit(id: number, fit: Fit): Promise<void> {
    return this.#locked(id, async () => {
      const character = this.#read().find((one) => one.id === id);
      const login = character?.refreshToken === undefined ? undefined : await this.#renew(id, character.refreshToken);
      if (login === undefined) throw new Error("This character needs to log in again");

      const fittingId = this.#localFits.fittingId(id, fit);
      if (fittingId === undefined) return;
      await this.#esi.deleteCharacterFitting(id, fittingId, login.accessToken).catch((error: unknown) => {
        if (!(error instanceof EsiError && error.status === 404)) throw error;
      });
      this.#update(id, { fitsChanged: Date.now() });
      await this.#localFits.removeCharacterFit(id, fittingId);
    });
  }

  /** A link to the character's skills and skill queue, as last loaded; anyone with it can see them for 30 days. */
  async shareLink(id: number): Promise<SkillLink> {
    const character = this.#read().find((one) => one.id === id);
    if (character?.skills === undefined) throw new Error("This character's skills are not loaded yet");
    const now = Date.now();
    const skills = { ...character.skills };
    for (const { skill_id, finished_level, finish_date } of character.queue ?? []) {
      if (finish_date !== undefined && Date.parse(finish_date) <= now) {
        skills[skill_id] = Math.max(skills[skill_id] ?? 0, finished_level);
      }
    }
    return writeSkillLink(
      this.#esi,
      { characterId: id, skills, queue: character.queue, totalSp: character.totalSp },
      now,
      (await this.#engine).sde,
    );
  }

  /** Forgets the character and its fittings, and revokes its login at EVE. */
  remove(id: number) {
    const refreshToken = this.#stored.find((character) => character.id === id)?.refreshToken;
    this.#status.delete(id);
    this.#change(id, () => undefined);
    this.#localFits.setCharacterFits(id, new Map()).catch((error: unknown) => console.error(error));
    if (refreshToken !== undefined) this.#sso.revoke(refreshToken).catch((error: unknown) => console.error(error));
  }

  #locked(id: number, task: () => Promise<void>): Promise<void> {
    return this.#locks === undefined ? task() : this.#locks.request(`${LOCK_PREFIX}${id}`, task);
  }

  async #refresh(id: number, refreshToken: string): Promise<void> {
    let login: SsoLogin | undefined;
    try {
      login = await this.#renew(id, refreshToken);
    } catch (error) {
      console.error(error);
      this.#setStatus(id, "failed");
      return;
    }
    if (login !== undefined) await this.#load(login);
  }

  /** A new login for the character; undefined once EVE no longer accepts the old one. */
  async #renew(id: number, refreshToken: string): Promise<SsoLogin | undefined> {
    let login: SsoLogin;
    try {
      login = await this.#sso.refresh(refreshToken);
    } catch (error) {
      if (!(error instanceof SsoError && error.error === "invalid_grant")) throw error;
      const latest = this.#read().find((character) => character.id === id)?.refreshToken;
      if (latest !== undefined && latest !== refreshToken) {
        this.#update(id, { refreshToken: latest });
        return this.#renew(id, latest);
      }
      this.#status.delete(id);
      this.#update(id, { refreshToken: undefined });
      return undefined;
    }
    this.#update(id, { name: login.name, refreshToken: login.refreshToken, scopes: login.scopes });
    return login;
  }

  async #load(login: SsoLogin) {
    await this.#loadSkills(login);
    await this.#loadFittings(login);
    if (this.#status.get(login.characterId) !== "loading") return;
    this.#status.delete(login.characterId);
    this.#publish();
  }

  async #loadFittings({ characterId, accessToken, scopes }: SsoLogin) {
    if (!scopes.includes(FITTINGS_SCOPE)) return;
    try {
      const [fittings, engine] = await Promise.all([
        this.#esi.characterFittings(characterId, accessToken),
        this.#engine,
      ]);
      const character = this.#read().find((one) => one.id === characterId);
      if (character === undefined) return;
      if (Date.now() - (character.fitsChanged ?? 0) < FITTINGS_CACHE_MS) return;
      const flownBy = this.#flownBy(engine, characterId);
      await this.#localFits.setCharacterFits(
        characterId,
        new Map(fittings.flatMap((one) => fitOf(engine, one, flownBy))),
      );
    } catch (error) {
      console.error(error);
      this.#setStatus(characterId, "failed");
    }
  }

  #flownBy(engine: Engine, id: number): Character {
    const skills = this.#read().find((character) => character.id === id)?.skills;
    return skills === undefined ? engine.defaultCharacter : { skills };
  }

  async #loadSkills({ characterId, accessToken }: SsoLogin) {
    this.#setStatus(characterId, "loading");
    try {
      const [skills, queue] = await Promise.all([
        this.#esi.characterSkills(characterId, accessToken),
        this.#esi.characterSkillQueue(characterId, accessToken).catch((error: unknown) => {
          console.error(error);
          return [];
        }),
      ]);
      const now = Date.now();
      this.#update(characterId, {
        skills: trainedLevels(skills, queue, now),
        queue: uncappedQueue(skills, queue).map(
          ({ skill_id, finished_level, queue_position, start_date, finish_date }) => ({
            skill_id,
            finished_level,
            queue_position,
            start_date,
            finish_date,
          }),
        ),
        totalSp: skills.total_sp,
        updated: now,
      });
    } catch (error) {
      console.error(error);
      this.#setStatus(characterId, "failed");
    }
  }

  #update(id: number, changes: Partial<Stored>) {
    this.#change(id, (character) => character && { ...character, ...changes });
  }

  /** Changes one character on top of what is stored, which other tabs may have changed. */
  #change(id: number, change: (character: Stored | undefined) => Stored | undefined) {
    const stored = this.#read();
    const changed = change(stored.find((character) => character.id === id));
    const others = stored.filter((character) => character.id !== id);
    this.#stored = changed === undefined ? others : [...others, changed];
    this.#storage.setItem(KEY, JSON.stringify(this.#stored));
    this.#publish();
  }

  #setStatus(id: number, status: EsiCharacterStatus) {
    if (!this.#stored.some((character) => character.id === id)) return;
    this.#status.set(id, status);
    this.#publish();
  }

  #read(): readonly Stored[] {
    const stored = this.#storage.getItem(KEY);
    if (stored === null) return [];
    try {
      const characters: unknown = JSON.parse(stored);
      return Array.isArray(characters) ? (characters as Stored[]) : [];
    } catch {
      return [];
    }
  }

  #publish() {
    const before = new Map(this.#list.map((character) => [character.id, character.skills]));
    this.#list = this.#stored
      .map(({ id, name, refreshToken, scopes, skills, updated }) => {
        const known = before.get(id);
        return {
          id,
          name,
          skills: sameLevels(known, skills) ? known : skills,
          updated,
          status: this.#status.get(id) ?? (refreshToken === undefined ? "expired" : "ready"),
          canReadFits: scopes?.includes(FITTINGS_SCOPE) ?? false,
          canWriteFits: scopes?.includes(WRITE_FITTINGS_SCOPE) ?? false,
        };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name));
    for (const listener of this.#listeners) listener();
  }
}

function sameLevels(a: Readonly<Record<number, number>> | undefined, b: Readonly<Record<number, number>> | undefined) {
  if (a === undefined || b === undefined) return a === b;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[Number(key)] === b[Number(key)]);
}

/** The fitting as a fit with its fitting ID; none when the engine cannot read it. */
function fitOf(engine: Engine, fitting: CharacterFitting, character: Character): [number, Fit][] {
  try {
    return [[fitting.fitting_id, engine.loadEsiFitting(fitting, character)]];
  } catch (error) {
    console.error(error);
    return [];
  }
}

/** The queue without the skills an Alpha clone cannot train further. */
function uncappedQueue({ skills }: CharacterSkills, queue: readonly SkillQueueEntry[]): SkillQueueEntry[] {
  const capped = new Set(
    skills.filter((skill) => skill.active_skill_level < skill.trained_skill_level).map((skill) => skill.skill_id),
  );
  return queue.filter((entry) => !capped.has(entry.skill_id));
}

/** The level of every skill, counting what the queue finished since the character was last in game. */
function trainedLevels({ skills }: CharacterSkills, queue: readonly SkillQueueEntry[], now: number) {
  const levels: Record<number, number> = {};
  const capped = new Set<number>();
  for (const skill of skills) {
    levels[skill.skill_id] = skill.active_skill_level;
    if (skill.active_skill_level < skill.trained_skill_level) capped.add(skill.skill_id);
  }
  for (const { skill_id, finished_level, finish_date } of queue) {
    if (finish_date === undefined || Date.parse(finish_date) > now || capped.has(skill_id)) continue;
    levels[skill_id] = Math.max(levels[skill_id] ?? 0, finished_level);
  }
  return levels;
}
