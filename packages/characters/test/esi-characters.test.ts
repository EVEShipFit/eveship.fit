import { EsiError, SsoError, type CharacterFitting, type Esi, type Sso, type SsoLogin } from "@eveshipfit/esi";
import type { Engine, Fit } from "@eveshipfit/fitting";
import { decodeSnapshot, readSkillLink } from "@eveshipfit/skills";
import type { ChangeChannel, KeyValueStorage, LocalFits, LockProvider, SecretStorage } from "@eveshipfit/storage";
import * as memory from "@eveshipfit/storage/memory";
import { afterEach, beforeEach, expect, test, vi, type Mock } from "vitest";

import { DEFAULT_CHARACTERS_KEY, DEFAULT_TOKEN_KEY_PREFIX, EsiCharacters } from "../src/index.js";

const PILOT = 90000001;
const RIFTER = 587;
const SCOPES = ["esi-skills.read_skills.v1", "esi-skills.read_skillqueue.v1", "esi-fittings.read_fittings.v1"];
const GUNNERY = 3300;
const NAVIGATION = 3449;

const login = (refreshToken = "refresh"): SsoLogin => ({
  characterId: PILOT,
  name: "Pilot",
  scopes: SCOPES,
  accessToken: "access",
  refreshToken,
});

let sso: {
  authorize: Mock<Sso["authorize"]>;
  login: Mock<Sso["login"]>;
  refresh: Mock<Sso["refresh"]>;
  revoke: Mock<Sso["revoke"]>;
};
let esi: {
  characterSkills: Mock<Esi["characterSkills"]>;
  characterSkillQueue: Mock<Esi["characterSkillQueue"]>;
  characterFittings: Mock<Esi["characterFittings"]>;
  addCharacterFitting: Mock<Esi["addCharacterFitting"]>;
  deleteCharacterFitting: Mock<Esi["deleteCharacterFitting"]>;
};
let engine: {
  loadEsiFitting: Mock<Engine["loadEsiFitting"]>;
  saveEsiFitting: Mock<Engine["saveEsiFitting"]>;
};
let localFits: {
  setCharacterFits: Mock<LocalFits["setCharacterFits"]>;
  addCharacterFit: Mock<LocalFits["addCharacterFit"]>;
  fittingId: Mock<LocalFits["fittingId"]>;
  removeCharacterFit: Mock<LocalFits["removeCharacterFit"]>;
};
let storage: KeyValueStorage;
let session: KeyValueStorage;
let secrets: SecretStorage;
let locks: LockProvider;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-10-03T12:00:00Z") });
  sso = {
    authorize: vi.fn<Sso["authorize"]>(async () => ({
      url: "https://login.eveonline.com/",
      state: "state",
      verifier: "verifier",
    })),
    login: vi.fn<Sso["login"]>(async () => login()),
    refresh: vi.fn<Sso["refresh"]>(async () => login("rotated")),
    revoke: vi.fn<Sso["revoke"]>(async () => {}),
  };
  esi = {
    characterSkills: vi.fn<Esi["characterSkills"]>(async () => ({
      skills: [{ skill_id: GUNNERY, active_skill_level: 3, trained_skill_level: 3, skillpoints_in_skill: 0 }],
      total_sp: 0,
    })),
    characterSkillQueue: vi.fn<Esi["characterSkillQueue"]>(async () => []),
    characterFittings: vi.fn<Esi["characterFittings"]>(async () => [fitting(1, "Fleet Rifter")]),
    addCharacterFitting: vi.fn<Esi["addCharacterFitting"]>(async () => 2),
    deleteCharacterFitting: vi.fn<Esi["deleteCharacterFitting"]>(async () => {}),
  };
  engine = {
    loadEsiFitting: vi.fn<Engine["loadEsiFitting"]>((one) => ({
      name: one.name,
      ship: { type_id: one.ship_type_id },
      items: [],
    })),
    saveEsiFitting: vi.fn<Engine["saveEsiFitting"]>((one) => ({
      name: one.name ?? "",
      description: "",
      ship_type_id: one.ship.type_id,
      items: [],
    })),
  };
  localFits = {
    setCharacterFits: vi.fn<LocalFits["setCharacterFits"]>(async () => {}),
    addCharacterFit: vi.fn<LocalFits["addCharacterFit"]>(async () => {}),
    fittingId: vi.fn<LocalFits["fittingId"]>(() => undefined),
    removeCharacterFit: vi.fn<LocalFits["removeCharacterFit"]>(async () => {}),
  };
  storage = memory.keyValueStorage();
  session = memory.keyValueStorage();
  secrets = memory.secretStorage();
  locks = memory.lockProvider();
});

