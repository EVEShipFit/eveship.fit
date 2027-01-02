import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";

import { Esi } from "@eveshipfit/esi";
import { Sde } from "@eveshipfit/sde-loader";
import { describe, expect, test, vi } from "vitest";

vi.mock("@eveshipfit/dogma-engine", () => {
  throw new Error("@eveshipfit/fitting core must not import @eveshipfit/dogma-engine at runtime");
});

import {
  Engine,
  failedLine,
  isDogmaError,
  type Character,
  type DogmaBackend,
  type Fit,
  type ItemResult,
} from "../src/index.js";

const require = createRequire(import.meta.url);
const sde = new Sde(readFileSync(require.resolve("@eveshipfit/sde/dist/sde.dat")));

function itemResult(attributes: Record<number, number> = {}): ItemResult {
  return {
    attributes: new Map(Object.entries(attributes).map(([id, value]) => [Number(id), { base: value, value }])),
    state: "active",
    max_state: "active",
    charge: undefined,
  };
}

function mockBackend() {
  const cpuOutput = sde.attributeId("cpuOutput")!;
  const hiSlots = sde.attributeId("hiSlots")!;
  const medSlots = sde.attributeId("medSlots")!;
  const lowSlots = sde.attributeId("lowSlots")!;
  const rigSlots = sde.attributeId("rigSlots")!;

  const emptyFit: Fit = { name: "Mock Rifter", ship: { type_id: 587 }, items: [] };

  return {
    calculate: vi.fn<DogmaBackend["calculate"]>((fit) => ({
      ship: itemResult({ [cpuOutput]: 140, [hiSlots]: 4, [medSlots]: 3, [lowSlots]: 3, [rigSlots]: 3 }),
      items: fit.items.map(() => itemResult()),
      character: itemResult(),
      violations: [],
    })),
    beacon: vi.fn<DogmaBackend["beacon"]>(() => ({ buffs: [], effects: [] })),
    importFit: vi.fn<DogmaBackend["importFit"]>((text, character) => ({
      fit: { ...emptyFit, name: `imported:${text}`, character },
      format: "eft",
    })),
    saveEft: vi.fn<DogmaBackend["saveEft"]>((fit) => `[Rifter, ${fit.name ?? ""}]\n`),
    saveEsf: vi.fn<DogmaBackend["saveEsf"]>((fit) => `%esf/1\n${fit.name ?? ""}\n`),
    loadDna: vi.fn<DogmaBackend["loadDna"]>((dna) => ({ ...emptyFit, name: `dna:${dna}` })),
    loadEsiFitting: vi.fn<DogmaBackend["loadEsiFitting"]>((fitting) => ({
      name: fitting.name,
      ship: { type_id: fitting.ship_type_id },
      items: [],
    })),
    saveEsiFitting: vi.fn<DogmaBackend["saveEsiFitting"]>((fit) => ({
      name: fit.name ?? "",
      ship_type_id: fit.ship.type_id,
      items: fit.items.map((item, index) => ({
        type_id: item.type_id,
        flag: `LoSlot${index}`,
        quantity: item.quantity ?? 1,
      })),
    })),
    loadEsiKillmail: vi.fn<DogmaBackend["loadEsiKillmail"]>((killmail) => ({
      name: `km:${killmail.killmail_id}`,
      ship: { type_id: killmail.victim.ship_type_id },
      items: [],
    })),
    loadLink: vi.fn<DogmaBackend["loadLink"]>((version, payload) => ({ ...emptyFit, name: `${version}:${payload}` })),
    saveEsfLink: vi.fn<DogmaBackend["saveEsfLink"]>((fit) => `encoded-${fit.ship.type_id}`),
    postLoad: vi.fn<DogmaBackend["postLoad"]>((fit) => ({
      ...fit,
      name: `${fit.name ?? ""}:settled`,
    })),
  } satisfies DogmaBackend;
}

