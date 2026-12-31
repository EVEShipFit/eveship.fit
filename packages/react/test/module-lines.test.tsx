// @vitest-environment jsdom
import type { Engine, Fit } from "@eveshipfit/fitting";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, expect, test } from "vitest";

import {
  EveShipFitProvider,
  useDroneLines,
  useFighterLines,
  useFitLink,
  useHasEffect,
  useModuleLines,
} from "../src/index.js";
import { testEngine } from "./files.js";

const types = {
  Rifter: 587,
  Drake: 24698,
  Porpoise: 42244,
  Thanatos: 23911,
  "200mm AutoCannon II": 2889,
  "Hail S": 12608,
  "Damage Control II": 2048,
  "Reactive Armor Hardener": 4403,
  "Multispectrum Shield Hardener II": 2281,
  "Thermal Armor Hardener II": 11648,
  "Medium Asteroid Ore Compressor I": 62622,
  "1MN Afterburner II": 438,
  "Heavy Missile Launcher II": 2410,
  "Scourge Heavy Missile": 209,
  "Gyrostabilizer II": 519,
  "Hobgoblin II": 2456,
  "Mining Drone I": 10246,
  "Templar I": 23055,
};

let engine: Engine;
beforeAll(async () => {
  engine = await testEngine();
});

function render<T>(hook: () => T, fit?: Fit) {
  const store = engine.createFit(fit ?? { ship: { type_id: types.Rifter }, items: [] });
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={engine} fit={store}>
        {children}
      </EveShipFitProvider>
    ),
  });
}

test("useFitLink builds a shareable eveship.fit link for the current fit", async () => {
  const fit: Fit = {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["Damage Control II"], slot: { type: "low", index: 0 }, state: "active" }],
  };
  const { result } = render(() => useFitLink(), fit);
  expect(result.current).toMatch(/^https:\/\/eveship\.fit\/\?fit=/);
  const encoded = new URL(result.current).searchParams.get("fit")!;
  const decoded = await engine.loadLink(encoded);
  expect(decoded.ship.type_id).toBe(types.Rifter);
  expect(decoded.items).toHaveLength(1);
});

test("useHasEffect checks whether a type has a named dogma effect", () => {
  const { result } = render(() => ({
    turret: useHasEffect(types["200mm AutoCannon II"], "turretFitted"),
    launcher: useHasEffect(types["200mm AutoCannon II"], "launcherFitted"),
    missing: useHasEffect(undefined, "turretFitted"),
  }));
  expect(result.current).toEqual({ turret: true, launcher: false, missing: false });
});

test("useModuleLines returns range, DPS, multi-type damage, and tracking for a loaded turret", () => {
  const { result } = render(() => useModuleLines(0, types["200mm AutoCannon II"], "active"), {
    ship: { type_id: types.Rifter },
    items: [
      {
        type_id: types["200mm AutoCannon II"],
        slot: { type: "high", index: 0 },
        state: "active",
        charge: { type_id: types["Hail S"] },
      },
    ],
  });

  expect(result.current).toEqual([
    { kind: "attribute", icon: "maxRange", lines: ["Falloff range within 8,006 m", "Optimal range within 750 m"] },
    { kind: "attribute", icon: "damageMultiplier", lines: ["Damage Per Second 57.5"] },
    {
      kind: "damage",
      label: "Damage caused",
      values: [
        { icon: "kineticDamage", text: "21 HP" },
        { icon: "explosiveDamage", text: "76 HP" },
      ],
    },
    { kind: "attribute", icon: "trackingSpeed", lines: ["Turret Tracking: 295.31"] },
  ]);
});

test("useModuleLines returns resistance layers with icons for Damage Control and without for single-layer hardeners", () => {
  const dc = render(() => useModuleLines(0, types["Damage Control II"], "active"), {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["Damage Control II"], slot: { type: "low", index: 0 }, state: "active" }],
  });
  expect(dc.result.current).toEqual([
    {
      kind: "resistances",
      label: "Shield damage resistance",
      icon: "shieldCapacity",
      values: [
        { icon: "shieldEmDamageResonance", text: "12.5%" },
        { icon: "shieldExplosiveDamageResonance", text: "12.5%" },
        { icon: "shieldKineticDamageResonance", text: "12.5%" },
        { icon: "shieldThermalDamageResonance", text: "12.5%" },
      ],
    },
    {
      kind: "resistances",
      label: "Armor damage resistance",
      icon: "armorHP",
      values: [
        { icon: "armorEmDamageResonance", text: "15.0%" },
        { icon: "armorExplosiveDamageResonance", text: "15.0%" },
        { icon: "armorKineticDamageResonance", text: "15.0%" },
        { icon: "armorThermalDamageResonance", text: "15.0%" },
      ],
    },
    {
      kind: "resistances",
      label: "Hull damage resistance",
      icon: "hp",
      values: [
        { icon: "hullEmDamageResonance", text: "40.0%" },
        { icon: "hullExplosiveDamageResonance", text: "40.0%" },
        { icon: "hullKineticDamageResonance", text: "40.0%" },
        { icon: "hullThermalDamageResonance", text: "40.0%" },
      ],
    },
  ]);

  const rah = render(() => useModuleLines(0, types["Reactive Armor Hardener"], "active"), {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["Reactive Armor Hardener"], slot: { type: "low", index: 0 }, state: "active" }],
  });
  expect(rah.result.current).toHaveLength(1);
  expect(rah.result.current[0]).toMatchObject({
    kind: "resistances",
    label: "Armor damage resistance",
    icon: undefined,
  });
});

