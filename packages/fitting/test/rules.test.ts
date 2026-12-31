import { beforeAll, describe, expect, test } from "vitest";

import {
  canFit,
  chargesFor,
  countViolations,
  droneRoom,
  modesOf,
  movesTo,
  nextState,
  placementOf,
  sensorAttributes,
  slotTakes,
  strongestSensor,
  switchedRacks,
  violationKind,
  type Engine,
  type Fit,
  type Violation,
} from "../src/index.js";
import { testEngine } from "./engine.js";

let engine: Engine;
beforeAll(async () => {
  engine = await testEngine();
});

function type(name: string) {
  return engine.sde.typeByName(name)!;
}

describe("placement", () => {
  test.each([
    ["200mm AutoCannon II", { type: "high" }],
    ["1MN Afterburner II", { type: "medium" }],
    ["Damage Control II", { type: "low" }],
    ["Small Projectile Burst Aerator I", { type: "rig" }],
    ["Loki Core - Augmented Nuclear Reactor", { type: "subsystem", index: 0 }],
    ["Loki Propulsion - Wake Limiter", { type: "subsystem", index: 3 }],
    ["EMP S", { type: "charge" }],
    ["Warrior II", { type: "drone_bay" }],
    ["Templar II", { type: "fighter_bay" }],
    ["Mobile Tractor Unit", { type: "cargo" }],
    ["Rifter", undefined],
    ["Hecate Defense Mode", undefined],
    ["Gunnery", undefined],
    ["Astrahus", undefined],
  ])("%s", (name, placement) => {
    expect(placementOf(engine.sde, type(name))).toEqual(placement);
  });

  test("implants and boosters go in their numbered slot", () => {
    expect(placementOf(engine.sde, type("Genolution Core Augmentation CA-1"))).toEqual({ type: "implant", index: 1 });
    expect(placementOf(engine.sde, type("Standard Blue Pill Booster"))).toMatchObject({ type: "booster" });
  });
});

describe("filters", () => {
  test("charges for a module fit its group and size", () => {
    const charges = chargesFor(engine.sde, type("200mm AutoCannon II")).map((charge) => charge.name);
    expect(charges).toContain("EMP S");
    expect(charges).toContain("Republic Fleet EMP S");
    expect(charges).not.toContain("EMP M");
    expect(charges).not.toContain("Nova Rocket");
  });

  test("a module without charges has none", () => {
    expect(chargesFor(engine.sde, type("Damage Control II"))).toEqual([]);
  });

  test("hull restrictions", () => {
    const rifter = type("Rifter");
    expect(canFit(engine.sde, type("200mm AutoCannon II"), rifter)).toBe(true);
    expect(canFit(engine.sde, type("Small Projectile Burst Aerator I"), rifter)).toBe(true);
    expect(canFit(engine.sde, type("Medium Projectile Burst Aerator I"), rifter)).toBe(false);
    expect(canFit(engine.sde, type("Loki Core - Augmented Nuclear Reactor"), rifter)).toBe(false);
    expect(canFit(engine.sde, type("Loki Core - Augmented Nuclear Reactor"), type("Loki"))).toBe(true);
  });

  test("capital modules go on capital ships only", () => {
    expect(canFit(engine.sde, type("Capital Armor Repairer II"), type("Rifter"))).toBe(false);
    expect(canFit(engine.sde, type("Capital Armor Repairer II"), type("Archon"))).toBe(true);
  });

  test("structure items go on structures, and ship items on ships", () => {
    expect(canFit(engine.sde, type("Damage Control II"), type("Astrahus"))).toBe(false);
    expect(canFit(engine.sde, type("Standup Layered Armor Plating I"), type("Rifter"))).toBe(false);
    expect(canFit(engine.sde, type("Standup Templar II"), type("Archon"))).toBe(false);
    expect(canFit(engine.sde, type("Standup Templar II"), type("Astrahus"))).toBe(true);
    expect(canFit(engine.sde, type("EMP S"), type("Astrahus"))).toBe(true);
  });

  test("implants and boosters need a pilot", () => {
    for (const augmentation of ["High-grade Snake Alpha", "Standard Blue Pill Booster"]) {
      expect(canFit(engine.sde, type(augmentation), type("Rifter"))).toBe(true);
      for (const hull of ["Astrahus", "Giant Secure Container", "Small Mobile Siphon Unit"]) {
        expect(canFit(engine.sde, type(augmentation), type(hull))).toBe(false);
      }
    }
  });

  test("fighters need a tube of their kind", () => {
    expect(canFit(engine.sde, type("Templar II"), type("Archon"))).toBe(true);
    expect(canFit(engine.sde, type("Cyclops II"), type("Archon"))).toBe(false);
    expect(canFit(engine.sde, type("Cyclops II"), type("Nyx"))).toBe(true);
    expect(canFit(engine.sde, type("Standup Cyclops I"), type("Tatara"))).toBe(false);
    expect(canFit(engine.sde, type("Standup Cyclops I"), type("Fortizar"))).toBe(true);
  });
});