describe("Engine with injected mock DogmaBackend (no WASM)", () => {
  test("calculate and FitStore work with an injected DogmaBackend", () => {
    const backend = mockBackend();
    const engine = new Engine(sde, backend);
    const cannon = sde.typeByName("200mm AutoCannon II")!.id;

    const store = engine.createFit({ ship: 587 });
    expect(store.getSnapshot().stats.ship.get("cpuOutput")).toBe(140);
    expect(store.getSnapshot().stats.slots.high).toEqual({ used: 0, total: 4 });
    expect(backend.calculate).toHaveBeenCalledWith(
      expect.objectContaining({ ship: { type_id: 587 }, character: engine.defaultCharacter }),
      { validate: true },
    );

    store.fit(cannon);
    expect(store.getSnapshot().stats.slots.high).toEqual({ used: 1, total: 4 });
    store.undo();
    expect(store.getSnapshot().stats.slots.high).toEqual({ used: 0, total: 4 });
  });

  test("loadText and saveText delegate to DogmaBackend and strip character", () => {
    const backend = mockBackend();
    const engine = new Engine(sde, backend);
    const character: Character = { skills: { 3300: 5 } };

    const fit = engine.loadText("[Rifter, Test]", character);

    expect(backend.importFit).toHaveBeenCalledWith("[Rifter, Test]", character);
    expect(fit).toEqual({ name: "imported:[Rifter, Test]", ship: { type_id: 587 }, items: [] });
    expect("character" in fit).toBe(false);
    expect(engine.saveText(fit, "eft")).toBe("[Rifter, imported:[Rifter, Test]]\n");
    expect(engine.saveText(fit, "esf")).toBe("%esf/1\nimported:[Rifter, Test]\n");
  });

  test("loadLink and saveLink delegate to DogmaBackend across link formats", async () => {
    const backend = mockBackend();
    const esi = new Esi({ userAgent: "test" });
    vi.spyOn(esi, "killmail").mockResolvedValue({
      killmail_id: 42,
      killmail_time: "2026-09-30T12:00:00Z",
      solar_system_id: 30000142,
      victim: { ship_type_id: 587, damage_taken: 100, items: [] },
      attackers: [],
    });
    const engine = new Engine(sde, backend, { esi });
    const character: Character = { skills: { 3300: 4 } };

    expect(engine.saveLink({ ship: { type_id: 587 }, items: [] })).toBe("esf1:encoded-587");

    const fromEsf1 = await engine.loadLink("esf1:abc", character);
    expect(backend.importFit).toHaveBeenCalledWith("esf1:abc", character);
    expect(fromEsf1.name).toBe("imported:esf1:abc");

    const fromDna = await engine.loadLink("dna:587::", character);
    expect(backend.loadDna).toHaveBeenCalledWith("587::");
    expect(backend.postLoad).toHaveBeenCalledWith(expect.objectContaining({ name: "dna:587::", character }));
    expect(fromDna.name).toBe("dna:587:::settled");
    expect("character" in fromDna).toBe(false);

    const fromKillmail = await engine.loadLink("killmail:42/deadbeef", character);
    expect(backend.loadEsiKillmail).toHaveBeenCalledWith(expect.objectContaining({ killmail_id: 42 }));
    expect(fromKillmail.name).toBe("km:42:settled");

    const eftLink = `eft:${gzipSync("[Rifter, X]").toString("base64")}`;
    const fromEft = await engine.loadLink(eftLink, character);
    expect(backend.loadLink).toHaveBeenCalledWith("eft", "[Rifter, X]");
    expect(fromEft.name).toBe("eft:[Rifter, X]:settled");

    const v3Link = `v3:${gzipSync("ship,587,Y,").toString("base64")}`;
    const fromV3 = await engine.loadLink(v3Link, character);
    expect(backend.loadLink).toHaveBeenCalledWith("v3", "ship,587,Y,");
    expect(fromV3.name).toBe("v3:ship,587,Y,");
  });

  test("loadEsiFitting and saveEsiFitting delegate to DogmaBackend", () => {
    const backend = mockBackend();
    const engine = new Engine(sde, backend);
    const damageControl = sde.typeByName("Damage Control II")!.id;
    const cannon = sde.typeByName("200mm AutoCannon II")!.id;
    const emp = sde.typeByName("EMP S")!.id;
    const load = Math.floor(sde.type(cannon)!.capacity! / sde.type(emp)!.volume!);

    const loaded = engine.loadEsiFitting({
      fitting_id: 7,
      name: "Saved Fit",
      description: "",
      ship_type_id: 587,
      items: [],
    });
    expect(backend.loadEsiFitting).toHaveBeenCalled();
    expect(backend.postLoad).toHaveBeenCalled();
    expect(loaded.name).toBe("Saved Fit:settled");
    expect("character" in loaded).toBe(false);

    const saved = engine.saveEsiFitting({
      name: "Mutated",
      ship: { type_id: 587 },
      items: [
        { type_id: 47702, slot: { type: "low", index: 0 }, state: "active", mutation: { base: damageControl } },
        { type_id: cannon, slot: { type: "high", index: 0 }, state: "active", charge: { type_id: emp } },
      ],
    });
    expect(backend.saveEsiFitting).toHaveBeenCalledWith({
      name: "Mutated",
      ship: { type_id: 587 },
      items: [
        { type_id: damageControl, slot: { type: "low", index: 0 }, state: "active" },
        { type_id: cannon, slot: { type: "high", index: 0 }, state: "active", charge: { type_id: emp } },
      ],
    });
    expect(saved).toEqual({
      description: "",
      name: "Mutated",
      ship_type_id: 587,
      items: [
        { type_id: damageControl, flag: "LoSlot0", quantity: 1 },
        { type_id: cannon, flag: "LoSlot1", quantity: 1 },
        { type_id: emp, flag: "Cargo", quantity: load },
      ],
    });
  });
});

