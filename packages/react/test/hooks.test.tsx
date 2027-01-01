// @vitest-environment jsdom
import { EsiCharacters, ImportedCharacters } from "@eveshipfit/characters";
import { Esi, type Sso } from "@eveshipfit/esi";
import { Engine, mutaplasmidsOf, rollMutation, type FitStore } from "@eveshipfit/fitting";
import type { Hologram } from "@eveshipfit/hologram";
import type { Images } from "@eveshipfit/images";
import type { MarketGroupNode, ModuleGroupNode, SdeType } from "@eveshipfit/sde-loader";
import { Pricer, esiPrices, zKillboardPrices, type ZKillboardPriceSource } from "@eveshipfit/pricing";
import * as memory from "@eveshipfit/storage/memory";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, expect, test, vi } from "vitest";

import {
  EngineProvider,
  EveShipFitProvider,
  FitProvider,
  HologramProvider,
  ImagesProvider,
  TextsProvider,
  useAttribute,
  useAttributeTooltip,
  useBayContents,
  useBayUsage,
  useBoosters,
  useBrowse,
  useCanFit,
  useCharacters,
  useChargedModules,
  useChargeSearch,
  useChargeTree,
  useCharges,
  useDamageProfiles,
  useDrag,
  useDroneRoom,
  useEngine,
  useFit,
  useFitHistory,
  useFitPrice,
  useFitSaving,
  useFitStore,
  useFighterTubes,
  useFighterTubeUsage,
  useHardpoints,
  useHasFit,
  useFitRefuses,
  useHasRoom,
  useHologram,
  useHullRefuses,
  useHullTree,
  useImages,
  useInfo,
  useImplants,
  useImplantSearch,
  useImplantTree,
  useLocalFits,
  useMarketTree,
  useMissingSkills,
  useModes,
  useModuleSearch,
  useModuleTree,
  usePersonalFits,
  usePlacement,
  usePreview,
  useRackUsage,
  useRefusal,
  useSde,
  useShowInfo,
  useSlots,
  useSnapshot,
  useStats,
  useType,
  useTypeBonuses,
  useTypePrice,
  useViolations,
  type EveShipFitProviderProps,
} from "../src/index.js";
import { testEngine, testTexts } from "./files.js";

const RIFTER = 587;
const DAMAGE_CONTROL_II = 2048;

let engine: Engine;
beforeAll(async () => {
  engine = await testEngine();
});

function render<T>(hook: () => T, props: Omit<EveShipFitProviderProps, "engine"> = {}) {
  const { localFits = memory.localFits(), damageProfiles = memory.damageProfiles(), ...rest } = props;
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={engine} localFits={localFits} damageProfiles={damageProfiles} {...rest}>
        {children}
      </EveShipFitProvider>
    ),
  });
}

function withDamageControl(): FitStore {
  return engine.createFit({
    ship: { type_id: RIFTER },
    items: [{ type_id: DAMAGE_CONTROL_II, slot: { type: "low", index: 2 }, state: "active" }],
  });
}

test("hooks throw outside the provider", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => renderHook(() => useEngine())).toThrow("This hook needs to be inside <EngineProvider>");
  expect(() => renderHook(() => useFit())).toThrow("This hook needs to be inside <FitProvider>");
});

test("EngineProvider serves app-wide hooks without a FitProvider", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const localFits = memory.localFits();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <EngineProvider engine={engine} localFits={localFits}>
      {children}
    </EngineProvider>
  );

  const { result } = renderHook(() => ({ engine: useEngine(), sde: useSde(), localFits: useLocalFits() }), { wrapper });
  expect(result.current.engine).toBe(engine);
  expect(result.current.sde).toBe(engine.sde);
  expect(result.current.localFits.fits).toEqual([]);

  expect(() => renderHook(() => useFit(), { wrapper })).toThrow("This hook needs to be inside <FitProvider>");
});

test("FitProviders under one EngineProvider isolate per-fit state and share app-wide stores", () => {
  const localFits = memory.localFits();
  const damageProfiles = memory.damageProfiles();
  damageProfiles.save({ name: "Thermal", profile: { em: 0, thermal: 1, kinetic: 0, explosive: 0 } });
  const firstFit = engine.createFit({ ship: { type_id: RIFTER }, items: [] });
  const secondFit = engine.createFit({ ship: { type_id: byName("Tristan").id }, items: [] });

  const first = renderHook(
    () => ({
      fit: useFit(),
      preview: usePreview(),
      characters: useCharacters(),
      profiles: useDamageProfiles(),
      localFits: useLocalFits(),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <EngineProvider engine={engine} localFits={localFits} damageProfiles={damageProfiles}>
          <FitProvider fit={firstFit} damageProfile="Thermal">
            {children}
          </FitProvider>
        </EngineProvider>
      ),
    },
  );
  const second = renderHook(
    () => ({
      fit: useFit(),
      preview: usePreview(),
      characters: useCharacters(),
      profiles: useDamageProfiles(),
      localFits: useLocalFits(),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <EngineProvider engine={engine} localFits={localFits} damageProfiles={damageProfiles}>
          <FitProvider fit={secondFit} character="no-skills">
            {children}
          </FitProvider>
        </EngineProvider>
      ),
    },
  );

  expect(first.result.current.fit.ship.type_id).toBe(RIFTER);
  expect(second.result.current.fit.ship.type_id).toBe(byName("Tristan").id);
  expect(first.result.current.profiles.current).toBe("Thermal");
  expect(second.result.current.profiles.current).toBeUndefined();
  expect(first.result.current.characters.current).toBe("all-skills-v");
  expect(second.result.current.characters.current).toBe("no-skills");

  act(() => first.result.current.preview.show((draft) => void draft.fit(DAMAGE_CONTROL_II)));
  expect(first.result.current.preview.preview).toBeDefined();
  expect(second.result.current.preview.preview).toBeUndefined();

  act(() => first.result.current.localFits.save(first.result.current.fit));
  expect(second.result.current.localFits.fits).toEqual([first.result.current.fit]);
});

test("a nested FitProvider overrides only the fit-level contexts", () => {
  const outerFit = engine.createFit({ ship: { type_id: RIFTER }, items: [] });
  const innerFit = engine.createFit({ ship: { type_id: byName("Tristan").id }, items: [] });
  const localFits = memory.localFits();

  const { result } = renderHook(() => ({ fit: useFit(), engine: useEngine(), localFits: useLocalFits() }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={engine} fit={outerFit} localFits={localFits}>
        <FitProvider fit={innerFit}>{children}</FitProvider>
      </EveShipFitProvider>
    ),
  });

  expect(result.current.engine).toBe(engine);
  expect(result.current.fit.ship.type_id).toBe(byName("Tristan").id);
  act(() => result.current.localFits.save(result.current.fit));
  expect(localFits.list()).toEqual([result.current.fit]);
});

test("provider defaults localFits and damageProfiles to in-memory stores", () => {
  const { result } = renderHook(() => ({ localFits: useLocalFits(), profiles: useDamageProfiles(), fit: useFit() }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={engine}>{children}</EveShipFitProvider>
    ),
  });

  act(() => result.current.localFits.save(result.current.fit));
  expect(result.current.localFits.fits).toEqual([result.current.fit]);

  act(() => result.current.profiles.save({ name: "EM", profile: { em: 1, thermal: 0, kinetic: 0, explosive: 0 } }));
  expect(result.current.profiles.profiles).toHaveLength(1);
});

test("login invokes onLogin with the authorization URL and is unavailable without onLogin", async () => {
  const localFits = memory.localFits();
  const characters = new EsiCharacters({
    esi: {} as unknown as Esi,
    sso: {
      authorize: async () => ({ url: "https://login.eveonline.com/auth", state: "state", verifier: "verifier" }),
    } as unknown as Sso,
    engine: Promise.resolve(engine),
    localFits,
    storage: memory.keyValueStorage(),
    session: memory.keyValueStorage(),
    secrets: memory.secretStorage(),
  });

  const withoutHandler = render(() => useCharacters(), { characters, localFits });
  expect(withoutHandler.result.current.login).toBeUndefined();

  const onLogin = vi.fn<(url: string) => void>();
  const withHandler = render(() => useCharacters(), { characters, localFits, onLogin });
  expect(withHandler.result.current.login).toBeDefined();

  withHandler.result.current.login!(true);
  await waitFor(() => expect(onLogin).toHaveBeenCalledWith("https://login.eveonline.com/auth"));
});