afterEach(() => {
  vi.useRealTimers();
});

const characters = (channel?: ChangeChannel) =>
  new EsiCharacters({
    esi: esi as unknown as Esi,
    sso: sso as unknown as Sso,
    engine: Promise.resolve(engine as unknown as Engine),
    localFits: localFits as unknown as LocalFits,
    storage,
    session,
    secrets,
    locks,
    channel,
  });

function fitting(id: number, name: string): CharacterFitting {
  return { fitting_id: id, name, description: "", ship_type_id: RIFTER, items: [] };
}

const fit = (name: string): Fit => ({ name, ship: { type_id: RIFTER }, items: [] });

async function loggedIn(): Promise<EsiCharacters> {
  const store = characters();
  await store.login();
  await store.finishLogin("code", "state");
  await vi.runAllTimersAsync();
  return store;
}

test("a login adds the character with its skills, and keeps its token in secrets", async () => {
  const store = await loggedIn();

  expect(sso.login).toHaveBeenCalledWith("code", "verifier");
  expect(store.list()).toEqual([
    {
      id: PILOT,
      name: "Pilot",
      skills: { [GUNNERY]: 3 },
      updated: Date.now(),
      status: "ready",
      canReadFits: true,
      canWriteFits: false,
    },
  ]);
  expect(characters().list()).toEqual(store.list());
  expect(await secrets.get(`${DEFAULT_TOKEN_KEY_PREFIX}${PILOT}`)).toBe("refresh");
  expect(storage.getItem(DEFAULT_CHARACTERS_KEY)).not.toContain("refresh");
});

test("a login that was not started here fails", async () => {
  const store = characters();
  await store.login();

  await expect(store.finishLogin("code", "other")).rejects.toThrow("This login was not started here");
  expect(sso.login).not.toHaveBeenCalled();
});

test("a login returns before the skills are in", async () => {
  const { promise, resolve } = Promise.withResolvers<Awaited<ReturnType<Esi["characterSkills"]>>>();
  esi.characterSkills.mockReturnValue(promise);
  const store = characters();
  await store.login();

  await expect(store.finishLogin("code", "state")).resolves.toBe(PILOT);
  expect(store.list()[0]!.status).toBe("loading");

  resolve({ skills: [], total_sp: 0 });
  await vi.runAllTimersAsync();
  expect(store.list()[0]!.status).toBe("ready");
});

test("a character stays loading until its fittings are in", async () => {
  const { promise, resolve } = Promise.withResolvers<CharacterFitting[]>();
  esi.characterFittings.mockReturnValue(promise);
  const store = characters();
  await store.login();
  await store.finishLogin("code", "state");
  await vi.runAllTimersAsync();
  expect(store.list()[0]).toMatchObject({ status: "loading", skills: { [GUNNERY]: 3 } });

  resolve([]);
  await vi.runAllTimersAsync();
  expect(store.list()[0]!.status).toBe("ready");
});

test("skills the queue finished count as trained", async () => {
  esi.characterSkillQueue.mockResolvedValue([
    { skill_id: GUNNERY, finished_level: 4, queue_position: 0, finish_date: "2026-10-03T11:00:00Z" },
    { skill_id: GUNNERY, finished_level: 5, queue_position: 1, finish_date: "2026-10-04T11:00:00Z" },
    { skill_id: NAVIGATION, finished_level: 1, queue_position: 2, finish_date: "2026-10-03T11:30:00Z" },
  ]);

  const store = await loggedIn();

  expect(store.list()[0]!.skills).toEqual({ [GUNNERY]: 4, [NAVIGATION]: 1 });
});