test("useModuleLines handles bonuses, info lines, propulsion states, missiles, and passive modules", () => {
  const multi = render(() => useModuleLines(0, types["Multispectrum Shield Hardener II"], "active"), {
    ship: { type_id: types.Rifter },
    items: [
      { type_id: types["Multispectrum Shield Hardener II"], slot: { type: "medium", index: 0 }, state: "active" },
    ],
  });
  expect(multi.result.current).toEqual([
    {
      kind: "bonuses",
      label: "Resistance Bonus:",
      values: [
        { icon: "emDamageResistanceBonus", text: "-32.5%" },
        { icon: "explosiveDamageResistanceBonus", text: "-32.5%" },
        { icon: "kineticDamageResistanceBonus", text: "-32.5%" },
        { icon: "thermalDamageResistanceBonus", text: "-32.5%" },
      ],
    },
  ]);

  const single = render(() => useModuleLines(0, types["Thermal Armor Hardener II"], "active"), {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["Thermal Armor Hardener II"], slot: { type: "low", index: 0 }, state: "active" }],
  });
  expect(single.result.current).toEqual([
    { kind: "attribute", icon: "thermalDamageResistanceBonus", lines: ["-55% Thermal Damage Resistance Bonus"] },
  ]);

  const compressor = render(() => useModuleLines(0, types["Medium Asteroid Ore Compressor I"], "active"), {
    ship: { type_id: types.Porpoise },
    items: [{ type_id: types["Medium Asteroid Ore Compressor I"], slot: { type: "high", index: 0 }, state: "active" }],
  });
  expect(compressor.result.current).toEqual([
    { kind: "info", text: "Ships in your fleet have to be within 66 km to use compression." },
  ]);

  const abActive = render(() => useModuleLines(0, types["1MN Afterburner II"], "active"), {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["1MN Afterburner II"], slot: { type: "medium", index: 0 }, state: "active" }],
  });
  expect(abActive.result.current[0]).toMatchObject({ kind: "attribute", icon: "maxVelocity" });
  expect((abActive.result.current[0] as { lines: readonly string[] }).lines[0]).toMatch(/^Max Velocity with: /);

  const abOnline = render(() => useModuleLines(0, types["1MN Afterburner II"], "online"), {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["1MN Afterburner II"], slot: { type: "medium", index: 0 }, state: "online" }],
  });
  expect((abOnline.result.current[0] as { lines: readonly string[] }).lines[0]).toMatch(/^Max Velocity without: /);

  const missile = render(() => useModuleLines(0, types["Heavy Missile Launcher II"], "active"), {
    ship: { type_id: types.Drake },
    items: [
      {
        type_id: types["Heavy Missile Launcher II"],
        slot: { type: "high", index: 0 },
        state: "active",
        charge: { type_id: types["Scourge Heavy Missile"] },
      },
    ],
  });
  expect(missile.result.current[0]).toEqual({
    kind: "attribute",
    icon: "maxRange",
    lines: ["Max flight range", expect.stringMatching(/km$/)],
  });

  const passive = render(() => useModuleLines(0, types["Gyrostabilizer II"], "online"), {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["Gyrostabilizer II"], slot: { type: "low", index: 0 }, state: "online" }],
  });
  expect(passive.result.current).toEqual([]);
});

test("useDroneLines returns range, DPS, damage, mining amount, tracking, and bandwidth", () => {
  const combat = render(() => useDroneLines(0, types["Hobgoblin II"]), {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["Hobgoblin II"], slot: { type: "drone_bay" }, state: "active", quantity: 1 }],
  });
  const combatTexts = combat.result.current.flatMap((line) => (line.kind === "attribute" ? line.lines : []));
  expect(combatTexts.some((text) => text.startsWith("Damage Per Second "))).toBe(true);
  expect(combatTexts.some((text) => text.startsWith("Turret Tracking: "))).toBe(true);
  expect(combatTexts).toContain("Bandwidth Needed 5 Mbit/sec");

  const mining = render(() => useDroneLines(0, types["Mining Drone I"]), {
    ship: { type_id: types.Rifter },
    items: [{ type_id: types["Mining Drone I"], slot: { type: "drone_bay" }, state: "active", quantity: 1 }],
  });
  const miningTexts = mining.result.current.flatMap((line) => (line.kind === "attribute" ? line.lines : []));
  expect(miningTexts.some((text) => text.includes("m³ per"))).toBe(true);
});

test("useFighterLines scales ability DPS by squadron quantity and includes fighter stats", () => {
  const { result } = render(() => useFighterLines(0, types["Templar I"], 9), {
    ship: { type_id: types.Thanatos },
    items: [{ type_id: types["Templar I"], slot: { type: "fighter_tube", index: 0 }, state: "active", quantity: 9 }],
  });
  const texts = result.current.flatMap((line) => (line.kind === "attribute" ? line.lines : []));
  expect(texts.some((text) => text.includes("Damage Per Second "))).toBe(true);
  expect(texts.some((text) => text.startsWith("Maximum Targeting Range: "))).toBe(true);
  expect(texts.some((text) => text.startsWith("Scan Resolution: "))).toBe(true);
  expect(texts.some((text) => text.startsWith("Signature Radius: "))).toBe(true);
});