test("without a fit, the provider starts an empty Rifter", () => {
  const { result } = render(() => ({ engine: useEngine(), sde: useSde(), fit: useFit() }));

  expect(result.current.engine).toBe(engine);
  expect(result.current.sde).toBe(engine.sde);
  expect(result.current.fit.ship.type_id).toBe(RIFTER);
  expect(result.current.fit.items).toEqual([]);
});

test("an empty store has no fit until one is put in", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fit = engine.createFit();
  const { result } = render(
    () => ({
      store: useFitStore(),
      hasFit: useHasFit(),
      preview: usePreview(),
      canFit: useCanFit(),
      refuses: useHullRefuses(),
      hasRoom: useHasRoom(),
      charged: useChargedModules(),
      info: useInfo({ typeId: RIFTER, ref: "ship" }),
      missing: useMissingSkills(),
    }),
    { fit },
  );
  expect(() => render(() => useFit(), { fit })).toThrow("There is no fit yet");

  expect(result.current.hasFit).toBe(false);
  act(() => result.current.preview.show((draft) => void draft.fit(DAMAGE_CONTROL_II)));
  expect(result.current.preview.preview).toBeUndefined();
  expect(result.current.canFit(byName("Damage Control II"))).toBe(false);
  expect(result.current.refuses(byName("Damage Control II"))).toBe(false);
  expect(result.current.hasRoom(byName("Damage Control II"))).toBe(false);
  expect(result.current.charged).toEqual([]);
  expect(result.current.info.ship).toBe(false);
  expect(result.current.missing([RIFTER])).toEqual([]);

  act(() => result.current.store.setCharacter({ skills: {} }));
  expect(result.current.missing([RIFTER])).not.toEqual([]);

  act(() => result.current.store.replace({ ship: { type_id: RIFTER }, items: [] }));
  expect(result.current.hasFit).toBe(true);
  expect(result.current.canFit(byName("Damage Control II"))).toBe(true);
  expect(result.current.info.ship).toBe(true);
});

test("a change to the fit re-renders", () => {
  const { result } = render(() => ({ store: useFitStore(), fit: useFit() }));

  act(() => void result.current.store.fit(DAMAGE_CONTROL_II));
  expect(result.current.fit.items.map((item) => item.type_id)).toEqual([DAMAGE_CONTROL_II]);
});

test("the stats are the preview's until it is cleared", () => {
  const { result } = render(() => ({ preview: usePreview(), stats: useStats(), snapshot: useSnapshot() }));

  act(() => result.current.preview.show((draft) => void draft.fit(DAMAGE_CONTROL_II)));
  expect(result.current.stats).toBe(result.current.preview.preview?.after.stats);

  act(() => result.current.preview.clear());
  expect(result.current.preview.preview).toBeUndefined();
  expect(result.current.stats).toBe(result.current.snapshot.stats);
});

test("a drop target only clears the preview it showed", () => {
  const { result } = render(() => usePreview());

  act(() => result.current.show((draft) => void draft.fit(DAMAGE_CONTROL_II), "slot"));
  act(() => result.current.show((draft) => void draft.fit(DAMAGE_CONTROL_II), "bay"));
  act(() => result.current.clear("slot"));
  expect(result.current.preview).toBeDefined();

  act(() => result.current.clear("bay"));
  expect(result.current.preview).toBeUndefined();
});

test("a preview is dropped when the fit changes", () => {
  const { result } = render(() => ({ store: useFitStore(), preview: usePreview(), stats: useStats() }));

  act(() => result.current.preview.show((draft) => void draft.fit(DAMAGE_CONTROL_II)));
  act(() => result.current.store.setName("Changed"));

  expect(result.current.preview.preview).toBeUndefined();
  expect(result.current.stats).toBe(result.current.store.getSnapshot().stats);
});

test("attributes are formatted the way EVE shows them", () => {
  const { result } = render(() => ({
    resonance: useAttribute("shieldEmDamageResonance"),
    custom: useAttribute("cpuOutput", { format: (value) => `${value} CPU` }),
    unknown: useAttribute("noSuchAttribute"),
    missing: useAttribute("damagePerSecondWithoutReload", { fallback: 0, decimals: 1, fixed: true }),
  }));

  expect(result.current.resonance).toEqual({ value: 1, text: "0 %", change: undefined });
  expect(result.current.custom.text).toMatch(/^[\d.]+ CPU$/);
  expect(result.current.unknown).toEqual({ value: undefined, text: "–", change: undefined });
  expect(result.current.missing).toEqual({ value: 0, text: "0.0 DPS", change: undefined });
});

test("attributes say whether a preview makes them better or worse", () => {
  const { result } = render(() => ({ preview: usePreview(), resonance: useAttribute("shieldEmDamageResonance") }), {
    fit: withDamageControl(),
  });

  act(() => result.current.preview.show((draft) => draft.remove(0)));
  expect(result.current.resonance).toEqual({ value: 1, text: "0 %", change: "worse" });

  act(() => result.current.preview.show((draft) => draft.setName("Changed")));
  expect(result.current.resonance.change).toBeUndefined();
});

test("attributes of an item", () => {
  const { result } = render(() => ({ item: useAttribute("cpu", { of: 0 }), ship: useAttribute("cpu") }), {
    fit: withDamageControl(),
  });
  expect(result.current.item.text).toMatch(/^[\d.]+ tf$/);
  expect(result.current.ship.value).toBeUndefined();
});

test("undo and redo", () => {
  const { result } = render(() => ({ store: useFitStore(), history: useFitHistory(), fit: useFit() }));
  expect(result.current.history.canUndo).toBe(false);

  act(() => void result.current.store.fit(DAMAGE_CONTROL_II));
  expect(result.current.history.canUndo).toBe(true);

  act(() => result.current.history.undo());
  expect(result.current.fit.items).toEqual([]);
  expect(result.current.history.canRedo).toBe(true);

  act(() => result.current.history.redo());
  expect(result.current.fit.items).toHaveLength(1);
});

test("going back in the history", () => {
  const { result } = render(() => ({ store: useFitStore(), history: useFitHistory(), fit: useFit() }));
  act(() => void result.current.store.fit(DAMAGE_CONTROL_II));
  act(() => void result.current.store.fit(DAMAGE_CONTROL_II));
  expect(result.current.history).toMatchObject({ length: 3, position: 2 });

  act(() => result.current.history.goTo(0));
  expect(result.current.fit.items).toEqual([]);
  expect(result.current.history).toMatchObject({ length: 3, position: 0 });
});

test("violations and bays", () => {
  const fit = withDamageControl();
  fit.setCharacter({ skills: {} });
  const { result } = render(() => ({ violations: useViolations(), cargo: useBayUsage("cargo") }), { fit });

  expect(result.current.violations).toContainEqual(
    expect.objectContaining({ rule: expect.objectContaining({ type: "skill" }) }),
  );
  expect(result.current.cargo).toEqual({ used: 0, total: 140 });
});