test("the queue does not raise a skill an Alpha clone is capped at", async () => {
  esi.characterSkills.mockResolvedValue({
    skills: [{ skill_id: GUNNERY, active_skill_level: 4, trained_skill_level: 5, skillpoints_in_skill: 0 }],
    total_sp: 0,
  });
  esi.characterSkillQueue.mockResolvedValue([
    { skill_id: GUNNERY, finished_level: 5, queue_position: 0, finish_date: "2026-10-03T11:00:00Z" },
  ]);

  const store = await loggedIn();

  expect(store.list()[0]!.skills).toEqual({ [GUNNERY]: 4 });
});

test("a share link has the skills and what is left of the queue", async () => {
  esi.characterSkills.mockResolvedValue({
    skills: [{ skill_id: GUNNERY, active_skill_level: 3, trained_skill_level: 3, skillpoints_in_skill: 0 }],
    total_sp: 250000,
  });
  esi.characterSkillQueue.mockResolvedValue([
    {
      skill_id: GUNNERY,
      finished_level: 4,
      queue_position: 0,
      start_date: "2026-10-03T11:00:00Z",
      finish_date: "2026-10-04T00:00:00Z",
    },
  ]);
  const publicEsi = {
    character: vi.fn<Esi["character"]>(async () => ({ name: "Pilot", corporation_id: 1000001, birthday: "" })),
    characterCorporationHistory: vi.fn<Esi["characterCorporationHistory"]>(async () => [
      { corporation_id: 1000001, record_id: 1, start_date: "2026-01-01T00:00:00Z" },
    ]),
  };
  Object.assign(esi, publicEsi);
  const store = await loggedIn();

  const link = await store.shareLink(PILOT);

  expect(link.characterId).toBe(PILOT);
  const bytes = Buffer.from(link.data.slice(1, -6), "base64url");
  expect(decodeSnapshot(bytes, [], () => undefined).totalSp).toBe(250000);
  const now = Date.now();
  await expect(readSkillLink(esi as unknown as Esi, link, now)).resolves.toMatchObject({ skills: { [GUNNERY]: 3 } });
  await expect(readSkillLink(esi as unknown as Esi, link, now + 86_400_000)).resolves.toMatchObject({
    skills: { [GUNNERY]: 4 },
  });
});

test("a share link counts what finished since loading, but not what an Alpha clone cannot use", async () => {
  esi.characterSkills.mockResolvedValue({
    skills: [
      { skill_id: GUNNERY, active_skill_level: 3, trained_skill_level: 3, skillpoints_in_skill: 0 },
      { skill_id: NAVIGATION, active_skill_level: 2, trained_skill_level: 4, skillpoints_in_skill: 0 },
    ],
    total_sp: 0,
  });
  esi.characterSkillQueue.mockResolvedValue([
    {
      skill_id: GUNNERY,
      finished_level: 4,
      queue_position: 0,
      start_date: "2026-10-03T11:00:00Z",
      finish_date: "2026-10-03T13:00:00Z",
    },
    {
      skill_id: NAVIGATION,
      finished_level: 5,
      queue_position: 1,
      start_date: "2026-10-03T13:00:00Z",
      finish_date: "2026-10-03T14:00:00Z",
    },
  ]);
  Object.assign(esi, {
    character: vi.fn<Esi["character"]>(async () => ({ name: "Pilot", corporation_id: 1000001, birthday: "" })),
    characterCorporationHistory: vi.fn<Esi["characterCorporationHistory"]>(async () => [
      { corporation_id: 1000001, record_id: 1, start_date: "2026-01-01T00:00:00Z" },
    ]),
  });
  const store = await loggedIn();
  vi.setSystemTime(new Date("2026-10-03T15:00:00Z"));

  const link = await store.shareLink(PILOT);

  await expect(readSkillLink(esi as unknown as Esi, link)).resolves.toMatchObject({
    skills: { [GUNNERY]: 4, [NAVIGATION]: 2 },
  });
});