describe("drones", () => {
  test("room is what the active limit and the bandwidth leave", () => {
    const fit = engine.createFit({
      ship: { type_id: type("Tristan").id },
      items: [{ type_id: type("Hammerhead II").id, slot: { type: "drone_bay" }, quantity: 2, state: "active" }],
    });
    const { stats } = fit.getSnapshot();
    expect(droneRoom(engine.sde, stats, type("Hobgoblin II"))).toBe(1);
    expect(droneRoom(engine.sde, stats, type("Hammerhead II"))).toBe(0);
    expect(droneRoom(engine.sde, stats, type("Warrior II"))).toBe(1);
  });

  test("no room over the limit, or without a drone bay", () => {
    const over = engine.createFit({
      ship: { type_id: type("Tristan").id },
      items: [{ type_id: type("Hobgoblin II").id, slot: { type: "drone_bay" }, quantity: 7, state: "active" }],
    });
    expect(droneRoom(engine.sde, over.getSnapshot().stats, type("Hobgoblin II"))).toBe(0);

    const rifter = engine.createFit({ ship: { type_id: type("Rifter").id }, items: [] });
    expect(droneRoom(engine.sde, rifter.getSnapshot().stats, type("Hobgoblin II"))).toBe(0);
  });
});

function modeNames(ship: string) {
  return modesOf(engine.sde, type(ship)).map((mode) => mode.name);
}

describe("modes", () => {
  test("a ship's modes are named after it, in the order EVE shows them", () => {
    expect(modeNames("Svipul")).toEqual(["Svipul Defense Mode", "Svipul Sharpshooter Mode", "Svipul Propulsion Mode"]);
    expect(modeNames("Anhinga")).toEqual(["Anhinga Primary Mode", "Anhinga Secondary Mode", "Anhinga Tertiary Mode"]);
  });

  test("only the tactical destroyers and the Anhinga have modes, three each", () => {
    const withModes = [...engine.sde.types()].filter((ship) => modesOf(engine.sde, ship).length > 0);
    expect(withModes.map((ship) => ship.name).toSorted()).toEqual([
      "Anhinga",
      "Confessor",
      "Hecate",
      "Jackdaw",
      "Skua",
      "Svipul",
    ]);
    for (const ship of withModes) expect(modesOf(engine.sde, ship)).toHaveLength(3);
  });
});

describe("states", () => {
  test("a module goes round the states it can reach", () => {
    expect(nextState("offline", "overload")).toBe("online");
    expect(nextState("online", "overload")).toBe("active");
    expect(nextState("active", "overload")).toBe("overload");
    expect(nextState("overload", "overload")).toBe("offline");

    expect(nextState("offline", "online")).toBe("online");
    expect(nextState("online", "online")).toBe("offline");

    expect(nextState("active", "active")).toBe("offline");
    expect(nextState("offline", "offline")).toBe("offline");
  });

  test("backwards, a module goes round the other way", () => {
    expect(nextState("offline", "overload", true)).toBe("overload");
    expect(nextState("active", "overload", true)).toBe("online");
    expect(nextState("offline", "online", true)).toBe("online");
    expect(nextState("offline", "offline", true)).toBe("offline");
  });

  test("every rack but subsystems can switch states", () => {
    expect(switchedRacks).toEqual(["high", "medium", "low", "rig", "service"]);
  });
});