test("bay contents are one entry per type, by name", () => {
  const byName = (name: string) => engine.sde.typeByName(name)!.id;
  const fit = engine.createFit({
    ship: { type_id: byName("Tristan") },
    items: [
      { type_id: byName("Nanite Repair Paste"), slot: { type: "cargo" }, quantity: 30, state: "offline" },
      { type_id: byName("Warrior II"), slot: { type: "drone_bay" }, quantity: 2, state: "active" },
      { type_id: byName("EMP S"), slot: { type: "cargo" }, quantity: 100, state: "offline" },
      { type_id: byName("Warrior II"), slot: { type: "drone_bay" }, quantity: 3, state: "offline" },
    ],
  });
  const { result } = render(() => ({ cargo: useBayContents("cargo"), drones: useBayContents("droneBay") }), { fit });

  expect(result.current.cargo.map(({ type, quantity, refs }) => [type.name, quantity, refs])).toEqual([
    ["EMP S", 100, [2]],
    ["Nanite Repair Paste", 30, [0]],
  ]);
  expect(result.current.drones.map(({ type, quantity, active, refs }) => [type.name, quantity, active, refs])).toEqual([
    ["Warrior II", 5, 2, [1, 3]],
  ]);
});

test("bay contents list mutated drones apart from plain ones", () => {
  const byName = (name: string) => engine.sde.typeByName(name)!;
  const hobgoblin = byName("Hobgoblin II").id;
  const plasmid = byName("Exigent Light Drone Firepower Mutaplasmid").id;
  const roll = (kind: "best" | "worst") => rollMutation(engine.sde, hobgoblin, plasmid, kind);
  const fit = engine.createFit({
    ship: { type_id: byName("Vexor").id },
    items: [{ type_id: hobgoblin, slot: { type: "drone_bay" }, quantity: 2, state: "active" }],
  });
  fit.setDronesMutation([0], roll("best"));
  fit.fit(hobgoblin);
  fit.setMutatedDrones(hobgoblin, [roll("best"), roll("worst")]);

  const { result } = render(() => useBayContents("droneBay"), { fit });

  expect(
    result.current.map(({ type, mutatedFrom, quantity }) => [type.id === hobgoblin, mutatedFrom?.name, quantity]),
  ).toEqual([
    [true, undefined, 1],
    [false, "Hobgoblin II", 2],
  ]);
});

test("bay contents list each mutated item in the cargo on its own", () => {
  const byName = (name: string) => engine.sde.typeByName(name)!;
  const damageControl = byName("Damage Control II").id;
  const plasmid = mutaplasmidsOf(engine.sde, damageControl)[0]!.id;
  const fit = engine.createFit({ ship: { type_id: byName("Rifter").id }, items: [] });
  fit.fitMutated(rollMutation(engine.sde, damageControl, plasmid, "best"));
  fit.fitMutated(rollMutation(engine.sde, damageControl, plasmid, "worst"));
  fit.fit(damageControl);
  fit.moveToBay("cargo", 0, 1, 2);

  const { result } = render(() => useBayContents("cargo"), { fit });

  expect(result.current.map(({ mutatedFrom, quantity, refs }) => [mutatedFrom?.name, quantity, refs])).toEqual([
    [undefined, 1, [0]],
    ["Damage Control II", 1, [1]],
    ["Damage Control II", 1, [2]],
  ]);
});

test("drone room is what the active limit and bandwidth leave, without the preview", () => {
  const byName = (name: string) => engine.sde.typeByName(name)!;
  const fit = engine.createFit({
    ship: { type_id: byName("Tristan").id },
    items: [{ type_id: byName("Hobgoblin II").id, slot: { type: "drone_bay" }, quantity: 3, state: "active" }],
  });
  const { result } = render(
    () => ({
      preview: usePreview(),
      hobgoblin: useDroneRoom(byName("Hobgoblin II")),
      hammerhead: useDroneRoom(byName("Hammerhead II")),
    }),
    { fit },
  );
  expect(result.current).toMatchObject({ hobgoblin: 2, hammerhead: 1 });

  act(() => result.current.preview.show((draft) => void draft.fit(byName("Hobgoblin II").id)));
  expect(result.current).toMatchObject({ hobgoblin: 2, hammerhead: 1 });
});

test("slots list every slot of a rack, empty ones included", () => {
  const { result } = render(
    () => ({ lows: useSlots("low"), usage: useRackUsage("low"), hardpoints: useHardpoints() }),
    {
      fit: withDamageControl(),
    },
  );

  expect(result.current.lows.map((slot) => slot.item?.type_id)).toEqual([
    undefined,
    undefined,
    DAMAGE_CONTROL_II,
    undefined,
  ]);
  expect(result.current.lows[2]).toMatchObject({ index: 2, ref: 0, stats: expect.any(Object) });
  expect(result.current.usage).toEqual({ used: 1, total: 4 });
  expect(result.current.hardpoints).toEqual({ turret: { used: 0, total: 3 }, launcher: { used: 0, total: 2 } });
});

test("slots follow the preview, and tell what only the preview fills", () => {
  const { result } = render(
    () => ({ preview: usePreview(), lows: useSlots("low"), usage: useRackUsage("low"), hardpoints: useHardpoints() }),
    { fit: withDamageControl() },
  );

  act(() => result.current.preview.show((draft) => void draft.fit(DAMAGE_CONTROL_II)));
  expect(result.current.lows.map((slot) => slot.item?.type_id)).toEqual([
    DAMAGE_CONTROL_II,
    undefined,
    DAMAGE_CONTROL_II,
    undefined,
  ]);
  expect(result.current.lows[0]).toMatchObject({ ref: undefined, preview: true });
  expect(result.current.lows[2]).toMatchObject({ ref: 0, preview: false });
  expect(result.current.usage).toEqual({ used: 2, total: 4 });

  act(() => result.current.preview.show((draft) => void draft.fit(engine.sde.typeByName("200mm AutoCannon II")!.id)));
  expect(result.current.hardpoints.turret).toEqual({ used: 1, total: 3 });

  act(() => result.current.preview.clear());
  expect(result.current.lows.map((slot) => slot.preview)).toEqual([false, false, false, false]);
  expect(result.current.usage).toEqual({ used: 1, total: 4 });
});

test("slots the ship does not have come after the real ones", () => {
  const fit = engine.createFit({
    ship: { type_id: RIFTER },
    items: [{ type_id: DAMAGE_CONTROL_II, slot: { type: "low", index: 5 }, state: "active" }],
  });
  const { result } = render(() => useSlots("low"), { fit });

  expect(result.current).toHaveLength(6);
  expect(result.current[5]?.item?.type_id).toBe(DAMAGE_CONTROL_II);
});

test("fighter tubes follow the preview, and the fighter bay lists what is not launched", () => {
  const byName = (name: string) => engine.sde.typeByName(name)!.id;
  const fit = engine.createFit({
    ship: { type_id: byName("Thanatos") },
    items: [
      { type_id: byName("Templar II"), slot: { type: "fighter_tube", index: 1 }, quantity: 6, state: "active" },
      { type_id: byName("Templar II"), slot: { type: "fighter_bay" }, quantity: 3, state: "offline" },
    ],
  });
  const { result } = render(
    () => ({
      preview: usePreview(),
      tubes: useFighterTubes(),
      usage: useFighterTubeUsage(),
      bay: useBayContents("fighterBay"),
    }),
    { fit },
  );

  expect(result.current.tubes.map((tube) => tube.ref)).toEqual([undefined, 0, undefined, undefined]);
  expect(result.current.bay.map(({ type, quantity, refs }) => [type.name, quantity, refs])).toEqual([
    ["Templar II", 3, [1]],
  ]);

  act(() => result.current.preview.show((draft) => void draft.fit(byName("Dromi II"))));
  expect(result.current.tubes[0]).toMatchObject({ ref: undefined, preview: true, item: { quantity: 3 } });
  expect(result.current.usage).toMatchObject({ all: { used: 2, total: 4 }, support: { used: 1, total: 2 } });
});