test("a character without skills yet cannot be shared", async () => {
  await expect(characters().shareLink(PILOT)).rejects.toThrow("not loaded");
});

test("skills load without the queue when it fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  esi.characterSkillQueue.mockRejectedValue(new Error("403"));

  const store = await loggedIn();

  expect(store.list()[0]).toMatchObject({ status: "ready", skills: { [GUNNERY]: 3 } });
});

test("skills that fail to load keep the ones from before", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await loggedIn();
  esi.characterSkills.mockRejectedValue(new Error("503"));
  const store = characters();

  store.load(PILOT);
  await vi.runAllTimersAsync();

  expect(store.list()[0]).toMatchObject({ status: "failed", skills: { [GUNNERY]: 3 } });
});

test("a tab does not undo what another tab stored", async () => {
  const tab = characters();
  await loggedIn();
  sso.login.mockResolvedValue({ ...login("other"), characterId: PILOT + 1, name: "Other" });
  await loggedIn();

  tab.refresh(PILOT);
  await vi.runAllTimersAsync();

  expect(
    characters()
      .list()
      .map((character) => character.name),
  ).toEqual(["Other", "Pilot"]);
});

test("skills stay the same object while their levels do", async () => {
  const store = await loggedIn();
  const skills = store.list()[0]!.skills;

  store.refresh(PILOT);
  await vi.runAllTimersAsync();
  expect(store.list()[0]!.skills).toBe(skills);

  esi.characterSkills.mockResolvedValue({
    skills: [{ skill_id: GUNNERY, active_skill_level: 4, trained_skill_level: 4, skillpoints_in_skill: 0 }],
    total_sp: 0,
  });
  store.refresh(PILOT);
  await vi.runAllTimersAsync();
  expect(store.list()[0]!.skills).toEqual({ [GUNNERY]: 4 });
});

test("loading refreshes the token once per session", async () => {
  await loggedIn();
  const store = characters();

  store.load(PILOT);
  store.load(PILOT);
  expect(store.list()[0]!.status).toBe("loading");
  await vi.runAllTimersAsync();

  expect(sso.refresh).toHaveBeenCalledExactlyOnceWith("refresh");
  expect(store.list()[0]!.status).toBe("ready");
  store.load(PILOT);
  expect(sso.refresh).toHaveBeenCalledTimes(1);
});

test("loading all skips who already loaded; a refresh loads again", async () => {
  const store = await loggedIn();

  store.loadAll();
  expect(sso.refresh).not.toHaveBeenCalled();

  store.refresh(PILOT);
  store.refresh(PILOT);
  await vi.runAllTimersAsync();
  expect(sso.refresh).toHaveBeenCalledExactlyOnceWith("refresh");
  expect(esi.characterSkills).toHaveBeenCalledTimes(2);
});

test("a refresh token another tab used meanwhile is swapped for the one it stored", async () => {
  await loggedIn();
  const store = characters();
  sso.refresh.mockImplementationOnce(async () => {
    await secrets.set(`${DEFAULT_TOKEN_KEY_PREFIX}${PILOT}`, "other");
    throw new SsoError(400, "invalid_grant", undefined);
  });

  store.load(PILOT);
  await vi.runAllTimersAsync();

  expect(sso.refresh).toHaveBeenLastCalledWith("other");
  expect(store.list()[0]!.status).toBe("ready");
});

test("a refresh token EVE no longer accepts expires the login, and keeps the skills", async () => {
  await loggedIn();
  sso.refresh.mockRejectedValue(new SsoError(400, "invalid_grant", undefined));
  const store = characters();

  store.load(PILOT);
  await vi.runAllTimersAsync();

  expect(store.list()[0]).toMatchObject({ status: "expired", skills: { [GUNNERY]: 3 } });
  expect(await secrets.get(`${DEFAULT_TOKEN_KEY_PREFIX}${PILOT}`)).toBeUndefined();
});

