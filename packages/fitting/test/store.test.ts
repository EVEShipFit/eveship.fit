import { beforeAll, describe, expect, test, vi } from "vitest";

import { mutaplasmidsOf, rollMutation, type Engine, type FitStore, type MutationRoll } from "../src/index.js";
import { testEngine, typeIdOf } from "./engine.js";

let engine: Engine;
let id: (name: string) => number;
beforeAll(async () => {
  engine = await testEngine();
  id = (name) => typeIdOf(engine, name);
});

function rifter(): FitStore {
  return engine.createFit({ ship: id("Rifter") });
}

function stacks(fit: FitStore) {
  return fit.getSnapshot().fit.items.map(({ quantity, state }) => [quantity, state]);
}

function cargoOf(fit: FitStore) {
  return fit
    .getSnapshot()
    .fit.items.flatMap((item) => (item.slot.type === "cargo" ? [[item.type_id, item.quantity]] : []));
}

function rolls(base: string): MutationRoll[] {
  const plasmid = mutaplasmidsOf(engine.sde, id(base))[0]!.id;
  return [rollMutation(engine.sde, id(base), plasmid, "best"), rollMutation(engine.sde, id(base), plasmid, "worst")];
}

function items(fit: FitStore) {
  return fit.getSnapshot().fit.items;
}

describe("fit", () => {
  test("modules go in the first free slot of their rack", () => {
    const fit = rifter();
    fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("Damage Control II"));
    fit.fit(id("200mm AutoCannon II"));

    expect(fit.getSnapshot().fit.items.map((item) => item.slot)).toEqual([
      { type: "high", index: 0 },
      { type: "low", index: 0 },
      { type: "high", index: 1 },
    ]);
  });

  test("a full rack takes nothing more", () => {
    const fit = rifter();
    for (let i = 0; i < 3; i++) expect(fit.fit(id("200mm AutoCannon II"))).toBe(i);

    const before = fit.getSnapshot();
    expect(fit.fit(id("200mm AutoCannon II"))).toBeUndefined();
    expect(fit.getSnapshot()).toBe(before);
  });

  test("the same type in the same slot changes nothing", () => {
    const fit = rifter();
    const implant = fit.fit(id("Ocular Filter - Basic"));
    const module = fit.fit(id("200mm AutoCannon II"))!;
    fit.setState(module, "offline");
    fit.setCharge(module, id("EMP S"));

    const before = fit.getSnapshot();
    expect(fit.fit(id("Ocular Filter - Basic"))).toBe(implant);
    expect(fit.fit(id("200mm AutoCannon II"), { type: "high", index: 0 })).toBe(module);
    expect(fit.getSnapshot()).toBe(before);
    expect(fit.historyLength).toBe(5);
  });

  test("the same type in the same slot of an imported fit changes nothing", () => {
    const fit = rifter();
    fit.replace({
      ship: { type_id: id("Rifter") },
      items: [{ type_id: id("200mm AutoCannon II"), slot: { type: "high", index: 0 }, quantity: 1, state: "active" }],
    });

    const before = fit.getSnapshot();
    expect(fit.fit(id("200mm AutoCannon II"), { type: "high", index: 0 })).toBe(0);
    expect(fit.getSnapshot()).toBe(before);
  });

  test("into a given slot, replacing what is there", () => {
    const fit = rifter();
    fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("Rocket Launcher II"), { type: "high", index: 0 });
    expect(fit.getSnapshot().fit.items).toMatchObject([{ type_id: id("Rocket Launcher II") }]);

    expect(fit.fit(id("Rocket Launcher II"), { type: "low", index: 0 })).toBeUndefined();
  });

  test("a charge loads into every module that takes it", () => {
    const fit = rifter();
    fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("Rocket Launcher II"));
    fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("EMP S"));

    expect(fit.getSnapshot().fit.items.map((item) => item.charge?.type_id)).toEqual([
      id("EMP S"),
      undefined,
      id("EMP S"),
    ]);
  });

  test("a charge skips modules in the cargo", () => {
    const fit = rifter();
    fit.fit(id("200mm AutoCannon II"), { type: "cargo" });
    fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("EMP S"));

    expect(fit.getSnapshot().fit.items.map((item) => [item.slot.type, item.charge?.type_id])).toEqual([
      ["cargo", undefined],
      ["high", id("EMP S")],
    ]);
  });

  test("only the cargo takes a charge nothing else takes, or a type that goes nowhere else", () => {
    const fit = rifter();
    expect(fit.fit(id("EMP S"))).toBeUndefined();
    expect(fit.fit(id("Mobile Tractor Unit"))).toBeUndefined();
    expect(fit.getSnapshot().fit.items).toEqual([]);

    fit.fit(id("EMP S"), { type: "cargo" });
    fit.fit(id("EMP S"), { type: "cargo" });
    fit.fit(id("Mobile Tractor Unit"), { type: "cargo" });
    expect(fit.getSnapshot().fit.items).toEqual([
      { type_id: id("EMP S"), slot: { type: "cargo" }, quantity: 2, state: "offline" },
      { type_id: id("Mobile Tractor Unit"), slot: { type: "cargo" }, quantity: 1, state: "offline" },
    ]);
  });

  test("the cargo takes modules and drones too", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"), { type: "cargo" });
    fit.fit(id("Warrior II"), { type: "cargo" });
    expect(fit.getSnapshot().fit.items.map(({ type_id, slot }) => [type_id, slot.type])).toEqual([
      [id("Damage Control II"), "cargo"],
      [id("Warrior II"), "cargo"],
    ]);
    expect(fit.fit(id("Rifter"), { type: "cargo" })).toBeUndefined();
  });

  test("drones stack in the drone bay", () => {
    const fit = engine.createFit({ ship: id("Tristan") });
    fit.fit(id("Warrior II"));
    fit.fit(id("Warrior II"));
    expect(fit.getSnapshot().fit.items).toEqual([
      { type_id: id("Warrior II"), slot: { type: "drone_bay" }, quantity: 2, state: "active" },
    ]);
  });

  test("drones go in active until the active limit or the bandwidth is reached", () => {
    const hobgoblins = engine.createFit({ ship: id("Tristan") });
    for (let i = 0; i < 6; i++) hobgoblins.fit(id("Hobgoblin II"));
    expect(stacks(hobgoblins)).toEqual([
      [5, "active"],
      [1, "offline"],
    ]);

    const hammerheads = engine.createFit({ ship: id("Tristan") });
    for (let i = 0; i < 3; i++) hammerheads.fit(id("Hammerhead II"));
    expect(stacks(hammerheads)).toEqual([
      [2, "active"],
      [1, "offline"],
    ]);
  });

  test("a full squadron of fighters goes in the first free tube of its kind, then in the bay", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    fit.fit(id("Dromi II"));
    fit.fit(id("Dromi II"));
    fit.fit(id("Dromi II"));
    fit.fit(id("Templar II"));

    expect(fit.getSnapshot().fit.items).toEqual([
      { type_id: id("Dromi II"), slot: { type: "fighter_tube", index: 0 }, quantity: 3, state: "active" },
      { type_id: id("Dromi II"), slot: { type: "fighter_tube", index: 1 }, quantity: 3, state: "active" },
      { type_id: id("Dromi II"), slot: { type: "fighter_bay" }, quantity: 3, state: "offline" },
      { type_id: id("Templar II"), slot: { type: "fighter_tube", index: 2 }, quantity: 6, state: "active" },
    ]);
    fit.fit(id("Dromi II"));
    expect(fit.getSnapshot().fit.items[2]).toMatchObject({ slot: { type: "fighter_bay" }, quantity: 6 });
  });

  test("a given fighter tube takes a squadron of a kind it has room for", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    fit.fit(id("Dromi II"));
    fit.fit(id("Dromi II"));

    expect(fit.fit(id("Dromi II"), { type: "fighter_tube", index: 3 })).toBeUndefined();
    expect(fit.fit(id("Templar II"), { type: "fighter_tube", index: 4 })).toBeUndefined();
    expect(fit.fit(id("Siren II"), { type: "fighter_tube", index: 1 })).toBe(1);
    expect(fit.fit(id("Templar II"), { type: "fighter_tube", index: 0 })).toBe(0);
    expect(fit.fit(id("Templar II"), { type: "fighter_bay" })).toBe(2);
    expect(fit.getSnapshot().fit.items.map((item) => [item.type_id, item.slot])).toEqual([
      [id("Templar II"), { type: "fighter_tube", index: 0 }],
      [id("Siren II"), { type: "fighter_tube", index: 1 }],
      [id("Templar II"), { type: "fighter_bay" }],
    ]);
  });

  test("a carrier does not launch standup fighters, nor a structure those of a carrier", () => {
    const carrier = engine.createFit({ ship: id("Thanatos") });
    carrier.fit(id("Standup Templar I"));
    expect(carrier.getSnapshot().fit.items.map((item) => item.slot)).toEqual([{ type: "fighter_bay" }]);

    const structure = engine.createFit({ ship: id("Astrahus") });
    expect(structure.fit(id("Templar II"), { type: "fighter_tube", index: 0 })).toBeUndefined();
  });

  test("a structure launches standup fighters from its tubes", () => {
    const fit = engine.createFit({ ship: id("Astrahus") });
    fit.fit(id("Standup Dromi I"));
    fit.fit(id("Standup Dromi I"));

    expect(fit.getSnapshot().fit.items.map((item) => item.slot)).toEqual([
      { type: "fighter_tube", index: 0 },
      { type: "fighter_bay" },
    ]);
  });

  test("a given slot that does not take the type takes nothing", () => {
    const fit = rifter();
    const gun = fit.fit(id("200mm AutoCannon II"))!;
    const before = fit.getSnapshot();

    expect(fit.fit(id("Nova Rocket"), { type: "high", index: gun })).toBeUndefined();
    expect(fit.fit(id("Damage Control II"), { type: "drone_bay" })).toBeUndefined();
    expect(fit.fit(id("Loki Core - Augmented Nuclear Reactor"), { type: "subsystem", index: 1 })).toBeUndefined();
    expect(fit.getSnapshot()).toBe(before);
  });

  test("a ship is not an item", () => {
    const fit = rifter();
    expect(fit.fit(id("Rifter"))).toBeUndefined();
  });
});