test("a damage profile changes the ehp until it is removed", () => {
  const damageProfiles = memory.damageProfiles();
  const { result } = render(() => ({ profiles: useDamageProfiles(), ehp: useAttribute("ehp") }), { damageProfiles });
  const uniform = result.current.ehp.value!;
  expect(result.current.profiles.current).toBeUndefined();

  act(() =>
    result.current.profiles.save({ name: "Thermal", profile: { em: 0, thermal: 1, kinetic: 0, explosive: 0 } }),
  );
  act(() => result.current.profiles.select("Thermal"));
  expect(result.current.ehp.value).toBeLessThan(uniform);
  expect(result.current.profiles.profile).toEqual({ em: 0, thermal: 1, kinetic: 0, explosive: 0 });

  act(() =>
    result.current.profiles.save({ name: "Hot", profile: { em: 0, thermal: 1, kinetic: 0, explosive: 0 } }, "Thermal"),
  );
  expect(result.current.profiles.current).toBe("Hot");

  act(() => damageProfiles.remove("Hot"));
  expect(result.current.profiles.current).toBeUndefined();
  expect(result.current.ehp.value).toBe(uniform);

  act(() => result.current.profiles.save({ name: "Hot", profile: { em: 0, thermal: 1, kinetic: 0, explosive: 0 } }));
  act(() => result.current.profiles.select("Hot"));
  act(() => result.current.profiles.remove("Hot"));
  expect(result.current.profiles.current).toBeUndefined();
  expect(result.current.ehp.value).toBe(uniform);
});

test("a character without skills flies the fit worse", () => {
  const { result } = render(() => ({ characters: useCharacters(), cpu: useAttribute("cpuOutput") }));
  expect(result.current.characters.characters.map((character) => character.name)).toEqual(["All L5", "All L0"]);
  const withSkills = result.current.cpu.value!;

  act(() => result.current.characters.select("no-skills"));
  expect(result.current.characters.current).toBe("no-skills");
  expect(result.current.cpu.value).toBeLessThan(withSkills);
});

test("an imported character flies the fit, until it is removed", () => {
  const importedCharacters = new ImportedCharacters({ storage: memory.keyValueStorage() });
  const { result } = render(() => ({ characters: useCharacters(), missingSkills: useMissingSkills() }), {
    importedCharacters,
  });
  const frigate = engine.sde.typeByName("Minmatar Frigate")!.id;

  act(() => result.current.characters.add!({ name: "Friend", skills: { [frigate]: 1 }, updated: 0 }));
  const friend = result.current.characters.characters.find((character) => character.name === "Friend")!;
  expect(friend.imported).toMatchObject({ skills: { [frigate]: 1 } });
  expect(result.current.characters.characters.map((character) => character.name)).toEqual([
    "Friend",
    "All L5",
    "All L0",
  ]);
  expect(result.current.characters.current).toBe(friend.id);
  expect(result.current.missingSkills([RIFTER])).not.toContainEqual(expect.objectContaining({ type_id: frigate }));
  expect(result.current.missingSkills([RIFTER])).toContainEqual(
    expect.objectContaining({ type_id: engine.sde.typeByName("Spaceship Command")!.id }),
  );

  act(() => result.current.characters.remove(friend.id));
  expect(result.current.characters.current).toBe("all-skills-v");
  expect(importedCharacters.list()).toEqual([]);
});

test("without imported characters, none can be added", () => {
  const { result } = render(() => useCharacters());
  expect(result.current.add).toBeUndefined();
});

test("missing skills follow the character", () => {
  const { result, rerender } = render(() => ({ characters: useCharacters(), missingSkills: useMissingSkills() }));
  expect(result.current.missingSkills([RIFTER])).toEqual([]);
  const stable = result.current.missingSkills;
  rerender();
  expect(result.current.missingSkills).toBe(stable);

  act(() => result.current.characters.select("no-skills"));
  expect(result.current.missingSkills([RIFTER])).toContainEqual(
    expect.objectContaining({ type_id: engine.sde.typeByName("Minmatar Frigate")!.id, required: 1, level: 0 }),
  );

  const fitted = withDamageControl().getSnapshot().fit;
  expect(result.current.missingSkills(fitted).length).toBeGreaterThan(result.current.missingSkills([RIFTER]).length);
});

test("a logged-in character flies the fit with its own skills, and has its fittings", async () => {
  const gunnery = engine.sde.typeByName("Gunnery")!.id;
  const localFits = memory.localFits();
  const characters = new EsiCharacters({
    esi: {
      characterSkills: async () => ({
        skills: [{ skill_id: gunnery, active_skill_level: 2, trained_skill_level: 2, skillpoints_in_skill: 0 }],
        total_sp: 0,
      }),
      characterSkillQueue: async () => [],
      characterFittings: async () => [
        { fitting_id: 1, name: "Fleet Rifter", description: "", ship_type_id: RIFTER, items: [] },
      ],
    } as unknown as Esi,
    sso: {
      authorize: async () => ({ url: "https://login.eveonline.com/", state: "state", verifier: "verifier" }),
      login: async () => ({
        characterId: 90000001,
        name: "Pilot",
        scopes: ["esi-fittings.read_fittings.v1"],
        accessToken: "access",
        refreshToken: "refresh",
      }),
      revoke: async () => {},
    } as unknown as Sso,
    engine: Promise.resolve(engine),
    localFits,
    storage: memory.keyValueStorage(),
    session: memory.keyValueStorage(),
    secrets: memory.secretStorage(),
  });
  await characters.login();
  const id = String(await characters.finishLogin("code", "state"));
  await waitFor(() => expect(characters.list()[0]!.status).toBe("ready"));

  const { result } = render(
    () => ({ characters: useCharacters(), store: useFitStore(), personal: usePersonalFits() }),
    { characters, character: id, localFits },
  );

  expect(result.current.characters.characters.map((character) => character.name)).toEqual([
    "Pilot",
    "All L5",
    "All L0",
  ]);
  expect(result.current.store.character.skills).toEqual({ [gunnery]: 2 });
  await waitFor(() => expect(result.current.personal.fits.map(({ fit }) => fit.name)).toEqual(["Fleet Rifter"]));

  act(() => result.current.characters.remove(id));
  expect(result.current.characters.current).toBe("all-skills-v");
  expect(result.current.store.character).toBe(engine.defaultCharacter);
  expect(result.current.personal.fits).toEqual([]);
});

const pilot = (id: number, name: string, scopes: string[]) => ({
  characterId: id,
  name,
  scopes,
  accessToken: "access",
  refreshToken: "refresh",
});

test("personal fits are those of every logged-in character, each fit once", async () => {
  const write = ["esi-fittings.read_fittings.v1", "esi-fittings.write_fittings.v1"];
  const fitting = (fitting_id: number, name: string) => ({
    fitting_id,
    name,
    description: "",
    ship_type_id: RIFTER,
    items: [],
  });
  const fittings: Record<number, ReturnType<typeof fitting>[]> = {
    1: [fitting(11, "Kiter"), fitting(12, "Brawler")],
    2: [fitting(21, "Kiter"), fitting(22, "Tackle")],
  };
  const login = (id: number) => ({
    characterId: id,
    name: id === 1 ? "Ana" : "Bo",
    scopes: write,
    accessToken: "access",
    refreshToken: `refresh-${id}`,
  });
  const logins = [login(1), login(2)];
  const deleted: [number, number][] = [];
  const localFits = memory.localFits();
  const characters = new EsiCharacters({
    esi: {
      characterSkills: async () => ({ skills: [], total_sp: 0 }),
      characterSkillQueue: async () => [],
      characterFittings: async (id: number) => fittings[id]!,
      deleteCharacterFitting: async (id: number, fittingId: number) => void deleted.push([id, fittingId]),
    } as unknown as Esi,
    sso: {
      authorize: async () => ({ url: "https://login.eveonline.com/", state: "state", verifier: "verifier" }),
      login: async () => logins.shift()!,
      refresh: async (token: string) => login(Number(token.slice("refresh-".length))),
    } as unknown as Sso,
    engine: Promise.resolve(engine),
    localFits,
    storage: memory.keyValueStorage(),
    session: memory.keyValueStorage(),
    secrets: memory.secretStorage(),
  });
  for (let count = 0; count < 2; count++) {
    await characters.login();
    await characters.finishLogin("code", "state");
  }
  await waitFor(() => expect(characters.list().map(({ status }) => status)).toEqual(["ready", "ready"]));

  const { result } = render(() => usePersonalFits(), { characters, localFits });
  const listed = () =>
    result.current.fits
      .map(({ fit, owners }) => `${fit.name}: ${owners.map(({ name }) => name).join(", ")}`)
      .toSorted();

  await waitFor(() => expect(listed()).toEqual(["Brawler: Ana", "Kiter: Ana, Bo", "Tackle: Bo"]));
  expect(result.current.characters.map(({ name }) => name)).toEqual(["Ana", "Bo"]);

  const kiter = result.current.fits.find(({ fit }) => fit.name === "Kiter")!;
  await act(() => result.current.remove(kiter.fit, kiter.owners[1]!));
  expect(deleted).toEqual([[2, 21]]);
  await waitFor(() => expect(listed()).toEqual(["Brawler: Ana", "Kiter: Ana", "Tackle: Bo"]));
});

