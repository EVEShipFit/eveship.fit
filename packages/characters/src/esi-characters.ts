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
import type { ChangeChannel, KeyValueStorage, LocalFits, LockProvider, SecretStorage } from "@eveshipfit/storage";
import { lockProvider as memoryLockProvider } from "@eveshipfit/storage/memory";

export const DEFAULT_CHARACTERS_KEY = "eveshipfit.characters";
export const DEFAULT_LOGIN_KEY = "eveshipfit.login";
export const DEFAULT_TOKEN_KEY_PREFIX = "eveshipfit.refresh-token.";

export interface EsiCharactersOptions {
  esi: Esi;
  sso: Sso;
  /** Turns the characters' fittings into fits. */
  engine: Promise<Engine>;
  /** Where the characters' fittings live. */
  localFits: LocalFits;
  /** Where character metadata and cached skills live. */
  storage: KeyValueStorage;
  /** Where an in-progress login lives. */
  session: KeyValueStorage;
  /** Where OAuth refresh tokens live (for example an OS keychain or `secretStorage(storage)`). */
  secrets: SecretStorage;
  /** Keeps tabs or processes from refreshing a login at once; an in-process lock when left out. */
  locks?: LockProvider;
  /** Cross-instance change notifications (such as Web Storage `storage` events). */
  channel?: ChangeChannel;
  /** Storage key for characters; `"eveshipfit.characters"` when left out. */
  key?: string;
  /** Storage key for an in-progress login; `"eveshipfit.login"` when left out. */
  loginKey?: string;
  /** Key prefix for refresh tokens in `secrets`; `"eveshipfit.refresh-token."` when left out. */
  tokenKeyPrefix?: string;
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
  /** Legacy inline token, migrated into `SecretStorage` on next token write. */
  refreshToken?: string;
  /** True once EVE no longer accepts the login; omitted on legacy entries that used `refreshToken`. */
  expired?: boolean;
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
const LOCK_PREFIX = "eveshipfit.esi.";

/** Characters logged in through EVE's login, persisted via `@eveshipfit/storage` primitives. */
export class EsiCharacters {
  readonly #esi: Esi;
  readonly #sso: Sso;
  readonly #engine: Promise<Engine>;
  readonly #localFits: LocalFits;
  readonly #storage: KeyValueStorage;
  readonly #session: KeyValueStorage;
  readonly #secrets: SecretStorage;
  readonly #locks: LockProvider;
  readonly #channel: ChangeChannel | undefined;
  readonly #unsubscribeChannel: (() => void) | undefined;
  readonly #key: string;
  readonly #loginKey: string;
  readonly #tokenKeyPrefix: string;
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
    storage,
    session,
    secrets,
    locks = memoryLockProvider(),
    channel,
    key = DEFAULT_CHARACTERS_KEY,
    loginKey = DEFAULT_LOGIN_KEY,
    tokenKeyPrefix = DEFAULT_TOKEN_KEY_PREFIX,
  }: EsiCharactersOptions) {
    this.#esi = esi;
    this.#sso = sso;
    this.#engine = engine;
    this.#localFits = localFits;
    this.#storage = storage;
    this.#session = session;
    this.#secrets = secrets;
    this.#locks = locks;
    this.#channel = channel;
    this.#key = key;
    this.#loginKey = loginKey;
    this.#tokenKeyPrefix = tokenKeyPrefix;
    this.#stored = this.#read();
    this.#publish();
    this.#unsubscribeChannel = channel?.subscribe(() => {
      this.#stored = this.#read();
      this.#publish();
    });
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
    this.#session.setItem(this.#loginKey, JSON.stringify({ state, verifier }));
    return url;
  }

  /** Finishes a login with the `code` and `state` EVE sent the user back with; the character's ID. */
  async finishLogin(code: string, state: string): Promise<number> {
    const pending = this.#session.getItem(this.#loginKey);
    this.#session.removeItem(this.#loginKey);
    const { state: expected, verifier } = (pending === null ? {} : JSON.parse(pending)) as {
      state?: string;
      verifier?: string;
    };
    if (verifier === undefined || state !== expected) throw new Error("This login was not started here");

    const login = await this.#sso.login(code, verifier);
    await this.#secrets.set(this.#tokenKey(login.characterId), login.refreshToken);
    this.#loaded.add(login.characterId);
    this.#change(login.characterId, (known) => ({
      ...known,
      id: login.characterId,
      name: login.name,
      refreshToken: undefined,
      expired: false,
      scopes: login.scopes,
    }));
    void this.#load(login);
    return login.characterId;
  }

  /** Loads the character's skills and fittings from ESI, once per session. */
  load(id: number) {
    if (!this.#loaded.has(id)) this.refresh(id);
  }

  /** Loads every character's skills and fittings from ESI, once per session; this also keeps their logins alive. */
  loadAll() {
    for (const { id } of this.#stored) this.load(id);
  }

  /** Loads the character's skills and fittings from ESI again. */
  refresh(id: number) {
    const stored = this.#stored.find((character) => character.id === id);
    if (stored === undefined || isExpired(stored) || this.#status.get(id) === "loading") return;
    this.#loaded.add(id);
    this.#setStatus(id, "loading");
    const task = async () => {
      let latest: string | undefined;
      try {
        latest = await this.#readToken(id);
      } catch (error) {
        console.error(error);
        this.#setStatus(id, "failed");
        return;
      }
      if (latest === undefined) {
        const current = this.#read().find((character) => character.id === id);
        this.#status.delete(id);
        if (current !== undefined && !isExpired(current)) this.#expire(id);
        else this.#publish();
        return;
      }
      await this.#refresh(id, latest);
    };
    void this.#locked(id, task);
  }

  /** Saves the fit for the character in EVE; with `replace`, in place of its fit with the same hull and name. */
  saveFit(id: number, fit: Fit, replace = false): Promise<void> {
    return this.#locked(id, async () => {
      const login = await this.#renewCurrent(id);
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
      const login = await this.#renewCurrent(id);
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
    const legacyToken = this.#stored.find((character) => character.id === id)?.refreshToken;
    this.#status.delete(id);
    this.#change(id, () => undefined);
    this.#localFits.setCharacterFits(id, new Map()).catch((error: unknown) => console.error(error));
    void this.#revokeAndDeleteToken(id, legacyToken);
  }

  /** Stops listening for external changes. */
  close(): void {
    this.#unsubscribeChannel?.();
    this.#channel?.close?.();
  }

  #tokenKey(id: number): string {
    return `${this.#tokenKeyPrefix}${id}`;
  }

  #locked<T>(id: number, task: () => Promise<T>): Promise<T> {
    return this.#locks.request(`${LOCK_PREFIX}${id}`, task);
  }

  async #readToken(id: number): Promise<string | undefined> {
    const stored = this.#read().find((character) => character.id === id);
    if (stored === undefined || isExpired(stored)) return undefined;
    return (await this.#secrets.get(this.#tokenKey(id))) ?? stored.refreshToken;
  }

  async #deleteToken(id: number): Promise<void> {
    try {
      await this.#secrets.remove(this.#tokenKey(id));
    } catch (error) {
      console.error(error);
    }
  }

  async #revokeAndDeleteToken(id: number, legacyToken: string | undefined): Promise<void> {
    let refreshToken = legacyToken;
    try {
      const stored = await this.#secrets.get(this.#tokenKey(id));
      if (stored !== undefined) refreshToken = stored;
      await this.#secrets.remove(this.#tokenKey(id));
    } catch (error) {
      console.error(error);
    }
    if (refreshToken !== undefined) {
      this.#sso.revoke(refreshToken).catch((error: unknown) => console.error(error));
    }
  }

  #expire(id: number) {
    this.#update(id, { refreshToken: undefined, expired: true });
  }

  async #renewCurrent(id: number): Promise<SsoLogin | undefined> {
    const refreshToken = await this.#readToken(id);
    if (refreshToken === undefined) {
      const current = this.#read().find((one) => one.id === id);
      if (current !== undefined && !isExpired(current)) this.#expire(id);
      return undefined;
    }
    return this.#renew(id, refreshToken);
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
      const latest = await this.#readToken(id);
      if (latest !== undefined && latest !== refreshToken) {
        return this.#renew(id, latest);
      }
      this.#status.delete(id);
      await this.#deleteToken(id);
      this.#expire(id);
      return undefined;
    }
    if (!this.#read().some((character) => character.id === id)) return undefined;
    await this.#secrets.set(this.#tokenKey(id), login.refreshToken);
    if (!this.#read().some((character) => character.id === id)) {
      await this.#deleteToken(id);
      return undefined;
    }
    this.#update(id, {
      name: login.name,
      refreshToken: undefined,
      expired: false,
      scopes: login.scopes,
    });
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

  /** Changes one character on top of what is stored, which other instances may have changed. */
  #change(id: number, change: (character: Stored | undefined) => Stored | undefined) {
    const stored = this.#read();
    const changed = change(stored.find((character) => character.id === id));
    const others = stored.filter((character) => character.id !== id);
    this.#stored = changed === undefined ? others : [...others, changed];
    this.#storage.setItem(this.#key, JSON.stringify(this.#stored));
    this.#channel?.notify();
    this.#publish();
  }

  #setStatus(id: number, status: EsiCharacterStatus) {
    if (!this.#stored.some((character) => character.id === id)) return;
    this.#status.set(id, status);
    this.#publish();
  }

  #read(): readonly Stored[] {
    const stored = this.#storage.getItem(this.#key);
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
      .map((stored) => {
        const { id, name, scopes, skills, updated } = stored;
        const known = before.get(id);
        return {
          id,
          name,
          skills: sameLevels(known, skills) ? known : skills,
          updated,
          status: this.#status.get(id) ?? (isExpired(stored) ? "expired" : "ready"),
          canReadFits: scopes?.includes(FITTINGS_SCOPE) ?? false,
          canWriteFits: scopes?.includes(WRITE_FITTINGS_SCOPE) ?? false,
        };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name));
    for (const listener of this.#listeners) listener();
  }
}

function isExpired(stored: Stored): boolean {
  return stored.expired ?? stored.refreshToken === undefined;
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