describe("fit from a bay", () => {
  test("a module leaves one of its stack in the cargo, in one step", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"), { type: "cargo" });
    fit.fit(id("Damage Control II"), { type: "cargo" });
    const steps = fit.historyLength;

    const ref = fit.fitFrom("cargo", id("Damage Control II"))!;
    expect(fit.getSnapshot().fit.items[ref]).toMatchObject({ type_id: id("Damage Control II"), slot: { type: "low" } });
    expect(cargoOf(fit)).toEqual([[id("Damage Control II"), 1]]);
    expect(fit.historyLength).toBe(steps + 1);
  });

  test("the last of a stack leaves the cargo, and the ref follows", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"), { type: "cargo" });
    fit.fit(id("EMP S"), { type: "cargo" });

    const ref = fit.fitFrom("cargo", id("Damage Control II"))!;
    expect(fit.getSnapshot().fit.items[ref]).toMatchObject({ type_id: id("Damage Control II"), slot: { type: "low" } });
    expect(cargoOf(fit)).toEqual([[id("EMP S"), 1]]);
  });

  test("implants, drones and modules for a given slot move too", () => {
    const fit = engine.createFit({ ship: id("Tristan") });
    fit.fit(id("Ocular Filter - Basic"), { type: "cargo" });
    fit.fit(id("Hobgoblin II"), { type: "cargo" });
    fit.fit(id("Damage Control II"), { type: "cargo" });

    fit.fitFrom("cargo", id("Ocular Filter - Basic"));
    fit.fitFrom("cargo", id("Hobgoblin II"));
    fit.fitFrom("cargo", id("Damage Control II"), { type: "low", index: 1 });
    expect(cargoOf(fit)).toEqual([]);
    expect(fit.getSnapshot().fit.items.map(({ slot }) => slot)).toEqual([
      { type: "implant", index: 1 },
      { type: "drone_bay" },
      { type: "low", index: 1 },
    ]);
  });

  test("a charge loads, and stays in the cargo as the reload", () => {
    const fit = rifter();
    fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("EMP S"), { type: "cargo" });

    fit.fitFrom("cargo", id("EMP S"));
    expect(fit.getSnapshot().fit.items[0]!.charge?.type_id).toBe(id("EMP S"));
    expect(cargoOf(fit)).toEqual([[id("EMP S"), 1]]);
  });

  test("what does not fit stays in the cargo", () => {
    const fit = rifter();
    for (let i = 0; i < 3; i++) fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("200mm AutoCannon II"), { type: "cargo" });
    fit.fit(id("EMP S"), { type: "cargo" });
    fit.fit(id("Mobile Tractor Unit"), { type: "cargo" });

    const before = fit.getSnapshot();
    expect(fit.fitFrom("cargo", id("200mm AutoCannon II"))).toBeUndefined();
    expect(fit.fitFrom("cargo", id("Mobile Tractor Unit"))).toBeUndefined();
    expect(fit.fitFrom("cargo", id("EMP S"), { type: "cargo" })).toBeUndefined();
    expect(fit.getSnapshot()).toBe(before);
  });

  test("a squadron of fighters takes as many out of the cargo", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    for (let i = 0; i < 20; i++) fit.fit(id("Templar II"), { type: "cargo" });

    const ref = fit.fitFrom("cargo", id("Templar II"))!;
    const squadron = fit.getSnapshot().fit.items[ref]!.quantity!;
    expect(squadron).toBeGreaterThan(1);
    expect(cargoOf(fit)).toEqual([[id("Templar II"), 20 - squadron]]);
  });

  test("a squadron of fighters is no bigger than what the cargo has", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    for (let i = 0; i < 2; i++) fit.fit(id("Templar II"), { type: "cargo" });

    const ref = fit.fitFrom("cargo", id("Templar II"))!;
    expect(fit.getSnapshot().fit.items[ref]!.quantity).toBe(2);
    expect(cargoOf(fit)).toEqual([]);
  });

  test("what it replaces goes back in the cargo, without its charge", () => {
    const fit = rifter();
    const module = fit.fit(id("200mm AutoCannon II"))!;
    fit.setCharge(module, id("EMP S"));
    fit.fit(id("Rocket Launcher II"), { type: "cargo" });

    expect(fit.fitFrom("cargo", id("Rocket Launcher II"), { type: "high", index: 0 })).toBe(0);
    expect(fit.getSnapshot().fit.items).toEqual([
      { type_id: id("Rocket Launcher II"), slot: { type: "high", index: 0 }, state: "active" },
      { type_id: id("200mm AutoCannon II"), slot: { type: "cargo" }, quantity: 1, state: "offline" },
    ]);
  });

  test("nothing changes for the same type in the same slot", () => {
    const fit = rifter();
    fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("200mm AutoCannon II"), { type: "cargo" });

    const before = fit.getSnapshot();
    expect(fit.fitFrom("cargo", id("200mm AutoCannon II"), { type: "high", index: 0 })).toBeUndefined();
    expect(fit.getSnapshot()).toBe(before);
  });

  test("a drone leaves the drone bay for the cargo, offline ones first", () => {
    const fit = engine.createFit({ ship: id("Tristan") });
    for (let i = 0; i < 6; i++) fit.fit(id("Hobgoblin II"));
    expect(stacks(fit)).toEqual([
      [5, "active"],
      [1, "offline"],
    ]);

    fit.fitFrom("drone_bay", id("Hobgoblin II"), { type: "cargo" });
    expect(stacks(fit)).toEqual([
      [5, "active"],
      [1, "offline"],
    ]);
    expect(fit.getSnapshot().fit.items.map(({ slot }) => slot.type)).toEqual(["drone_bay", "cargo"]);
  });

  test("nothing goes back into the bay it came from", () => {
    const fit = engine.createFit({ ship: id("Tristan") });
    fit.fit(id("Hobgoblin II"));
    const before = fit.getSnapshot();
    expect(fit.fitFrom("drone_bay", id("Hobgoblin II"))).toBeUndefined();
    expect(fit.fitFrom("drone_bay", id("Hobgoblin II"), { type: "drone_bay" })).toBeUndefined();
    expect(fit.getSnapshot()).toBe(before);
  });

  test("a squadron launches out of the fighter bay, while a tube takes it", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    fit.fit(id("Templar II"), { type: "fighter_bay" });
    fit.fit(id("Templar II"), { type: "fighter_bay" });
    const bay = () => fit.getSnapshot().fit.items.filter(({ slot }) => slot.type === "fighter_bay");
    const squadron = bay()[0]!.quantity! / 2;

    const ref = fit.fitFrom("fighter_bay", id("Templar II"))!;
    expect(fit.getSnapshot().fit.items[ref]).toMatchObject({ slot: { type: "fighter_tube" }, quantity: squadron });
    expect(bay()).toMatchObject([{ quantity: squadron }]);

    for (let i = 0; i < 4; i++) fit.fit(id("Templar II"));
    const before = fit.getSnapshot();
    expect(fit.fitFrom("fighter_bay", id("Templar II"))).toBeUndefined();
    expect(fit.getSnapshot()).toBe(before);
  });

  test("a squadron onto a stack in the fighter bay adds only what the cargo has", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    for (let i = 0; i < 5; i++) fit.fit(id("Templar II"));
    fit.fit(id("Templar II"), { type: "fighter_bay" });
    const squadron = fit.getSnapshot().fit.items.at(-1)!.quantity!;
    fit.fit(id("Templar II"), { type: "cargo" });

    const ref = fit.fitFrom("cargo", id("Templar II"))!;
    expect(fit.getSnapshot().fit.items[ref]).toMatchObject({ slot: { type: "fighter_bay" }, quantity: squadron + 1 });
    expect(cargoOf(fit)).toEqual([]);
  });

  test("a replaced squadron of the same type goes back in the cargo, and is not lost", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    const tube = fit.fit(id("Templar II"))!;
    const squadron = fit.getSnapshot().fit.items[tube]!.quantity!;
    fit.setSquadronSize(tube, 1);
    for (let i = 0; i < squadron; i++) fit.fit(id("Templar II"), { type: "cargo" });

    fit.fitFrom("cargo", id("Templar II"), { type: "fighter_tube", index: 0 });
    expect(fit.getSnapshot().fit.items[tube]!.quantity).toBe(squadron);
    expect(cargoOf(fit)).toEqual([[id("Templar II"), 1]]);
  });

  test("a squadron from the fighter bay onto a partial one of its type keeps every fighter", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    const tube = fit.fit(id("Templar II"))!;
    const squadron = fit.getSnapshot().fit.items[tube]!.quantity!;
    fit.setSquadronSize(tube, 1);
    fit.fit(id("Templar II"), { type: "fighter_bay" });

    fit.fitFrom("fighter_bay", id("Templar II"), { type: "fighter_tube", index: 0 });
    expect(fit.getSnapshot().fit.items).toMatchObject([
      { slot: { type: "fighter_tube" }, quantity: squadron },
      { slot: { type: "fighter_bay" }, quantity: 1 },
    ]);
  });

  test("only what is in the cargo", () => {
    const fit = rifter();
    expect(fit.fitFrom("cargo", id("Damage Control II"))).toBeUndefined();
    expect(fit.getSnapshot().fit.items).toEqual([]);
  });

  describe("one item, as it is", () => {
    test("a mutated module keeps its roll; what it replaces goes back in the cargo", () => {
      const fit = rifter();
      for (const roll of rolls("Damage Control II")) fit.fitMutated(roll);
      const [best, worst] = items(fit);
      fit.moveToBay("cargo", 0, 1);
      fit.fit(id("Damage Control II"));
      const inCargo = (mutation: unknown) =>
        items(fit).findIndex((item) => item.slot.type === "cargo" && item.mutation === mutation);
      const steps = fit.historyLength;

      const ref = fit.fitBayItem(inCargo(best!.mutation), { type: "low", index: 0 })!;
      expect(items(fit)[ref]).toEqual({ ...best, slot: { type: "low", index: 0 }, state: "active" });
      expect(fit.historyLength).toBe(steps + 1);
      expect(items(fit).filter(({ slot }) => slot.type === "cargo")).toEqual([
        { ...worst, slot: { type: "cargo" }, quantity: 1, state: "offline" },
        { type_id: id("Damage Control II"), slot: { type: "cargo" }, quantity: 1, state: "offline" },
      ]);
    });

    test("a copy stays in the cargo; the bay itself takes nothing", () => {
      const fit = rifter();
      fit.fitMutated(rolls("Damage Control II")[0]!);
      fit.copyToBay("cargo", 0);
      const mutated = items(fit)[1]!;

      const ref = fit.fitBayItem(1, undefined, true)!;
      expect(items(fit)[ref]).toMatchObject({ slot: { type: "low", index: 1 }, mutation: mutated.mutation });
      expect(items(fit)[1]).toBe(mutated);

      const snapshot = fit.getSnapshot();
      expect(fit.fitBayItem(1, { type: "cargo" })).toBeUndefined();
      expect(fit.fitBayItem(0)).toBeUndefined();
      expect(fit.getSnapshot()).toBe(snapshot);
    });

    test("a mutated drone goes in the drone bay, one at a time", () => {
      const fit = engine.createFit({ ship: id("Vexor") });
      const hobgoblin = id("Hobgoblin II");
      fit.fit(hobgoblin);
      fit.fit(hobgoblin);
      const plasmid = engine.sde.typeByName("Exigent Light Drone Firepower Mutaplasmid")!.id;
      fit.setDronesMutation([0], rollMutation(engine.sde, hobgoblin, plasmid, "best"));
      const { mutation, type_id } = items(fit)[0]!;
      fit.moveToBay("cargo", 0);
      expect(items(fit)).toMatchObject([{ slot: { type: "cargo" }, quantity: 2, mutation }]);

      fit.fitBayItem(0);
      expect(items(fit)).toEqual([
        { type_id, slot: { type: "cargo" }, quantity: 1, state: "offline", mutation },
        { type_id, slot: { type: "drone_bay" }, quantity: 1, state: "active", mutation },
      ]);
    });

    test("an unmutated item is like fitFrom, or fit with keep", () => {
      const fit = rifter();
      fit.fit(id("Damage Control II"), { type: "cargo" });
      fit.fit(id("Damage Control II"), { type: "cargo" });

      fit.fitBayItem(0, undefined, true);
      expect(cargoOf(fit)).toEqual([[id("Damage Control II"), 2]]);
      fit.fitBayItem(0);
      expect(cargoOf(fit)).toEqual([[id("Damage Control II"), 1]]);
      expect(items(fit).filter(({ slot }) => slot.type === "low")).toHaveLength(2);
    });
  });
});