test("saves follow who flies the fit, until a pick", async () => {
  const write = ["esi-fittings.write_fittings.v1"];
  const logins = [pilot(1, "Ana", write), pilot(2, "Bo", write), pilot(3, "Cy", [])];
  const added: [number, string][] = [];
  const localFits = memory.localFits();
  const characters = new EsiCharacters({
    esi: {
      characterSkills: async () => ({ skills: [], total_sp: 0 }),
      characterSkillQueue: async () => [],
      addCharacterFitting: async (id: number, fitting: { name: string }) => {
        added.push([id, fitting.name]);
        return 1;
      },
    } as unknown as Esi,
    sso: {
      authorize: async () => ({ url: "https://login.eveonline.com/", state: "state", verifier: "verifier" }),
      login: async () => logins.shift()!,
      refresh: async () => pilot(1, "Ana", write),
    } as unknown as Sso,
    engine: Promise.resolve(engine),
    localFits,
    storage: memory.keyValueStorage(),
    session: memory.keyValueStorage(),
    secrets: memory.secretStorage(),
  });
  for (let count = 0; count < 3; count++) {
    await characters.login();
    await characters.finishLogin("code", "state");
  }

  const { result } = render(() => ({ characters: useCharacters(), saving: useFitSaving() }), {
    characters,
    character: "1",
    localFits,
  });
  const target = () => result.current.saving.target?.name;

  expect(target()).toBe("Ana");
  act(() => result.current.characters.select("2"));
  expect(target()).toBe("Bo");
  act(() => result.current.characters.select("3"));
  expect(target()).toBeUndefined();
  act(() => result.current.characters.select("all-skills-v"));
  expect(target()).toBeUndefined();

  act(() => result.current.characters.select("2"));
  act(() => result.current.saving.pick(1));
  act(() => result.current.characters.select("3"));
  expect(target()).toBe("Ana");

  await act(() => result.current.saving.save({ name: "Brawler", ship: { type_id: RIFTER }, items: [] }));
  expect(added).toEqual([[1, "Brawler"]]);

  act(() => result.current.saving.pick(3));
  act(() => result.current.characters.select("2"));
  expect(target()).toBeUndefined();

  act(() => result.current.saving.pick("local"));
  expect(target()).toBeUndefined();
});

test("drag and drop", () => {
  const { result } = render(() => useDrag());

  act(() => result.current.start({ type: "type", typeId: DAMAGE_CONTROL_II }));
  expect(result.current.dragging).toEqual({ type: "type", typeId: DAMAGE_CONTROL_II });

  act(() => result.current.end());
  expect(result.current.dragging).toBeUndefined();
});

test("browse", () => {
  const { result } = render(() => useBrowse());
  expect(result.current.request).toBeUndefined();

  act(() => result.current.browse("high"));
  const first = result.current.request;
  expect(first).toEqual({ target: "high" });

  act(() => result.current.browse("high"));
  expect(result.current.request).toEqual({ target: "high" });
  expect(result.current.request).not.toBe(first);

  act(() => result.current.browse({ type: "implant", index: 3 }));
  expect(result.current.request).toEqual({ target: { type: "implant", index: 3 } });
});

test("refusal", () => {
  const { result } = render(() => useRefusal());
  expect(result.current.refusal).toBeUndefined();

  act(() => result.current.refuse(2048));
  const first = result.current.refusal;
  expect(first).toEqual({ typeId: 2048, held: false });

  act(() => result.current.refuse(2048));
  expect(result.current.refusal).toEqual({ typeId: 2048, held: false });
  expect(result.current.refusal).not.toBe(first);

  act(() => result.current.release());
  expect(result.current.refusal).toEqual({ typeId: 2048, held: false });

  act(() => result.current.hold(2048));
  const held = result.current.refusal;
  expect(held).toEqual({ typeId: 2048, held: true });
  act(() => result.current.refuse(2048));
  expect(result.current.refusal).toBe(held);

  act(() => result.current.release());
  expect(result.current.refusal).toBeUndefined();
});

test("show info", () => {
  const { result } = render(() => useShowInfo());
  expect(result.current.shown).toBeUndefined();

  act(() => result.current.show({ typeId: DAMAGE_CONTROL_II, ref: 0 }));
  expect(result.current.shown).toEqual({ target: { typeId: DAMAGE_CONTROL_II, ref: 0 }, anchor: undefined });

  act(() => result.current.close());
  expect(result.current.shown).toBeUndefined();
});

test("info of a fitted module is on the fit", () => {
  const extender = engine.sde.typeByName("Medium Shield Extender II")!.id;
  const fit = engine.createFit({
    ship: { type_id: RIFTER },
    items: [{ type_id: extender, slot: { type: "medium", index: 1 }, state: "active" }],
  });
  const { result } = render(() => useInfo({ typeId: extender, ref: 0 }), { fit });

  expect(result.current.type?.id).toBe(extender);
  expect(result.current.fitted).toEqual({ slot: { type: "medium", index: 1 }, charge: false });
  const power = engine.sde.attributeId("power");
  expect(result.current.attributes).toContainEqual({
    id: power,
    name: "Powergrid Usage",
    text: "22.5 MW",
    change: "better",
  });
  expect(result.current.attributes).toContainEqual({
    id: engine.sde.attributeId("techLevel"),
    name: "Tech Level",
    text: "Level 2",
    change: undefined,
  });
});

test("info of a mutated module lists what it was mutated from, with the rolled values", () => {
  const extender = engine.sde.typeByName("Medium Shield Extender II")!.id;
  const fit = engine.createFit({
    ship: { type_id: RIFTER },
    items: [{ type_id: extender, slot: { type: "medium", index: 1 }, state: "active" }],
  });
  const gravid = engine.sde.typeByName("Gravid Medium Shield Extender Mutaplasmid")!.id;
  const power = engine.sde.attributeId("power")!;
  fit.setMutation(0, { base: extender, mutaplasmid: gravid, attributes: { [power]: 32 } });
  const abyssal = fit.getSnapshot().fit.items[0]!.type_id;
  const { result } = render(() => useInfo({ typeId: abyssal, ref: 0 }), { fit });

  expect(result.current.mutatedFrom?.id).toBe(extender);
  expect(result.current.attributes).toContainEqual({
    id: power,
    name: "Powergrid Usage",
    text: "24 MW",
    change: "better",
  });
});

test("info of a module not fitted is as the SDE has it", () => {
  const extender = engine.sde.typeByName("Medium Shield Extender II")!.id;
  const { result } = render(() => useInfo({ typeId: extender }));

  expect(result.current.fitted).toBeUndefined();
  expect(result.current.attributes).toContainEqual({
    id: engine.sde.attributeId("power"),
    name: "Powergrid Usage",
    text: "30 MW",
    change: undefined,
  });
  expect(result.current.variations).toEqual(engine.sde.variations(extender));
});

