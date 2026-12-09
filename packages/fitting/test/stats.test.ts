import { beforeAll, expect, test } from "vitest";

import type { Engine } from "../src/index.js";
import { testEngine, typeIdOf } from "./engine.js";

let engine: Engine;
let id: (name: string) => number;
beforeAll(async () => {
  engine = await testEngine();
  id = (name) => typeIdOf(engine, name);
});

test("attributes by name, by ID, and before effects", () => {
  const { stats } = engine.createFit({ ship: id("Rifter") }).getSnapshot();
  expect(stats.ship.get("cpuOutput")).toBe(stats.ship.get(48));
  expect(stats.ship.get("cpuOutput")).toBeGreaterThan(stats.ship.base("cpuOutput")!);
  expect(stats.ship.get("noSuchAttribute")).toBeUndefined();
});

test("slots, hardpoints and cargo", () => {
  const fit = engine.createFit({ ship: id("Rifter") });
  fit.fit(id("200mm AutoCannon II"));
  fit.fit(id("Rocket Launcher II"));
  fit.fit(id("Damage Control II"));
  const paste = fit.fit(id("Nanite Repair Paste"), { type: "cargo" })!;
  fit.setQuantity(paste, 10);

  const { stats } = fit.getSnapshot();
  expect(stats.slots.high).toEqual({ used: 2, total: 3 });
  expect(stats.slots.low).toEqual({ used: 1, total: 4 });
  expect(stats.slots.subsystem).toEqual({ used: 0, total: 0 });
  expect(stats.hardpoints).toEqual({ turret: { used: 1, total: 3 }, launcher: { used: 1, total: 2 } });
  expect(stats.cargo.used).toBeCloseTo(0.1);
  expect(stats.cargo.total).toBe(140);
});

test("drone bay", () => {
  const fit = engine.createFit({ ship: id("Tristan") });
  const drones = fit.fit(id("Warrior II"))!;
  fit.setQuantity(drones, 3);

  expect(fit.getSnapshot().stats.droneBay).toEqual({ used: 15, total: 40 });
});

test("a structure has a fighter bay and an ammo hold without a limit", () => {
  const fit = engine.createFit({ ship: id("Keepstar") });
  expect(fit.getSnapshot().stats.structure).toBe(true);
  fit.fit(id("Standup Templar I"), { type: "fighter_bay" });
  fit.fit(id("Standup XL Cruise Missile"), { type: "cargo" });

  const { stats } = fit.getSnapshot();
  expect(stats.fighterBay).toEqual({ used: 18000, total: 400000 });
  expect(stats.cargo).toEqual({ used: 0.5, total: 0 });
  expect(stats.violations).toEqual([]);
  expect(engine.createFit({ ship: id("Rifter") }).getSnapshot().stats.structure).toBe(false);
});

test("fighter tubes, in all and by kind", () => {
  const carrier = engine.createFit({ ship: id("Thanatos") });
  carrier.fit(id("Templar II"));
  carrier.fit(id("Dromi II"));
  carrier.fit(id("Templar II"));
  expect(carrier.getSnapshot().stats.fighterTubes).toEqual({
    all: { used: 3, total: 4 },
    light: { used: 2, total: 3 },
    support: { used: 1, total: 2 },
    heavy: { used: 0, total: 0 },
  });
  expect(carrier.getSnapshot().stats.fighterBay.used).toBe(0);

  const structure = engine.createFit({ ship: id("Fortizar") });
  structure.fit(id("Standup Cyclops I"));
  expect(structure.getSnapshot().stats.fighterTubes).toEqual({
    all: { used: 1, total: 5 },
    light: { used: 0, total: 5 },
    support: { used: 0, total: 2 },
    heavy: { used: 1, total: 2 },
  });
});

test("fuel of the online service modules", () => {
  const fit = engine.createFit({ ship: id("Keepstar") });
  expect(fit.getSnapshot().stats.fuel).toBe(0);
  const market = fit.fit(id("Standup Market Hub I"))!;
  fit.fit(id("Standup Cloning Center I"));
  expect(fit.getSnapshot().stats.fuel).toBe(30 + 7.5);

  fit.setState(market, "offline");
  expect(fit.getSnapshot().stats.fuel).toBe(7.5);
});