describe("move to a bay", () => {
  test("a module goes in the cargo without its charge, onto the stack of its type", () => {
    const fit = rifter();
    const first = fit.fit(id("200mm AutoCannon II"))!;
    const second = fit.fit(id("200mm AutoCannon II"))!;
    fit.setCharge(first, id("EMP S"));

    fit.moveToBay("cargo", first);
    fit.moveToBay("cargo", second - 1);
    expect(fit.getSnapshot().fit.items).toEqual([
      { type_id: id("200mm AutoCannon II"), slot: { type: "cargo" }, quantity: 2, state: "offline" },
    ]);
  });

  test("several at once, implants too; a copy stays fitted", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"));
    fit.fit(id("Ocular Filter - Basic"));
    fit.copyToBay("cargo", 0);
    expect(fit.getSnapshot().fit.items.map(({ slot }) => slot.type)).toEqual(["low", "implant", "cargo"]);

    fit.moveToBay("cargo", 0, 1);
    expect(cargoOf(fit)).toEqual([
      [id("Damage Control II"), 2],
      [id("Ocular Filter - Basic"), 1],
    ]);
    expect(fit.getSnapshot().fit.items).toHaveLength(2);
  });

  test("drones and squadrons go in the cargo too, as stripping the fitting does", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    fit.fit(id("Templar II"));
    fit.fit(id("Templar II"), { type: "fighter_bay" });
    const squadron = fit.getSnapshot().fit.items[0]!.quantity!;

    fit.moveToBay("cargo", 0, 1);
    expect(cargoOf(fit)).toEqual([[id("Templar II"), squadron * 2]]);
  });

  test("a rig goes in the cargo too; a copy stays fitted", () => {
    const fit = rifter();
    fit.fit(id("Small Projectile Burst Aerator I"));
    fit.copyToBay("cargo", 0);
    expect(fit.getSnapshot().fit.items.map(({ slot }) => slot.type)).toEqual(["rig", "cargo"]);

    fit.moveToBay("cargo", 0);
    expect(cargoOf(fit)).toEqual([[id("Small Projectile Burst Aerator I"), 2]]);
    expect(fit.getSnapshot().fit.items).toHaveLength(1);
  });

  test("a squadron goes back into the fighter bay, and only a squadron", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    const tube = fit.fit(id("Templar II"))!;
    const { quantity } = fit.getSnapshot().fit.items[tube]!;
    fit.fit(id("Damage Control II"));

    fit.moveToBay("fighter_bay", tube, 1);
    expect(fit.getSnapshot().fit.items).toMatchObject([
      { slot: { type: "low" } },
      { type_id: id("Templar II"), slot: { type: "fighter_bay" }, quantity, state: "offline" },
    ]);
  });
});