test("a legacy character with an inline refresh token migrates its token into secrets on refresh", async () => {
  storage.setItem(
    DEFAULT_CHARACTERS_KEY,
    JSON.stringify([{ id: PILOT, name: "Pilot", refreshToken: "legacy", scopes: SCOPES }]),
  );
  const store = characters();
  expect(store.list()[0]!.status).toBe("ready");

  store.load(PILOT);
  await vi.runAllTimersAsync();

  expect(sso.refresh).toHaveBeenCalledExactlyOnceWith("legacy");
  expect(await secrets.get(`${DEFAULT_TOKEN_KEY_PREFIX}${PILOT}`)).toBe("rotated");
  expect(storage.getItem(DEFAULT_CHARACTERS_KEY)).not.toContain("legacy");
  expect(storage.getItem(DEFAULT_CHARACTERS_KEY)).not.toContain("rotated");
});

test("a character whose secret is missing expires when refreshed", async () => {
  await loggedIn();
  await secrets.remove(`${DEFAULT_TOKEN_KEY_PREFIX}${PILOT}`);
  const store = characters();

  store.load(PILOT);
  await vi.runAllTimersAsync();

  expect(sso.refresh).not.toHaveBeenCalled();
  expect(store.list()[0]!.status).toBe("expired");
});

test("a login keeps the character's fittings as its fits", async () => {
  await loggedIn();

  expect(esi.characterFittings).toHaveBeenCalledWith(PILOT, "access");
  expect(localFits.setCharacterFits).toHaveBeenCalledExactlyOnceWith(PILOT, new Map([[1, fit("Fleet Rifter")]]));
});

test("a fitting the engine cannot read is left out", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  esi.characterFittings.mockResolvedValue([fitting(1, "Broken"), fitting(2, "Fleet Rifter")]);
  engine.loadEsiFitting.mockImplementationOnce(() => {
    throw new Error("unknown type");
  });

  await loggedIn();

  expect(localFits.setCharacterFits).toHaveBeenCalledExactlyOnceWith(PILOT, new Map([[2, fit("Fleet Rifter")]]));
});

test("fittings that fail to load keep the fits from before, and mark the character failed", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  esi.characterFittings.mockRejectedValue(new Error("503"));

  const store = await loggedIn();

  expect(localFits.setCharacterFits).not.toHaveBeenCalled();
  expect(store.list()[0]).toMatchObject({ status: "failed", skills: { [GUNNERY]: 3 } });
});

test("a login from before fittings were asked for cannot read them", async () => {
  sso.login.mockResolvedValue({ ...login(), scopes: SCOPES.slice(0, 2) });

  const store = await loggedIn();

  expect(esi.characterFittings).not.toHaveBeenCalled();
  expect(store.list()[0]!.canReadFits).toBe(false);
});

test("a character stored before scopes were kept cannot read fittings", async () => {
  storage.setItem(DEFAULT_CHARACTERS_KEY, JSON.stringify([{ id: PILOT, name: "Pilot", refreshToken: "refresh" }]));

  expect(characters().list()[0]!.canReadFits).toBe(false);
});

test("a removed character is forgotten with its fits, and its login revoked", async () => {
  const store = await loggedIn();

  store.remove(PILOT);
  await vi.runAllTimersAsync();

  expect(store.list()).toEqual([]);
  expect(characters().list()).toEqual([]);
  expect(localFits.setCharacterFits).toHaveBeenLastCalledWith(PILOT, new Map());
  expect(sso.revoke).toHaveBeenCalledWith("refresh");
  expect(await secrets.get(`${DEFAULT_TOKEN_KEY_PREFIX}${PILOT}`)).toBeUndefined();
});

test("a character removed while it loads stays removed", async () => {
  const store = await loggedIn();

  store.refresh(PILOT);
  store.remove(PILOT);
  await vi.runAllTimersAsync();

  expect(store.list()).toEqual([]);
  expect(characters().list()).toEqual([]);
  expect(localFits.setCharacterFits).toHaveBeenLastCalledWith(PILOT, new Map());
  expect(await secrets.get(`${DEFAULT_TOKEN_KEY_PREFIX}${PILOT}`)).toBeUndefined();
});