describe("plain DogmaError contract", () => {
  test("recognises plain Error instances with DogmaError fields from native or custom backends", () => {
    const unknownType = Object.assign(new Error("EFT: unknown type Damage Contrl II"), {
      name: "DogmaError",
      code: "UNKNOWN_TYPE",
      type_name: "Damage Contrl II",
    });
    const malformed = Object.assign(new Error("esf/1: bad syntax"), {
      name: "DogmaError",
      code: "MALFORMED_FIT",
      line: 3,
    });

    expect(isDogmaError(unknownType)).toBe(true);
    expect(isDogmaError(malformed)).toBe(true);
    expect(failedLine("\n[Rifter, My Rifter]\nDamage Control II\nDamage Contrl II\n", unknownType)).toBe(4);
    expect(failedLine("\n\n%esf/1\nRifter\n  ::::\n", malformed)).toBe(5);
  });

  test("recognises plain error-like objects (e.g. cross-realm or native bridge errors)", () => {
    const plainUnknownType = {
      name: "DogmaError",
      message: "EFT: unknown type EMP Z",
      code: "UNKNOWN_TYPE",
      type_name: "EMP Z",
    };
    const plainMalformed = {
      name: "DogmaError",
      message: "esf/1: invalid line",
      code: "MALFORMED_FIT",
      line: 2,
    };

    expect(isDogmaError(plainUnknownType)).toBe(true);
    expect(isDogmaError(plainMalformed)).toBe(true);
    expect(failedLine("[Rifter, Guns]\n\n200mm AutoCannon II, EMP Z\n", plainUnknownType)).toBe(3);
    expect(failedLine("\n%esf/1\n  ::::\n", plainMalformed)).toBe(3);
  });

  test("rejects non-DogmaError values", () => {
    expect(isDogmaError(new Error("plain"))).toBe(false);
    expect(isDogmaError(Object.assign(new Error("missing code"), { name: "DogmaError" }))).toBe(false);
    expect(isDogmaError({ name: "DogmaError", code: "MALFORMED_FIT" })).toBe(false);
    expect(isDogmaError(null)).toBe(false);
    expect(isDogmaError(undefined)).toBe(false);
    expect(isDogmaError("DogmaError")).toBe(false);
    expect(failedLine("[Rifter, Test]\n", { name: "DogmaError", message: "missing code" })).toBeUndefined();
  });
});