describe("mutate in the cargo", () => {
  test("mutating takes one off a stack, and turned back it goes onto the stack again", () => {
    const fit = rifter();
    for (let i = 0; i < 3; i++) fit.fit(id("Damage Control II"), { type: "cargo" });
    const [best, worst] = rolls("Damage Control II");

    const ref = fit.setBayItemMutation(0, best)!;
    expect(ref).toBe(1);
    expect(items(fit)).toMatchObject([
      { type_id: id("Damage Control II"), slot: { type: "cargo" }, quantity: 2 },
      { slot: { type: "cargo" }, quantity: 1, state: "offline", mutation: { base: id("Damage Control II") } },
    ]);
    const rolled = items(fit)[ref]!;

    expect(fit.setBayItemMutation(ref, worst)).toBe(ref);
    expect(items(fit)).toHaveLength(2);
    expect(items(fit)[ref]!.mutation).not.toEqual(rolled.mutation);

    expect(fit.setBayItemMutation(ref, undefined)).toBe(0);
    expect(items(fit)).toEqual([
      { type_id: id("Damage Control II"), slot: { type: "cargo" }, quantity: 3, state: "offline" },
    ]);
  });

  test("a single one mutates where it is; only in the cargo, and only what that roll is for", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"), { type: "cargo" });
    const [best] = rolls("Damage Control II");
    expect(fit.setBayItemMutation(0, best)).toBe(0);
    expect(items(fit)).toHaveLength(1);
    expect(items(fit)[0]!.mutation).toBeDefined();

    const module = fit.fit(id("Damage Control II"))!;
    const paste = fit.fit(id("Nanite Repair Paste"), { type: "cargo" })!;
    const before = fit.getSnapshot();
    expect(fit.setBayItemMutation(module, best)).toBeUndefined();
    expect(fit.setBayItemMutation(paste, best)).toBeUndefined();
    expect(fit.setBayItemMutation(paste, undefined)).toBeUndefined();
    expect(fit.getSnapshot().fit).toBe(before.fit);
  });
});