test("info of a loaded charge", () => {
  const emp = engine.sde.typeByName("EMP S")!.id;
  const fit = engine.createFit({
    ship: { type_id: RIFTER },
    items: [
      {
        type_id: engine.sde.typeByName("200mm AutoCannon II")!.id,
        slot: { type: "high", index: 0 },
        state: "active",
        charge: { type_id: emp },
      },
    ],
  });
  const { result } = render(() => useInfo({ typeId: emp, ref: 0 }), { fit });

  expect(result.current.fitted).toEqual({ slot: { type: "high", index: 0 }, charge: true });
});

test("info of the ship is on the fit", () => {
  const { result } = render(() => useInfo({ typeId: RIFTER, ref: "ship" }), { fit: withDamageControl() });

  expect(result.current.ship).toBe(true);
  expect(result.current.fitted).toBeUndefined();
  expect(result.current.attributes.some((attribute) => attribute.change === "better")).toBe(true);
});

test("info of another hull than the ship is as the SDE has it", () => {
  const slasher = engine.sde.typeByName("Slasher")!.id;
  const { result } = render(() => useInfo({ typeId: slasher, ref: "ship" }), { fit: withDamageControl() });

  expect(result.current.ship).toBe(false);
  expect(result.current.attributes.every((attribute) => attribute.change === undefined)).toBe(true);
});

test("info of a ref that no longer holds the type is as the SDE has it", () => {
  const { result } = render(() => useInfo({ typeId: RIFTER, ref: 0 }), { fit: withDamageControl() });

  expect(result.current.fitted).toBeUndefined();
  expect(result.current.attributes.every((attribute) => attribute.change === undefined)).toBe(true);
});

test("saved fits", () => {
  const { result } = render(() => ({ localFits: useLocalFits(), fit: useFit() }), {
    localFits: memory.localFits(),
  });

  act(() => result.current.localFits.save(result.current.fit));
  expect(result.current.localFits.fits).toEqual([result.current.fit]);

  act(() => result.current.localFits.remove(result.current.fit));
  expect(result.current.localFits.fits).toEqual([]);
});

test("images need no engine, only their own provider", () => {
  const images = {} as Images;
  const { result } = renderHook(() => useImages(), {
    wrapper: ({ children }: { children: ReactNode }) => <ImagesProvider images={images}>{children}</ImagesProvider>,
  });
  expect(result.current).toBe(images);

  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(() => useImages())).toThrow("This hook needs to be inside <ImagesProvider>");
});

test("the hologram is optional", () => {
  const hologram = {} as Hologram;
  const { result } = renderHook(() => useHologram(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <HologramProvider hologram={hologram}>{children}</HologramProvider>
    ),
  });
  expect(result.current).toBe(hologram);

  expect(render(() => useHologram()).result.current).toBeUndefined();
});

test("attribute tooltips need both the engine and their own provider", async () => {
  const texts = await testTexts();
  const { result } = renderHook(
    () => ({ sensor: useAttributeTooltip("scanLadarStrength"), none: useAttributeTooltip("armorEmDamageResonance") }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <EveShipFitProvider engine={engine}>
          <TextsProvider texts={texts}>{children}</TextsProvider>
        </EveShipFitProvider>
      ),
    },
  );
  expect(result.current.sensor?.title).toBe("Ladar Sensor Strength");
  expect(result.current.none).toBeUndefined();

  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(() => useAttributeTooltip("scanLadarStrength"))).toThrow(
    "This hook needs to be inside <TextsProvider>",
  );
});

test("the bonuses of a ship", async () => {
  const texts = await testTexts();
  const { result } = renderHook(() => ({ rifter: useTypeBonuses(RIFTER), none: useTypeBonuses(undefined) }), {
    wrapper: ({ children }: { children: ReactNode }) => <TextsProvider texts={texts}>{children}</TextsProvider>,
  });
  expect(result.current.rifter?.skills).toHaveLength(1);
  expect(result.current.none).toBeUndefined();
});

test("types", () => {
  const { result } = render(() => ({ rifter: useType(RIFTER), none: useType(undefined) }));
  expect(result.current.rifter?.name).toBe("Rifter");
  expect(result.current.none).toBeUndefined();
});

test("the charges a module can load", () => {
  const autocannon = engine.sde.typeByName("200mm AutoCannon II")!.id;
  const { result, rerender } = render(() => ({
    autocannon: useCharges(autocannon),
    damageControl: useCharges(DAMAGE_CONTROL_II),
    none: useCharges(undefined),
  }));
  const first = result.current.autocannon;

  expect(first.map((type) => type.name)).toContain("EMP S");
  expect(first.map((type) => type.name)).not.toContain("EMP M");
  expect(result.current.damageControl).toEqual([]);
  expect(result.current.none).toEqual([]);

  rerender();
  expect(result.current.autocannon).toBe(first);
});

const onlyDamageControl = (type: SdeType) => type.id === DAMAGE_CONTROL_II;
const onlyRifter = (type: SdeType) => type.id === RIFTER;

test("the market keeps only the groups leading to what the filter keeps", () => {
  const { result } = render(() => useMarketTree(onlyDamageControl));
  const groups = allGroups(result.current);

  expect(groups.flatMap((node) => node.types.map((type) => type.id))).toEqual([DAMAGE_CONTROL_II]);
  expect(groups.filter((node) => node.types.length === 0 && node.children.length === 0)).toEqual([]);
});

function allGroups(nodes: readonly MarketGroupNode[]): MarketGroupNode[] {
  return nodes.flatMap((node) => [node, ...allGroups(node.children)]);
}

test("the hulls keep only the groups and races of what the filter keeps", () => {
  const { result } = render(() => useHullTree(onlyRifter));

  expect(result.current).toHaveLength(1);
  expect(result.current[0]?.group.name).toBe("Frigate");
  expect(result.current[0]?.races).toEqual([{ race: "minmatar", factionId: 500002, ships: [engine.sde.type(RIFTER)] }]);
});

const onlyRepublicFleet = (type: SdeType) => type.name.startsWith("Republic Fleet Large Shield Extender");