describe("slots", () => {
  test("a fitted item moves to another slot of the same movable rack", () => {
    const fit: Fit = {
      ship: { type_id: type("Loki").id },
      items: [
        { type_id: type("200mm AutoCannon II").id, slot: { type: "high", index: 0 }, state: "active" },
        {
          type_id: type("Loki Core - Augmented Nuclear Reactor").id,
          slot: { type: "subsystem", index: 0 },
          state: "active",
        },
        { type_id: type("Templar II").id, slot: { type: "fighter_tube", index: 0 }, quantity: 9, state: "active" },
        { type_id: type("EMP S").id, slot: { type: "cargo" }, quantity: 100, state: "offline" },
      ],
    };

    expect(movesTo(fit, 0, { type: "high", index: 1 })).toBe(true);
    expect(movesTo(fit, 0, { type: "high", index: 0 })).toBe(false);
    expect(movesTo(fit, 0, { type: "medium", index: 1 })).toBe(false);
    expect(movesTo(fit, 1, { type: "subsystem", index: 1 })).toBe(false);
    expect(movesTo(fit, 2, { type: "fighter_tube", index: 2 })).toBe(true);
    expect(movesTo(fit, 2, { type: "fighter_tube", index: 0 })).toBe(false);
    expect(movesTo(fit, 3, { type: "cargo" })).toBe(false);
    expect(movesTo(fit, 99, { type: "high", index: 1 })).toBe(false);
  });

  test("a slot takes modules of its rack, subsystems of its index, and charges for its module", () => {
    const rifterFit: Fit = {
      ship: { type_id: type("Rifter").id },
      items: [{ type_id: type("200mm AutoCannon II").id, slot: { type: "high", index: 0 }, state: "active" }],
    };

    expect(slotTakes(engine.sde, rifterFit, type("200mm AutoCannon II"), { type: "high", index: 1 })).toBe(true);
    expect(slotTakes(engine.sde, rifterFit, type("200mm AutoCannon II"), { type: "medium", index: 0 })).toBe(false);
    expect(slotTakes(engine.sde, rifterFit, type("Medium Projectile Burst Aerator I"), { type: "rig", index: 0 })).toBe(
      false,
    );
    expect(slotTakes(engine.sde, rifterFit, type("Small Projectile Burst Aerator I"), { type: "rig", index: 0 })).toBe(
      true,
    );
    expect(slotTakes(engine.sde, rifterFit, type("EMP S"), { type: "high", index: 0 })).toBe(true);
    expect(slotTakes(engine.sde, rifterFit, type("EMP M"), { type: "high", index: 0 })).toBe(false);
    expect(slotTakes(engine.sde, rifterFit, type("EMP S"), { type: "high", index: 1 })).toBe(false);
    expect(slotTakes(engine.sde, rifterFit, type("Rifter"), { type: "high", index: 0 })).toBe(false);

    const lokiFit: Fit = { ship: { type_id: type("Loki").id }, items: [] };
    expect(
      slotTakes(engine.sde, lokiFit, type("Loki Core - Augmented Nuclear Reactor"), { type: "subsystem", index: 0 }),
    ).toBe(true);
    expect(
      slotTakes(engine.sde, lokiFit, type("Loki Core - Augmented Nuclear Reactor"), { type: "subsystem", index: 1 }),
    ).toBe(false);
  });
});

function sensorStrengths(amarr?: number, caldari?: number, gallente?: number, minmatar?: number) {
  return {
    amarr: { value: amarr },
    caldari: { value: caldari },
    gallente: { value: gallente },
    minmatar: { value: minmatar },
  };
}

describe("sensors", () => {
  test("the strongest sensor is shown", () => {
    expect(strongestSensor(sensorStrengths(0, 0, 0, 8.4))).toBe("minmatar");
    expect(strongestSensor(sensorStrengths(12, 14, undefined, 3))).toBe("caldari");
    expect(strongestSensor({ amarr: 0, caldari: 0, gallente: 9.5, minmatar: 0 })).toBe("gallente");
  });

  test("a tie goes to the first", () => {
    expect(strongestSensor(sensorStrengths())).toBe("amarr");
    expect(strongestSensor(sensorStrengths(0, 5, 5, 0))).toBe("caldari");
    expect(strongestSensor({ amarr: undefined, caldari: undefined, gallente: undefined, minmatar: undefined })).toBe(
      "amarr",
    );
  });

  test("each race maps to its scan strength attribute", () => {
    expect(sensorAttributes).toEqual({
      amarr: "scanRadarStrength",
      caldari: "scanGravimetricStrength",
      gallente: "scanMagnetometricStrength",
      minmatar: "scanLadarStrength",
    });
  });
});

const shipTarget = { type: "ship" } as const;
const itemTarget = (index: number) => ({ type: "item", index }) as const;

describe("violations", () => {
  test("each rule is an error, a notice or a missing skill", () => {
    expect(violationKind({ type: "resource", resource: "cpu", used: 2, available: 1 })).toBe("error");
    expect(violationKind({ type: "resource", resource: "cargo_bay", used: 2, available: 1 })).toBe("notice");
    expect(violationKind({ type: "rig_size", ship: 1, item: 2 })).toBe("error");
    expect(violationKind({ type: "skill", type_id: 3300, required: 1, level: 0 })).toBe("skill");
  });

  test("a missing skill counts once, however many items need it", () => {
    const violations: Violation[] = [
      { target: itemTarget(0), rule: { type: "skill", type_id: 3300, required: 1, level: 0 } },
      { target: itemTarget(1), rule: { type: "skill", type_id: 3300, required: 2, level: 0 } },
      { target: itemTarget(1), rule: { type: "skill", type_id: 3301, required: 1, level: 0 } },
      { target: itemTarget(2), rule: { type: "rig_size", ship: 1, item: 2 } },
      { target: itemTarget(3), rule: { type: "rig_size", ship: 1, item: 2 } },
      { target: shipTarget, rule: { type: "resource", resource: "drone_bay", used: 5, available: 0 } },
    ];
    expect(countViolations(violations)).toEqual({ skill: 2, error: 2, notice: 1 });
  });
});