describe("edits", () => {
  test("state, charge, quantity and removal", () => {
    const fit = rifter();
    const gun = fit.fit(id("200mm AutoCannon II"))!;
    const cargo = fit.fit(id("Nanite Repair Paste"), { type: "cargo" })!;

    fit.setState(gun, "offline");
    fit.setCharge(gun, id("EMP S"));
    fit.setQuantity(cargo, 50);
    expect(fit.getSnapshot().fit.items).toMatchObject([
      { state: "offline", charge: { type_id: id("EMP S") } },
      { quantity: 50 },
    ]);

    fit.setCharge(gun, undefined);
    expect(fit.getSnapshot().fit.items[gun]).not.toHaveProperty("charge");

    fit.remove(gun);
    expect(fit.getSnapshot().fit.items).toMatchObject([{ type_id: id("Nanite Repair Paste") }]);
  });

  test("active drones split a type into an active and an offline stack", () => {
    const fit = engine.createFit({ ship: id("Tristan") });
    fit.fit(id("Hobgoblin II"));
    for (let i = 0; i < 3; i++) fit.fit(id("Warrior II"));
    const drones = () => fit.getSnapshot().fit.items.map(({ type_id, quantity, state }) => [type_id, quantity, state]);

    fit.setActiveDrones(id("Warrior II"), 1);
    expect(drones()).toEqual([
      [id("Hobgoblin II"), 1, "active"],
      [id("Warrior II"), 1, "active"],
      [id("Warrior II"), 2, "offline"],
    ]);

    fit.setActiveDrones(id("Warrior II"), 5);
    expect(drones()).toEqual([
      [id("Hobgoblin II"), 1, "active"],
      [id("Warrior II"), 3, "active"],
    ]);

    fit.setActiveDrones(id("Hobgoblin II"), 0);
    expect(drones()[0]).toEqual([id("Hobgoblin II"), 1, "offline"]);

    const before = fit.getSnapshot();
    fit.setActiveDrones(id("Warrior II"), 3);
    fit.setActiveDrones(id("Hammerhead II"), 1);
    expect(fit.getSnapshot()).toBe(before);
  });

  test("active drones merge every stack of the type where the first one was", () => {
    const warrior = { type_id: id("Warrior II"), slot: { type: "drone_bay" } } as const;
    const fit = engine.createFit({
      ship: { type_id: id("Tristan") },
      items: [
        { ...warrior, state: "offline" },
        { type_id: id("Hobgoblin II"), slot: { type: "drone_bay" }, quantity: 1, state: "active" },
        { ...warrior, quantity: 2, state: "active" },
      ],
    });

    fit.setActiveDrones(id("Warrior II"), 1);
    expect(fit.getSnapshot().fit.items.map(({ type_id, quantity, state }) => [type_id, quantity, state])).toEqual([
      [id("Warrior II"), 1, "active"],
      [id("Warrior II"), 2, "offline"],
      [id("Hobgoblin II"), 1, "active"],
    ]);

    fit.setActiveDrones(id("Warrior II"), -1);
    expect(fit.getSnapshot().fit.items[0]).toMatchObject({ quantity: 3, state: "offline" });
  });

  test("more drones are active while there is room; fewer remove the offline ones first", () => {
    const fit = engine.createFit({ ship: id("Tristan") });
    fit.fit(id("Hobgoblin II"));

    fit.setDroneQuantity(id("Hobgoblin II"), 7);
    expect(stacks(fit)).toEqual([
      [5, "active"],
      [2, "offline"],
    ]);

    fit.setDroneQuantity(id("Hobgoblin II"), 4);
    expect(stacks(fit)).toEqual([[4, "active"]]);

    fit.setDroneQuantity(id("Hobgoblin II"), 0);
    expect(stacks(fit)).toEqual([]);
  });

  test("more drones stop at the bandwidth, next to other types", () => {
    const fit = engine.createFit({
      ship: { type_id: id("Tristan") },
      items: [
        { type_id: id("Hammerhead II"), slot: { type: "drone_bay" }, quantity: 2, state: "active" },
        { type_id: id("Hobgoblin II"), slot: { type: "drone_bay" }, quantity: 1, state: "offline" },
      ],
    });
    fit.setDroneQuantity(id("Hobgoblin II"), 4);
    expect(stacks(fit)).toEqual([
      [2, "active"],
      [1, "active"],
      [3, "offline"],
    ]);

    const before = fit.getSnapshot();
    fit.setDroneQuantity(id("Hobgoblin II"), 4);
    fit.setDroneQuantity(id("Hobgoblin II"), 2.5);
    fit.setDroneQuantity(id("Warrior II"), 3);
    expect(fit.getSnapshot()).toBe(before);
  });

  test("without drone skills, new drones go in offline", () => {
    const fit = engine.createFit({ ship: id("Tristan") });
    fit.setCharacter({ skills: {} });
    fit.fit(id("Hobgoblin I"));
    expect(stacks(fit)).toEqual([[1, "offline"]]);
  });

  test("cargo quantity merges every stack of the type into the first one", () => {
    const paste = { type_id: id("Nanite Repair Paste"), slot: { type: "cargo" } } as const;
    const fit = engine.createFit({
      ship: { type_id: id("Rifter") },
      items: [
        { ...paste, quantity: 10, state: "offline" },
        { type_id: id("EMP S"), slot: { type: "cargo" }, quantity: 100, state: "offline" },
        { ...paste, state: "online" },
        { type_id: id("Hobgoblin II"), slot: { type: "drone_bay" }, quantity: 2, state: "active" },
      ],
    });
    const before = fit.getSnapshot();
    fit.setCargoQuantity(id("Hobgoblin II"), 5);
    fit.setCargoQuantity(id("Nanite Repair Paste"), 2.5);
    expect(fit.getSnapshot()).toBe(before);

    fit.setCargoQuantity(id("Nanite Repair Paste"), 50);
    expect(fit.getSnapshot().fit.items.map(({ type_id, quantity }) => [type_id, quantity])).toEqual([
      [id("Nanite Repair Paste"), 50],
      [id("EMP S"), 100],
      [id("Hobgoblin II"), 2],
    ]);

    fit.setCargoQuantity(id("Nanite Repair Paste"), 0);
    expect(fit.getSnapshot().fit.items).toMatchObject([{ type_id: id("EMP S") }, { type_id: id("Hobgoblin II") }]);
  });

  test("fighter bay quantity merges every stack of the type into the first one", () => {
    const fit = engine.createFit({
      ship: { type_id: id("Thanatos") },
      items: [
        { type_id: id("Templar II"), slot: { type: "fighter_bay" }, quantity: 6, state: "offline" },
        { type_id: id("Templar II"), slot: { type: "fighter_tube", index: 0 }, quantity: 6, state: "active" },
        { type_id: id("Templar II"), slot: { type: "fighter_bay" }, quantity: 2, state: "offline" },
      ],
    });
    fit.setFighterBayQuantity(id("Templar II"), 20);
    expect(stacks(fit)).toEqual([
      [20, "offline"],
      [6, "active"],
    ]);
  });

  test("a squadron in a tube has up to a full squadron, and none removes it", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    const squadron = fit.fit(id("Templar II"))!;
    const bay = fit.fit(id("Templar II"), { type: "fighter_bay" })!;
    const before = fit.getSnapshot();
    fit.setSquadronSize(squadron, 9);
    fit.setSquadronSize(bay, 2);
    fit.setSquadronSize(squadron, 2.5);
    expect(fit.getSnapshot()).toBe(before);

    fit.setSquadronSize(squadron, 4);
    expect(stacks(fit)).toEqual([
      [4, "active"],
      [6, "offline"],
    ]);
    fit.setSquadronSize(squadron, 0);
    expect(stacks(fit)).toEqual([[6, "offline"]]);
  });

  test("moving a module swaps it with what is in the other slot", () => {
    const fit = rifter();
    const gun = fit.fit(id("200mm AutoCannon II"))!;
    const launcher = fit.fit(id("Rocket Launcher II"))!;
    fit.setCharge(gun, id("EMP S"));
    fit.setState(gun, "offline");

    fit.move(gun, { type: "high", index: 1 });
    expect(fit.getSnapshot().fit.items).toMatchObject([
      { type_id: id("200mm AutoCannon II"), slot: { type: "high", index: 1 }, state: "offline", charge: {} },
      { type_id: id("Rocket Launcher II"), slot: { type: "high", index: 0 } },
    ]);

    fit.move(launcher, { type: "high", index: 2 });
    expect(fit.getSnapshot().fit.items.map((item) => item.slot)).toEqual([
      { type: "high", index: 1 },
      { type: "high", index: 2 },
    ]);
  });

  test("copying a module replaces what is in the other slot, and leaves the original", () => {
    const fit = rifter();
    const gun = fit.fit(id("200mm AutoCannon II"))!;
    fit.fit(id("Rocket Launcher II"));
    fit.setCharge(gun, id("EMP S"));
    fit.setState(gun, "offline");

    fit.copy(gun, { type: "high", index: 1 });
    fit.copy(gun, { type: "high", index: 2 });
    const copied = { type_id: id("200mm AutoCannon II"), state: "offline", charge: { type_id: id("EMP S") } };
    expect(fit.getSnapshot().fit.items).toMatchObject([
      { ...copied, slot: { type: "high", index: 0 } },
      { ...copied, slot: { type: "high", index: 1 } },
      { ...copied, slot: { type: "high", index: 2 } },
    ]);

    const before = fit.getSnapshot();
    fit.copy(gun, { type: "high", index: 0 });
    fit.copy(gun, { type: "medium", index: 0 });
    expect(fit.getSnapshot()).toBe(before);
  });

  test("setting the type of a module keeps its slot and state, and its charge when it still fits", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"));
    const gun = fit.fit(id("200mm AutoCannon I"))!;
    fit.setCharge(gun, id("EMP S"));
    fit.setState(gun, "offline");

    fit.setType(gun, id("200mm AutoCannon II"));
    expect(fit.getSnapshot().fit.items[gun]).toEqual({
      type_id: id("200mm AutoCannon II"),
      slot: { type: "high", index: 0 },
      state: "offline",
      charge: { type_id: id("EMP S") },
    });

    fit.setType(gun, id("Rocket Launcher II"));
    expect(fit.getSnapshot().fit.items[gun]).toEqual({
      type_id: id("Rocket Launcher II"),
      slot: { type: "high", index: 0 },
      state: "offline",
    });

    const before = fit.getSnapshot();
    fit.setType(gun, id("Damage Control II"));
    fit.setType(gun, id("Rocket Launcher II"));
    expect(fit.getSnapshot()).toBe(before);
  });

  test("setting the type of an implant or booster keeps its slot, when the new one goes there", () => {
    const fit = rifter();
    const implant = fit.fit(id("Ocular Filter - Basic"))!;
    fit.setType(implant, id("Ocular Filter - Improved"));
    expect(fit.getSnapshot().fit.items[implant]).toMatchObject({
      type_id: id("Ocular Filter - Improved"),
      slot: { type: "implant", index: 1 },
    });

    const booster = fit.fit(id("Synth Drop Booster"))!;
    fit.setType(booster, id("Synth Exile Booster"));
    expect(fit.getSnapshot().fit.items[booster]).toMatchObject({ type_id: id("Synth Drop Booster") });

    const before = fit.getSnapshot();
    fit.setType(implant, id("Memory Augmentation - Basic"));
    expect(fit.getSnapshot()).toBe(before);
  });

  test("moving a squadron swaps it with what is in the other tube", () => {
    const fit = engine.createFit({ ship: id("Thanatos") });
    const dromi = fit.fit(id("Dromi II"))!;
    const templar = fit.fit(id("Templar II"))!;

    fit.move(dromi, { type: "fighter_tube", index: 1 });
    expect(fit.getSnapshot().fit.items.map((item) => item.slot)).toEqual([
      { type: "fighter_tube", index: 1 },
      { type: "fighter_tube", index: 0 },
    ]);

    fit.move(templar, { type: "fighter_tube", index: 2 });
    expect(fit.getSnapshot().fit.items.map((item) => item.slot)).toEqual([
      { type: "fighter_tube", index: 1 },
      { type: "fighter_tube", index: 2 },
    ]);
  });

  test("a module moves only within its rack, and a subsystem not at all", () => {
    const fit = rifter();
    const gun = fit.fit(id("200mm AutoCannon II"))!;
    const before = fit.getSnapshot();
    fit.move(gun, { type: "medium", index: 0 });
    fit.move(gun, { type: "high", index: 0 });
    fit.move(99, { type: "high", index: 1 });
    expect(fit.getSnapshot()).toBe(before);

    const loki = engine.createFit({ ship: id("Loki") });
    const core = loki.fit(id("Loki Core - Augmented Nuclear Reactor"))!;
    const snapshot = loki.getSnapshot();
    loki.move(core, { type: "subsystem", index: 1 });
    expect(loki.getSnapshot()).toBe(snapshot);
  });

  test("the snapshot is new after every change, the old one untouched", () => {
    const fit = rifter();
    const before = fit.getSnapshot();
    fit.fit(id("Damage Control II"));

    expect(fit.getSnapshot()).not.toBe(before);
    expect(before.fit.items).toEqual([]);
  });

  test("listeners hear every change until they unsubscribe", () => {
    const fit = rifter();
    const listener = vi.fn<() => void>();
    const unsubscribe = fit.subscribe(listener);

    fit.fit(id("Damage Control II"));
    fit.setName("Brawler");
    unsubscribe();
    fit.setName("Kiter");

    expect(listener).toHaveBeenCalledTimes(2);
  });
});