test("the implant slots are numbered 1 to 10 and follow the preview", () => {
  const byName = (name: string) => engine.sde.typeByName(name)!.id;
  const fit = engine.createFit({
    ship: { type_id: RIFTER },
    items: [{ type_id: byName("High-grade Snake Alpha"), slot: { type: "implant", index: 1 }, state: "active" }],
  });
  const { result } = render(() => ({ preview: usePreview(), implants: useImplants() }), { fit });

  expect(result.current.implants.map((slot) => slot.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(result.current.implants[0]).toMatchObject({ ref: 0, preview: false });

  act(() => result.current.preview.show((draft) => void draft.fit(byName("High-grade Snake Beta"))));
  expect(result.current.implants[1]).toMatchObject({ ref: undefined, preview: true });
});

test("the boosters are listed by slot number", () => {
  const byName = (name: string) => engine.sde.typeByName(name)!.id;
  const fit = engine.createFit({
    ship: { type_id: RIFTER },
    items: [
      { type_id: byName("Synth Exile Booster"), slot: { type: "booster", index: 3 }, state: "active" },
      { type_id: byName("Standard Blue Pill Booster"), slot: { type: "booster", index: 1 }, state: "active" },
    ],
  });
  const { result } = render(() => ({ preview: usePreview(), boosters: useBoosters() }), { fit });

  expect(result.current.boosters.map((slot) => [slot.index, slot.ref])).toEqual([
    [1, 1],
    [3, 0],
  ]);

  act(() => result.current.preview.show((draft) => void draft.fit(byName("Synth Drop Booster"))));
  expect(result.current.boosters.map((slot) => [slot.index, slot.preview])).toEqual([
    [1, false],
    [2, true],
    [3, false],
  ]);
});

test("the implants keep only the groups of what the filter keeps", () => {
  const { result } = render(() => useImplantTree(onlyBluePill));

  expect(result.current.map((node) => node.group.name)).toEqual(["Booster"]);
  expect(allMarketTypes(result.current).map((type) => type.name)).toEqual(["Standard Blue Pill Booster"]);
});

test("the implant search keeps only the roots of what the filter keeps", () => {
  const { result } = render(() => useImplantSearch(onlyBluePill));

  expect(result.current.map((node) => node.group.name)).toEqual(["Implants & Boosters"]);
  expect(result.current[0]?.types.map((type) => type.name)).toEqual(["Standard Blue Pill Booster"]);
});

const onlyBluePill = (type: SdeType) => type.name === "Standard Blue Pill Booster";

test("the modules keep only the groups and folders of what the filter keeps", () => {
  const { result } = render(() => useModuleTree(onlyRepublicFleet));
  const groups = allModuleGroups(result.current);

  expect(groups.flatMap((node) => node.types)).toEqual([]);
  expect(groups.flatMap((node) => node.folders.map((folder) => folder.folder))).toEqual(["faction"]);
  expect(groups.filter((node) => node.children.length === 0 && node.folders.length === 0)).toEqual([]);
});

test("the search keeps only the roots and folders of what the filter keeps", () => {
  const { result } = render(() => ({
    modules: useModuleSearch(onlyRepublicFleet),
    charges: useChargeSearch((type) => type.name === "Republic Fleet EMP S"),
  }));

  expect(result.current.modules.map((node) => node.group.name)).toEqual(["Ship Equipment"]);
  expect(result.current.modules[0]?.types).toEqual([]);
  expect(result.current.modules[0]?.folders.map((folder) => folder.folder)).toEqual(["faction"]);
  expect(result.current.charges.map((node) => node.group.name)).toEqual(["Ammunition & Charges"]);
});

function allModuleGroups(nodes: readonly ModuleGroupNode[]): ModuleGroupNode[] {
  return nodes.flatMap((node) => [node, ...allModuleGroups(node.children)]);
}

const byName = (name: string) => engine.sde.typeByName(name)!;

test("where a type goes, and whether it may go on the fit's ship", () => {
  const { result } = render(() => ({ placement: usePlacement(), canFit: useCanFit() }));

  expect(result.current.placement(byName("Damage Control II"))).toEqual({ type: "low" });
  expect(result.current.canFit(byName("Damage Control II"))).toBe(true);
  expect(result.current.canFit(byName("Medium Projectile Burst Aerator I"))).toBe(false);
  expect(result.current.canFit(byName("Loki Core - Augmented Nuclear Reactor"))).toBe(false);
  expect(result.current.canFit(byName("Warrior II"))).toBe(false);
  expect(result.current.canFit(byName("Templar II"))).toBe(false);
  expect(result.current.canFit(byName("EMP S"))).toBe(true);
});

test("the hull refuses a type it cannot fit, but not one without a place", () => {
  const { result } = render(() => useHullRefuses());
  expect(result.current(byName("Medium Projectile Burst Aerator I"))).toBe(true);
  expect(result.current(byName("Damage Control II"))).toBe(false);
  expect(result.current(byName("Rifter"))).toBe(false);
});

test("the fit has room for a module while its rack has a free slot, and for a charge a module loads", () => {
  const { result } = render(() => ({ store: useFitStore(), hasRoom: useHasRoom() }));
  expect(result.current.hasRoom(byName("Damage Control II"))).toBe(true);
  expect(result.current.hasRoom(byName("Hobgoblin II"))).toBe(true);

  act(() => void result.current.store.fit(byName("200mm AutoCannon II").id, { type: "cargo" }));
  expect(result.current.hasRoom(byName("EMP S"))).toBe(false);

  act(() => {
    for (let index = 0; index < 4; index++) result.current.store.fit(byName("Damage Control II").id);
    result.current.store.fit(byName("200mm AutoCannon II").id);
  });
  expect(result.current.hasRoom(byName("Gyrostabilizer II"))).toBe(false);
  expect(result.current.hasRoom(byName("EMP S"))).toBe(true);
});

test("fitting fails when the hull refuses a type or the fit has no room for it", () => {
  const { result } = render(() => ({ store: useFitStore(), fails: useFitRefuses() }));
  expect(result.current.fails(byName("Damage Control II"))).toBe(false);
  expect(result.current.fails(byName("Hobgoblin II"))).toBe(true);
  expect(result.current.fails(byName("EMP S"))).toBe(true);

  act(() => {
    for (let index = 0; index < 4; index++) result.current.store.fit(byName("Damage Control II").id);
  });
  expect(result.current.fails(byName("Damage Control II"))).toBe(true);
});

test("a carrier takes fighters of the kinds it has tubes for", () => {
  const { result } = render(() => useCanFit(), {
    fit: engine.createFit({ ship: { type_id: byName("Archon").id }, items: [] }),
  });
  expect(result.current(byName("Templar II"))).toBe(true);
  expect(result.current(byName("Cyclops II"))).toBe(false);
});

test("a tech III cruiser takes its own subsystems", () => {
  const { result } = render(() => useCanFit(), {
    fit: engine.createFit({ ship: { type_id: byName("Loki").id }, items: [] }),
  });
  expect(result.current(byName("Loki Core - Augmented Nuclear Reactor"))).toBe(true);
  expect(result.current(byName("Tengu Core - Augmented Graviton Reactor"))).toBe(false);
});

test("the modes of the fit's ship", () => {
  const { result } = render(() => ({ store: useFitStore(), modes: useModes() }));
  expect(result.current.modes).toEqual([]);

  act(() => result.current.store.replace({ ship: { type_id: byName("Jackdaw").id }, items: [] }));
  expect(result.current.modes.map((mode) => mode.name)).toEqual([
    "Jackdaw Defense Mode",
    "Jackdaw Sharpshooter Mode",
    "Jackdaw Propulsion Mode",
  ]);
});

test("the fit check stays the same while the fit changes in ways it does not read", () => {
  const { result } = render(() => ({ canFit: useCanFit(), store: useFitStore() }));
  const first = result.current.canFit;
  act(() => void result.current.store.fit(DAMAGE_CONTROL_II));
  expect(result.current.canFit).toBe(first);
});

test("a structure lists its modules and rigs", () => {
  const { result } = render(() => ({ canFit: useCanFit(), tree: useModuleTree() }), {
    fit: engine.createFit({ ship: { type_id: byName("Astrahus").id }, items: [] }),
  });
  const types = allModuleGroups(result.current.tree).flatMap((node) => node.types);
  const fits = (name: string) => types.some((type) => type.name === name && result.current.canFit(type));

  expect(fits("Standup Ballistic Control System I")).toBe(true);
  expect(fits("Standup M-Set Equipment Manufacturing Time Efficiency I")).toBe(true);
});

test("a ship with a drone bay takes drones", () => {
  const { result } = render(() => useCanFit(), {
    fit: engine.createFit({ ship: { type_id: engine.sde.typeByName("Tristan")!.id }, items: [] }),
  });
  expect(result.current(engine.sde.typeByName("Warrior II")!)).toBe(true);
});

test("the charges keep only the groups of what the filter keeps", () => {
  const { result } = render(() => useChargeTree(onlyEmpS));

  expect(result.current.map((node) => node.group.name)).toEqual(["Projectile Ammo"]);
  expect(allMarketTypes(result.current).map((type) => type.name)).toEqual(["EMP S"]);
});

const onlyEmpS = (type: SdeType) => type.name === "EMP S";

function allMarketTypes(nodes: readonly MarketGroupNode[]): SdeType[] {
  return nodes.flatMap((node) => [...allMarketTypes(node.children), ...node.types]);
}

test("the fitted modules that load charges, each once, in slot order", () => {
  const { result } = render(() => useChargedModules(), {
    fit: engine.createFit({
      ship: { type_id: RIFTER },
      items: [
        { type_id: byName("Light Missile Launcher II").id, slot: { type: "high", index: 2 }, state: "active" },
        { type_id: byName("200mm AutoCannon II").id, slot: { type: "high", index: 1 }, state: "active" },
        { type_id: byName("200mm AutoCannon II").id, slot: { type: "high", index: 0 }, state: "active" },
        { type_id: byName("Medium Capacitor Booster II").id, slot: { type: "medium", index: 0 }, state: "active" },
        { type_id: DAMAGE_CONTROL_II, slot: { type: "low", index: 0 }, state: "active" },
        { type_id: byName("EMP S").id, slot: { type: "cargo" }, quantity: 100, state: "offline" },
      ],
    }),
  });

  expect(result.current.map((type) => type.name)).toEqual([
    "200mm AutoCannon II",
    "Light Missile Launcher II",
    "Medium Capacitor Booster II",
  ]);
});

test("the fit price is the shown fit's, at the engine's ESI prices", async () => {
  const esi = new Esi({ userAgent: "test" });
  vi.spyOn(esi, "marketPrices").mockResolvedValue(
    new Map([
      [RIFTER, { type_id: RIFTER, average_price: 300_000 }],
      [DAMAGE_CONTROL_II, { type_id: DAMAGE_CONTROL_II, average_price: 500_000 }],
    ]),
  );
  const priced = new Engine(engine.sde, engine.backend, { esi });
  const { result } = renderHook(() => ({ price: useFitPrice(), preview: usePreview() }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={priced}>{children}</EveShipFitProvider>
    ),
  });

  expect(result.current.price).toEqual({ value: undefined, change: undefined, items: undefined });
  await waitFor(() =>
    expect(result.current.price).toEqual({
      value: 300_000,
      change: undefined,
      items: [{ typeId: RIFTER, quantity: 1, price: 300_000 }],
    }),
  );

  act(() => result.current.preview.show((draft) => void draft.fit(DAMAGE_CONTROL_II)));
  expect(result.current.price).toEqual({
    value: 800_000,
    change: "worse",
    items: [
      { typeId: DAMAGE_CONTROL_II, quantity: 1, price: 500_000 },
      { typeId: RIFTER, quantity: 1, price: 300_000 },
    ],
  });
});

test("the fit price is gone with the engine's ESI", async () => {
  const esi = new Esi({ userAgent: "test" });
  vi.spyOn(esi, "marketPrices").mockResolvedValue(new Map([[RIFTER, { type_id: RIFTER, average_price: 300_000 }]]));
  let current = new Engine(engine.sde, engine.backend, { esi });
  const { result, rerender } = renderHook(() => useFitPrice(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={current}>{children}</EveShipFitProvider>
    ),
  });
  await waitFor(() => expect(result.current.value).toBe(300_000));

  current = new Engine(engine.sde, engine.backend);
  rerender();
  expect(result.current.value).toBeUndefined();
});