test("two tabs loading at once refresh the token one after the other", async () => {
  await loggedIn();
  sso.refresh.mockResolvedValueOnce(login("first")).mockResolvedValueOnce(login("second"));
  const store = characters();
  const otherTab = characters();

  store.load(PILOT);
  otherTab.load(PILOT);
  await vi.runAllTimersAsync();

  expect(sso.refresh.mock.calls).toEqual([["refresh"], ["first"]]);
  expect(otherTab.list()[0]!.status).toBe("ready");
});

test("a change channel syncs character updates across instances until closed", async () => {
  const hub = new memory.ChangeHub();
  const first = characters(hub.channel());
  const second = characters(hub.channel());
  const listener = vi.fn<() => void>();
  second.subscribe(listener);

  await first.login();
  await first.finishLogin("code", "state");
  await vi.runAllTimersAsync();

  expect(second.list().map((one) => one.name)).toEqual(["Pilot"]);
  expect(listener).toHaveBeenCalled();

  listener.mockClear();
  second.close();
  first.remove(PILOT);
  await vi.runAllTimersAsync();

  expect(listener).not.toHaveBeenCalled();
  first.close();
});

const WRITE_SCOPE = "esi-fittings.write_fittings.v1";

test("a login only asks to write fittings when told to", async () => {
  const store = characters();

  await store.login();
  expect(sso.authorize).toHaveBeenLastCalledWith(SCOPES);

  await store.login(true);
  expect(sso.authorize).toHaveBeenLastCalledWith([...SCOPES, WRITE_SCOPE]);
});

test("a login keeps whether it may write fittings", async () => {
  sso.login.mockResolvedValue({ ...login(), scopes: [...SCOPES, WRITE_SCOPE] });
  const store = await loggedIn();

  expect(store.list()[0]!.canWriteFits).toBe(true);
  expect(characters().list()[0]!.canWriteFits).toBe(true);
});

test("saving a fit posts it and keeps it with its new fitting ID", async () => {
  const store = await loggedIn();
  const brawler = fit("Brawler");

  await store.saveFit(PILOT, brawler);

  expect(esi.addCharacterFitting).toHaveBeenCalledWith(
    PILOT,
    { name: "Brawler", description: "", ship_type_id: RIFTER, items: [] },
    "access",
  );
  expect(esi.deleteCharacterFitting).not.toHaveBeenCalled();
  expect(localFits.addCharacterFit).toHaveBeenCalledWith(PILOT, 2, brawler, undefined);
});

test("saving over a fit keeps its description and deletes the old fitting after the new one is saved", async () => {
  const store = await loggedIn();
  localFits.fittingId.mockReturnValue(1);
  esi.characterFittings.mockResolvedValue([{ ...fitting(1, "Fleet Rifter"), description: "Keep this" }]);

  await store.saveFit(PILOT, fit("Fleet Rifter"), true);

  expect(esi.addCharacterFitting).toHaveBeenCalledWith(
    PILOT,
    expect.objectContaining({ description: "Keep this" }),
    "access",
  );

  expect(esi.addCharacterFitting.mock.invocationCallOrder[0]!).toBeLessThan(
    esi.deleteCharacterFitting.mock.invocationCallOrder[0]!,
  );
  expect(esi.deleteCharacterFitting).toHaveBeenCalledWith(PILOT, 1, "access");
  expect(localFits.addCharacterFit).toHaveBeenCalledWith(PILOT, 2, fit("Fleet Rifter"), 1);
});

test("the old fitting stays listed when deleting it fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const store = await loggedIn();
  localFits.fittingId.mockReturnValue(1);
  esi.deleteCharacterFitting.mockRejectedValue(new Error("nope"));

  await store.saveFit(PILOT, fit("Fleet Rifter"), true);

  expect(localFits.addCharacterFit).toHaveBeenCalledWith(PILOT, 2, fit("Fleet Rifter"), undefined);
});

test("a failed save rejects and keeps nothing", async () => {
  const store = await loggedIn();
  esi.addCharacterFitting.mockRejectedValue(new Error("nope"));

  await expect(store.saveFit(PILOT, fit("Brawler"))).rejects.toThrow("nope");

  expect(localFits.addCharacterFit).not.toHaveBeenCalled();
  expect(store.list()[0]!.status).toBe("ready");
});