function mode(fit: FitStore) {
  return fit.getSnapshot().fit.ship.mode;
}

describe("modes", () => {
  test("a ship with modes starts in the first", () => {
    expect(mode(engine.createFit({ ship: id("Confessor") }))).toBe(id("Confessor Defense Mode"));

    const fit = rifter();
    fit.replace({ ship: { type_id: id("Anhinga") }, items: [] });
    expect(mode(fit)).toBe(id("Anhinga Primary Mode"));
  });

  test("keeps the mode a fit is in, unless its ship does not have it", () => {
    const sharpshooter = id("Confessor Sharpshooter Mode");
    expect(mode(engine.createFit({ ship: { type_id: id("Confessor"), mode: sharpshooter }, items: [] }))).toBe(
      sharpshooter,
    );

    const fit = rifter();
    fit.replace({ ship: { type_id: id("Svipul"), mode: sharpshooter }, items: [] });
    expect(mode(fit)).toBe(id("Svipul Defense Mode"));
    fit.replace({ ship: { type_id: id("Rifter"), mode: sharpshooter }, items: [] });
    expect(fit.getSnapshot().fit.ship).toEqual({ type_id: id("Rifter") });
  });

  test("set to another mode of the ship, which the stats follow", () => {
    const fit = engine.createFit({ ship: id("Confessor") });
    const range = () => fit.getSnapshot().stats.ship.get("maxTargetRange")!;
    const defense = range();

    fit.setMode(id("Confessor Sharpshooter Mode"));
    expect(mode(fit)).toBe(id("Confessor Sharpshooter Mode"));
    expect(range()).toBeCloseTo(defense * 2);

    fit.undo();
    expect(mode(fit)).toBe(id("Confessor Defense Mode"));
  });

  test("not to the mode it is in, nor to a mode of another ship", () => {
    const fit = engine.createFit({ ship: id("Confessor") });
    const before = fit.getSnapshot();
    fit.setMode(id("Confessor Defense Mode"));
    fit.setMode(id("Svipul Sharpshooter Mode"));
    expect(fit.getSnapshot()).toBe(before);
    expect(fit.historyLength).toBe(1);

    const ship = rifter();
    ship.setMode(id("Confessor Defense Mode"));
    expect(ship.historyLength).toBe(1);
  });
});