test("the fit price falls back to ESI's adjusted price, then zKillboard's", async () => {
  const esi = new Esi({ userAgent: "test" });
  vi.spyOn(esi, "marketPrices").mockResolvedValue(
    new Map([
      [RIFTER, { type_id: RIFTER, adjusted_price: 300_000 }],
      [DAMAGE_CONTROL_II, { type_id: DAMAGE_CONTROL_II, adjusted_price: 0 }],
    ]),
  );
  const zkillboard = zKillboardPrices();
  const zkillboardPrice = vi.spyOn(zkillboard, "price").mockResolvedValue(500_000);
  const pricer = new Pricer([esiPrices(esi), zkillboard]);
  const { result } = renderHook(() => useFitPrice(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={engine} fit={withDamageControl()} pricer={pricer}>
        {children}
      </EveShipFitProvider>
    ),
  });

  await waitFor(() => expect(result.current.value).toBe(800_000));
  expect(zkillboardPrice.mock.calls).toEqual([[DAMAGE_CONTROL_II]]);
});

function renderPriced(zkillboard: ZKillboardPriceSource, esiPricesList: [number, number][], fit?: FitStore) {
  const esi = new Esi({ userAgent: "test" });
  vi.spyOn(esi, "marketPrices").mockResolvedValue(
    new Map(esiPricesList.map(([type_id, average_price]) => [type_id, { type_id, average_price }])),
  );
  const pricer = new Pricer([esiPrices(esi), zkillboard]);
  return renderHook(() => ({ price: useFitPrice(), preview: usePreview() }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={engine} fit={fit} pricer={pricer}>
        {children}
      </EveShipFitProvider>
    ),
  });
}

test("a zKillboard failure is asked once, and prices as nothing", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const zkillboard = zKillboardPrices();
  const zkillboardPrice = vi.spyOn(zkillboard, "price").mockRejectedValue(new Error("down"));
  const { result } = renderPriced(zkillboard, [[RIFTER, 300_000]], withDamageControl());

  await waitFor(() => expect(result.current.price.value).toBe(300_000));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(zkillboardPrice).toHaveBeenCalledTimes(1);
});

test("a zKillboard failure is asked again when the fit changes", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const zkillboard = zKillboardPrices();
  const zkillboardPrice = vi.spyOn(zkillboard, "price").mockRejectedValue(new Error("down"));
  const fit = withDamageControl();
  const { result } = renderPriced(zkillboard, [[RIFTER, 300_000]], fit);
  await waitFor(() => expect(result.current.price.value).toBe(300_000));

  const autocannon = engine.sde.typeByName("200mm AutoCannon II")!.id;
  act(() => void fit.fit(autocannon));

  await waitFor(() => expect(zkillboardPrice).toHaveBeenCalledTimes(3));
  expect(zkillboardPrice.mock.calls).toEqual([[DAMAGE_CONTROL_II], [DAMAGE_CONTROL_II], [autocannon]]);
});

test("a preview asks zKillboard, and is neither better nor worse until it answers", async () => {
  const zkillboard = zKillboardPrices();
  const zkillboardPrice = vi.spyOn(zkillboard, "price").mockResolvedValue(600_000);
  const { result } = renderPriced(
    zkillboard,
    [
      [RIFTER, 300_000],
      [DAMAGE_CONTROL_II, 500_000],
    ],
    withDamageControl(),
  );
  await waitFor(() => expect(result.current.price.value).toBe(800_000));
  const damageControlI = byName("Damage Control I").id;

  act(() =>
    result.current.preview.show((draft) => {
      draft.remove(0);
      draft.fit(damageControlI);
    }),
  );
  expect(result.current.price).toMatchObject({ value: 300_000, change: undefined });

  await waitFor(() => expect(result.current.price).toMatchObject({ value: 900_000, change: "worse" }));
  expect(zkillboardPrice.mock.calls).toEqual([[damageControlI]]);
});

test("without ESI or a pricer, the fit has no price", () => {
  const { result } = render(() => useFitPrice());

  expect(result.current.value).toBeUndefined();
});

test("a type's price is ESI's average, else its adjusted price, else zKillboard's", async () => {
  const esi = new Esi({ userAgent: "test" });
  vi.spyOn(esi, "marketPrices").mockResolvedValue(
    new Map([
      [RIFTER, { type_id: RIFTER, average_price: 300_000, adjusted_price: 200_000 }],
      [DAMAGE_CONTROL_II, { type_id: DAMAGE_CONTROL_II, adjusted_price: 500_000 }],
    ]),
  );
  const zkillboard = zKillboardPrices();
  const zkillboardPrice = vi.spyOn(zkillboard, "price").mockResolvedValue(700_000);
  const pricer = new Pricer([esiPrices(esi), zkillboard]);
  const { result, rerender } = renderHook(({ typeId }) => useTypePrice(typeId), {
    initialProps: { typeId: RIFTER },
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={engine} pricer={pricer}>
        {children}
      </EveShipFitProvider>
    ),
  });

  expect(result.current).toBeUndefined();
  await waitFor(() => expect(result.current).toBe(300_000));
  rerender({ typeId: DAMAGE_CONTROL_II });
  expect(result.current).toBe(500_000);
  expect(zkillboardPrice).not.toHaveBeenCalled();

  rerender({ typeId: 1 });
  expect(result.current).toBeUndefined();
  await waitFor(() => expect(result.current).toBe(700_000));
  expect(zkillboardPrice.mock.calls).toEqual([[1]]);
});

test("without ESI or a pricer, a type has no price", () => {
  const { result } = render(() => useTypePrice(RIFTER));

  expect(result.current).toBeUndefined();
});