test("items are index-parallel to the fit", () => {
  const fit = engine.createFit({ ship: id("Rifter") });
  fit.fit(id("200mm AutoCannon II"));
  fit.fit(id("EMP S"));

  const [gun] = fit.getSnapshot().stats.items;
  expect(gun!.state).toBe("active");
  expect(gun!.maxState).toBe("overload");
  expect(gun!.charge?.get("emDamage")).toBeGreaterThan(0);
});

test("subsystems each go in their own slot", () => {
  const fit = engine.createFit({ ship: id("Loki") });
  for (const subsystem of [
    "Loki Propulsion - Wake Limiter",
    "Loki Core - Augmented Nuclear Reactor",
    "Loki Offensive - Launcher Efficiency Configuration",
    "Loki Defensive - Covert Reconfiguration",
  ]) {
    fit.fit(id(subsystem));
  }

  const { fit: loki, stats } = fit.getSnapshot();
  expect(loki.items.map((item) => item.slot)).toEqual([3, 0, 2, 1].map((index) => ({ type: "subsystem", index })));
  expect(stats.slots.subsystem.used).toBe(4);
});

test("violations are what the engine reports", () => {
  const fit = engine.createFit({ ship: id("Rifter") });
  expect(fit.getSnapshot().stats.violations).toEqual([]);

  for (let i = 0; i < 4; i++) fit.fit(id("Co-Processor II"));
  fit.fit(id("Medium Projectile Burst Aerator I"), { type: "rig", index: 0 });
  fit.setCharacter({ skills: {} });

  const rules = fit.getSnapshot().stats.violations.map((violation) => violation.rule.type);
  expect(rules).toContain("rig_size");
  expect(rules).toContain("skill");
});

test("a deployable is a hull, with only cargo", () => {
  const fit = engine.createFit({ ship: id("Small Mobile Siphon Unit") });
  const ore = fit.fit(id("Hydrocarbons"), { type: "cargo" })!;
  fit.setQuantity(ore, 104);
  expect(fit.getSnapshot().stats.violations).toEqual([]);

  const commodity = engine.createFit({ ship: id("Hydrocarbons") });
  const rules = commodity.getSnapshot().stats.violations.map((violation) => violation.rule.type);
  expect(rules).toEqual(["not_a_hull"]);
});

test("only a ship has a pilot to take implants and boosters", () => {
  const ship = engine.createFit({ ship: id("Rifter") });
  expect(ship.getSnapshot().stats.piloted).toBe(true);
  expect(ship.fit(id("High-grade Snake Alpha"))).toBe(0);

  for (const hull of ["Astrahus", "Giant Secure Container", "Small Mobile Siphon Unit"]) {
    const fit = engine.createFit({ ship: id(hull) });
    expect(fit.getSnapshot().stats.piloted).toBe(false);
    expect(fit.fit(id("High-grade Snake Alpha"))).toBeUndefined();
    expect(fit.fit(id("Standard Blue Pill Booster"))).toBeUndefined();
  }
});

test("an implant or booster without a pilot breaks the fit", () => {
  const fit = engine.createFit({
    ship: { type_id: id("Giant Secure Container") },
    items: [
      { type_id: id("High-grade Snake Alpha"), slot: { type: "implant", index: 1 }, state: "active" },
      { type_id: id("Hydrocarbons"), slot: { type: "cargo" }, quantity: 1, state: "offline" },
      { type_id: id("Standard Blue Pill Booster"), slot: { type: "booster", index: 1 }, state: "active" },
    ],
  });
  expect(fit.getSnapshot().stats.violations).toEqual([
    { target: { type: "item", index: 0 }, rule: { type: "ship_restricted" } },
    { target: { type: "item", index: 2 }, rule: { type: "ship_restricted" } },
  ]);
});

test("an offline rig gives no bonus", () => {
  const fit = engine.createFit({ ship: id("Rifter") });
  const armor = () => fit.getSnapshot().stats.ship.get("armorHP");
  const bare = armor();
  const rig = fit.fit(id("Small Trimark Armor Pump I"))!;
  expect(armor()).toBeGreaterThan(bare!);

  fit.setState(rig, "offline");
  expect(armor()).toBe(bare);
});