describe("history", () => {
  test("undo and redo", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"));
    fit.fit(id("Gyrostabilizer II"));

    fit.undo();
    expect(fit.getSnapshot().fit.items).toHaveLength(1);
    fit.undo();
    expect(fit.getSnapshot().fit.items).toHaveLength(0);
    expect(fit.canUndo).toBe(false);

    fit.redo();
    expect(fit.getSnapshot().fit.items).toHaveLength(1);
    expect(fit.canRedo).toBe(true);
  });

  test("an edit after going back goes at the end, keeping every fit in between", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"));
    fit.fit(id("Gyrostabilizer II"));
    fit.goTo(1);
    fit.fit(id("200mm AutoCannon II"));

    expect(fit.historyLength).toBe(4);
    expect(fit.historyPosition).toBe(3);
    expect(fit.canRedo).toBe(false);
    const types = () => fit.getSnapshot().fit.items.map((item) => item.type_id);
    expect(types()).toEqual([id("Damage Control II"), id("200mm AutoCannon II")]);

    fit.undo();
    expect(types()).toEqual([id("Damage Control II"), id("Gyrostabilizer II")]);
  });

  test("going to a fit in the history", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"));
    fit.fit(id("Gyrostabilizer II"));
    const listener = vi.fn<() => void>();
    fit.subscribe(listener);

    fit.goTo(0);
    expect(fit.getSnapshot().fit.items).toEqual([]);
    expect(fit.historyPosition).toBe(0);
    expect(fit.canRedo).toBe(true);

    fit.goTo(0);
    fit.goTo(5);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test("clearing it keeps only the current fit", () => {
    const fit = rifter();
    fit.fit(id("Damage Control II"));
    fit.fit(id("Gyrostabilizer II"));
    fit.undo();
    const current = fit.getSnapshot().fit;
    const listener = vi.fn<() => void>();
    fit.subscribe(listener);

    fit.clearHistory();
    expect(fit.getSnapshot().fit).toBe(current);
    expect(fit.historyLength).toBe(1);
    expect(fit.canUndo).toBe(false);
    expect(fit.canRedo).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    fit.clearHistory();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test("an edit after going back in a full history drops the oldest fit", () => {
    const fit = rifter();
    for (let i = 0; i < 30; i++) fit.setName(`Fit ${i}`);
    fit.goTo(3);
    fit.setName("Kiter");

    expect(fit.historyLength).toBe(25);
    expect(fit.historyPosition).toBe(24);
    fit.goTo(0);
    expect(fit.getSnapshot().fit.name).toBe("Fit 6");
  });

  test("a position not in the history goes nowhere", () => {
    const fit = rifter();
    fit.setName("Brawler");
    const before = fit.getSnapshot();

    fit.goTo(-1);
    fit.goTo(0.5);
    fit.goTo(2);
    expect(fit.getSnapshot()).toBe(before);
  });

  test("the oldest fits drop out of a full history", () => {
    const fit = rifter();
    for (let i = 0; i < 30; i++) fit.setName(`Fit ${i}`);

    expect(fit.historyLength).toBe(25);
    fit.goTo(0);
    expect(fit.getSnapshot().fit.name).toBe("Fit 5");
  });

  test("replacing a fit with the same fit is not in the history", () => {
    const fit = rifter();
    const before = fit.getSnapshot();

    fit.replace({ ship: { type_id: id("Rifter") }, items: [] });
    expect(fit.getSnapshot()).toBe(before);
    expect(fit.historyLength).toBe(1);
  });

  test("an edit that changes nothing is not in the history", () => {
    const fit = rifter();
    fit.setName("Brawler");
    const gun = fit.fit(id("200mm AutoCannon II"))!;
    const before = fit.getSnapshot();

    fit.setName("Brawler");
    fit.setState(gun, "active");
    fit.setCharge(gun, undefined);
    fit.setQuantity(gun, 1);
    fit.remove(5);
    expect(fit.getSnapshot()).toBe(before);

    fit.undo();
    expect(fit.getSnapshot().fit.items).toEqual([]);
  });

  test("turning a module off and on again does not grow the history", () => {
    const fit = rifter();
    const gun = fit.fit(id("200mm AutoCannon II"))!;
    const listener = vi.fn<() => void>();
    fit.subscribe(listener);

    for (let i = 0; i < 5; i++) {
      fit.setState(gun, "offline");
      fit.setState(gun, "active");
    }
    expect(fit.historyLength).toBe(3);
    expect(fit.historyPosition).toBe(1);
    expect(fit.getSnapshot().fit.items).toMatchObject([{ state: "active" }]);
    expect(listener).toHaveBeenCalledTimes(10);
  });

  test("an edit back to an older fit goes to it in the history", () => {
    const fit = rifter();
    const gun = fit.fit(id("200mm AutoCannon II"))!;
    fit.fit(id("Damage Control II"));
    fit.setName("Brawler");
    const older = fit.getSnapshot().fit;
    fit.setCharge(gun, id("EMP S"));
    fit.setState(gun, "offline");

    fit.setState(gun, "active");
    fit.setCharge(gun, undefined);
    expect(fit.historyLength).toBe(6);
    expect(fit.historyPosition).toBe(3);
    expect(fit.getSnapshot().fit).toBe(older);
    expect(fit.canRedo).toBe(true);

    fit.setName("Kiter");
    expect(fit.historyLength).toBe(7);
    expect(fit.historyPosition).toBe(6);
  });

  test("removing several items is one step", () => {
    const fit = rifter();
    fit.fit(id("Nanite Repair Paste"), { type: "cargo" });
    fit.fit(id("200mm AutoCannon II"));
    fit.fit(id("Damage Control II"));
    fit.remove(0, 2);
    expect(fit.getSnapshot().fit.items).toMatchObject([{ type_id: id("200mm AutoCannon II") }]);

    fit.undo();
    expect(fit.getSnapshot().fit.items).toHaveLength(3);
  });

  test("changing the character is not an edit", () => {
    const fit = rifter();
    fit.setCharacter({ skills: {} });
    expect(fit.canUndo).toBe(false);
  });

  test("replace can be undone", () => {
    const fit = rifter();
    fit.replace({ ship: { type_id: id("Tristan") }, items: [], character: { skills: {} } });
    expect(fit.getSnapshot().fit).toEqual({ ship: { type_id: id("Tristan") }, items: [] });

    fit.undo();
    expect(fit.getSnapshot().fit.ship.type_id).toBe(id("Rifter"));
  });
});

describe("character", () => {
  test("defaults to every skill at V", () => {
    const fit = rifter();
    const withSkills = fit.getSnapshot().stats.ship.get("maxVelocity")!;

    fit.setCharacter({ skills: {} });
    expect(fit.getSnapshot().stats.ship.get("maxVelocity")).toBeLessThan(withSkills);
  });
});

describe("damage profile", () => {
  const thermal = { em: 0, thermal: 1, kinetic: 0, explosive: 0 };

  test("changes the ehp without being an edit", () => {
    const fit = rifter();
    const uniform = fit.getSnapshot().stats.ship.get("ehp")!;

    fit.setDamageProfile(thermal);
    expect(fit.getSnapshot().stats.ship.get("ehp")).toBeLessThan(uniform);
    expect(fit.getSnapshot().fit.environment).toBeUndefined();
    expect(fit.canUndo).toBe(false);

    fit.setDamageProfile(undefined);
    expect(fit.getSnapshot().stats.ship.get("ehp")).toBe(uniform);
  });

  test("stays when the hull changes", () => {
    const fit = rifter();
    fit.setDamageProfile(thermal);
    fit.replace({ ship: { type_id: id("Tristan") }, items: [] });

    const tristan = engine.createFit({ ship: id("Tristan") });
    tristan.setDamageProfile(thermal);
    expect(fit.getSnapshot().stats.ship.get("ehp")).toBe(tristan.getSnapshot().stats.ship.get("ehp"));
  });

  test("applies to a preview", () => {
    const fit = rifter();
    fit.setDamageProfile(thermal);
    const { before, after } = fit.preview((draft) => draft.setName("Draft"));
    expect(after.stats.ship.get("ehp")).toBe(before.stats.ship.get("ehp"));
  });
});

test("preview shows the change without making it", () => {
  const fit = rifter();
  const listener = vi.fn<() => void>();
  fit.subscribe(listener);

  const { before, after } = fit.preview((draft) => draft.fit(id("Damage Control II")));

  expect(before).toBe(fit.getSnapshot());
  expect(after.fit.items).toHaveLength(1);
  expect(after.stats.ship.get("cpuLoad")).toBeGreaterThan(before.stats.ship.get("cpuLoad")!);
  expect(fit.canUndo).toBe(false);
  expect(listener).not.toHaveBeenCalled();
});

test("preview can go to an entry in the history", () => {
  const fit = rifter();
  fit.fit(id("Damage Control II"));

  const { after } = fit.preview((draft) => draft.goTo(0));

  expect(after.fit.items).toHaveLength(0);
  expect(fit.getSnapshot().fit.items).toHaveLength(1);
  expect(fit.historyPosition).toBe(1);
  expect(fit.historyLength).toBe(2);
});

describe("empty", () => {
  test("has no fit, no history, and takes no edits", () => {
    const fit = engine.createFit();
    const listener = vi.fn<() => void>();
    fit.subscribe(listener);

    expect(fit.hasFit).toBe(false);
    expect(() => fit.getSnapshot()).toThrow("The store has no fit yet");
    expect(fit.fit(id("Damage Control II"))).toBeUndefined();
    expect(fit.fitMutated({ base: id("Damage Control II"), mutaplasmid: 0, attributes: {} })).toBeUndefined();
    expect(() => fit.preview((draft) => draft.setName("Draft"))).toThrow("The store has no fit yet");
    fit.setName("Brawler");
    fit.clearHistory();
    fit.undo();
    fit.redo();
    fit.goTo(0);
    expect(fit.hasFit).toBe(false);
    expect(fit.historyLength).toBe(0);
    expect(fit.historyPosition).toBe(-1);
    expect(fit.canUndo).toBe(false);
    expect(fit.canRedo).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });

  test("tells about a new character", () => {
    const fit = engine.createFit();
    const listener = vi.fn<() => void>();
    fit.subscribe(listener);

    fit.setCharacter({ skills: {} });
    expect(fit.character).toEqual({ skills: {} });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test("replacing it with any fit is the first in the history", () => {
    const thermal = { em: 0, thermal: 1, kinetic: 0, explosive: 0 };
    const fit = engine.createFit();
    fit.setCharacter({ skills: {} });
    fit.setDamageProfile(thermal);
    const listener = vi.fn<() => void>();
    fit.subscribe(listener);

    fit.replace({ ship: { type_id: id("Rifter") }, items: [] });
    expect(fit.hasFit).toBe(true);
    expect(fit.getSnapshot().fit).toEqual({ ship: { type_id: id("Rifter") }, items: [] });
    expect(fit.historyLength).toBe(1);
    expect(fit.canUndo).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    const expected = engine.createFit({ ship: id("Rifter") }, { skills: {} });
    expected.setDamageProfile(thermal);
    expect(fit.getSnapshot().stats.ship.get("maxVelocity")).toBe(expected.getSnapshot().stats.ship.get("maxVelocity"));
    expect(fit.getSnapshot().stats.ship.get("ehp")).toBe(expected.getSnapshot().stats.ship.get("ehp"));
  });
});