test("saving needs a login EVE still accepts", async () => {
  const store = await loggedIn();
  sso.refresh.mockRejectedValue(new SsoError(400, "invalid_grant", undefined));

  await expect(store.saveFit(PILOT, fit("Brawler"))).rejects.toThrow("needs to log in again");

  expect(esi.addCharacterFitting).not.toHaveBeenCalled();
  expect(store.list()[0]!.status).toBe("expired");
});

test("ESI's cached fittings do not undo a save, until the cache has passed", async () => {
  const store = await loggedIn();
  await store.saveFit(PILOT, fit("Brawler"));
  localFits.setCharacterFits.mockClear();

  store.refresh(PILOT);
  await vi.advanceTimersByTimeAsync(1000);
  expect(localFits.setCharacterFits).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(300_000);
  store.refresh(PILOT);
  await vi.advanceTimersByTimeAsync(1000);
  expect(localFits.setCharacterFits).toHaveBeenCalled();
});

test("only a save that may replace deletes the fit with the same name", async () => {
  const store = await loggedIn();
  localFits.fittingId.mockReturnValue(1);

  await store.saveFit(PILOT, fit("Fleet Rifter"));

  expect(esi.deleteCharacterFitting).not.toHaveBeenCalled();
  expect(localFits.addCharacterFit).toHaveBeenCalledWith(PILOT, 2, fit("Fleet Rifter"), undefined);
});

test("a fitting that is already gone counts as replaced", async () => {
  const store = await loggedIn();
  localFits.fittingId.mockReturnValue(1);
  esi.deleteCharacterFitting.mockRejectedValue(new EsiError("/fittings/1", 404, undefined));

  await store.saveFit(PILOT, fit("Fleet Rifter"), true);

  expect(localFits.addCharacterFit).toHaveBeenCalledWith(PILOT, 2, fit("Fleet Rifter"), 1);
});

test("a save waits for a running refresh, so each uses the newest token", async () => {
  const store = await loggedIn();
  sso.refresh.mockClear();

  store.refresh(PILOT);
  const saving = store.saveFit(PILOT, fit("Brawler"));
  await vi.runAllTimersAsync();
  await saving;

  expect(sso.refresh.mock.calls).toEqual([["refresh"], ["rotated"]]);
});

test("deleting a fit deletes it in EVE and here", async () => {
  const store = await loggedIn();
  localFits.fittingId.mockReturnValue(1);

  await store.deleteFit(PILOT, fit("Fleet Rifter"));

  expect(esi.deleteCharacterFitting).toHaveBeenCalledWith(PILOT, 1, "access");
  expect(localFits.removeCharacterFit).toHaveBeenCalledWith(PILOT, 1);
});

test("a fit EVE already lost is removed here too", async () => {
  const store = await loggedIn();
  localFits.fittingId.mockReturnValue(1);
  esi.deleteCharacterFitting.mockRejectedValue(new EsiError("/fittings/1", 404, undefined));

  await store.deleteFit(PILOT, fit("Fleet Rifter"));

  expect(localFits.removeCharacterFit).toHaveBeenCalledWith(PILOT, 1);
});

test("a failed delete rejects and keeps the fit", async () => {
  const store = await loggedIn();
  localFits.fittingId.mockReturnValue(1);
  esi.deleteCharacterFitting.mockRejectedValue(new EsiError("/fittings/1", 500, undefined));

  await expect(store.deleteFit(PILOT, fit("Fleet Rifter"))).rejects.toThrow("HTTP 500");

  expect(localFits.removeCharacterFit).not.toHaveBeenCalled();
});

test("ESI's cached fittings do not bring back a deleted fit", async () => {
  const store = await loggedIn();
  localFits.fittingId.mockReturnValue(1);
  await store.deleteFit(PILOT, fit("Fleet Rifter"));
  localFits.setCharacterFits.mockClear();

  store.refresh(PILOT);
  await vi.advanceTimersByTimeAsync(1000);

  expect(localFits.setCharacterFits).not.toHaveBeenCalled();
});
