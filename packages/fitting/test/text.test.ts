import { expect, test } from "vitest";

import { failedLine, isDogmaError } from "../src/index.js";
import { testEngine, typeIdOf } from "./engine.js";

const eft = "[Rifter, My Rifter]\nDamage Control II\n\n200mm AutoCannon II, EMP S\n\nHobgoblin II x5\n";

test("EFT text", async () => {
  const engine = await testEngine();

  const fit = engine.loadText(eft);

  expect(fit.name).toBe("My Rifter");
  expect(fit.ship.type_id).toBe(587);
  expect(fit.items).toContainEqual(
    expect.objectContaining({ type_id: typeIdOf(engine, "200mm AutoCannon II"), slot: { type: "high", index: 0 } }),
  );
});

test("DNA text, with or without its fitting: prefix", async () => {
  const engine = await testEngine();
  const cannon = typeIdOf(engine, "200mm AutoCannon I");

  for (const dna of [`587:${cannon};1::`, `fitting:587:${cannon};1::`]) {
    const fit = engine.loadText(dna);

    expect(fit.ship.type_id).toBe(587);
    expect(fit.items).toContainEqual(expect.objectContaining({ type_id: cannon, slot: { type: "high", index: 0 } }));
  }
});

test("esf/1 text reads back as the fit it was saved from", async () => {
  const engine = await testEngine();
  const fit = engine.loadText(eft);

  const saved = engine.saveText(fit, "esf");

  expect(saved).toMatch(/^%esf\/1\n/);
  const loaded = engine.loadText(`\n${saved}`);
  expect(loaded.name).toBe("My Rifter");
  expect(loaded.items).toContainEqual(
    expect.objectContaining({
      type_id: typeIdOf(engine, "200mm AutoCannon II"),
      charge: { type_id: typeIdOf(engine, "EMP S") },
    }),
  );
  expect(loaded.items).toContainEqual(
    expect.objectContaining({ type_id: typeIdOf(engine, "Hobgoblin II"), slot: { type: "drone_bay" }, quantity: 5 }),
  );
});

test("EFT text reads back as the fit it was saved from", async () => {
  const engine = await testEngine();
  const fit = engine.loadText(eft);

  const saved = engine.saveText(fit, "eft");

  expect(saved).toMatch(/^\[Rifter, My Rifter\]\n/);
  expect(engine.loadText(saved)).toEqual(fit);
});

test("an unknown type names it", async () => {
  const engine = await testEngine();

  expect(() => engine.loadText("[Rifter, My Rifter]\nDamage Contrl II")).toThrow("EFT: unknown type Damage Contrl II");
});

test("an esf/1 link", async () => {
  const engine = await testEngine();
  const fit = engine.loadText(eft);

  expect(engine.loadText(engine.saveLink(fit)).name).toBe("My Rifter");
});

test("an ESI fitting as JSON gets the states EVE gives an imported fit", async () => {
  const engine = await testEngine();
  const fitting = {
    name: "My Rifter",
    description: "",
    ship_type_id: 587,
    items: [
      { type_id: typeIdOf(engine, "5MN Microwarpdrive II"), flag: "MedSlot0", quantity: 1 },
      { type_id: typeIdOf(engine, "1MN Afterburner II"), flag: "MedSlot1", quantity: 1 },
    ],
  };

  const fit = engine.loadText(JSON.stringify(fitting));

  expect(fit.name).toBe("My Rifter");
  expect(fit.items.map((item) => item.state)).toEqual(["active", "online"]);
});

test("an ESI killmail as JSON", async () => {
  const engine = await testEngine();
  const cannon = typeIdOf(engine, "200mm AutoCannon I");
  const killmail = {
    killmail_id: 123,
    killmail_time: "2026-09-30T12:00:00Z",
    solar_system_id: 30000142,
    victim: {
      ship_type_id: 587,
      damage_taken: 1000,
      items: [{ flag: 27, item_type_id: cannon, singleton: 0, quantity_destroyed: 1 }],
    },
    attackers: [],
  };

  const fit = engine.loadText(JSON.stringify(killmail));

  expect(fit.ship.type_id).toBe(587);
  expect(fit.items).toContainEqual(expect.objectContaining({ type_id: cannon, slot: { type: "high", index: 0 } }));
});

test("text in no format lists the formats", async () => {
  const engine = await testEngine();

  expect(() => engine.loadText("hello")).toThrow("not a fit in a known format");
});

function failure(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error("Did not fail");
}

test("the line an unknown type is on", async () => {
  const engine = await testEngine();
  const text = "\n[Rifter, My Rifter]\nDamage Control II\nDamage Contrl II\n";

  const error = failure(() => engine.loadText(text));

  expect(isDogmaError(error)).toBe(true);
  expect(failedLine(text, error)).toBe(4);
});

test("the line of an unknown type, not a fit name holding it", async () => {
  const engine = await testEngine();
  const text = "[Rifter, Damage Contrl II fit]\nDamage Contrl II\n";

  expect(
    failedLine(
      text,
      failure(() => engine.loadText(text)),
    ),
  ).toBe(2);
});

test("the line of an unknown charge or ship", async () => {
  const engine = await testEngine();
  const charge = "[Rifter, Guns]\n\n200mm AutoCannon II, EMP Z\n";
  const ship = "[Riftr, Guns]\n";

  expect(
    failedLine(
      charge,
      failure(() => engine.loadText(charge)),
    ),
  ).toBe(3);
  expect(
    failedLine(
      ship,
      failure(() => engine.loadText(ship)),
    ),
  ).toBe(1);
});

test("the line of malformed esf/1, counted past leading blank lines", async () => {
  const engine = await testEngine();
  const text = "\n\n%esf/1\nRifter\n  ::::\n";

  expect(
    failedLine(
      text,
      failure(() => engine.loadText(text)),
    ),
  ).toBe(5);
});

test("no line when the failure does not tell", async () => {
  const engine = await testEngine();

  expect(
    failedLine(
      "hello",
      failure(() => engine.loadText("hello")),
    ),
  ).toBeUndefined();
  expect(failedLine("hello", new Error("hello"))).toBeUndefined();
  expect(isDogmaError(new Error("hello"))).toBe(false);
});

test("an ESI fitting", async () => {
  const engine = await testEngine();
  const autocannon = typeIdOf(engine, "200mm AutoCannon II");
  const hobgoblin = typeIdOf(engine, "Hobgoblin II");

  const fit = engine.loadEsiFitting({
    fitting_id: 1,
    name: "My Rifter",
    description: "",
    ship_type_id: 587,
    items: [
      { type_id: autocannon, flag: "HiSlot0", quantity: 1 },
      { type_id: hobgoblin, flag: "DroneBay", quantity: 5 },
    ],
  });

  expect(fit.name).toBe("My Rifter");
  expect(fit.ship.type_id).toBe(587);
  expect(fit.items).toContainEqual(expect.objectContaining({ type_id: autocannon, slot: { type: "high", index: 0 } }));
  expect(fit.items).toContainEqual(
    expect.objectContaining({ type_id: hobgoblin, slot: { type: "drone_bay" }, quantity: 5 }),
  );
});

test("EFT text gets the states EVE gives an imported fit", async () => {
  const engine = await testEngine();

  const fit = engine.loadText("[Rifter, My Rifter]\n\n5MN Microwarpdrive II\n1MN Afterburner II\n");

  expect(fit.items.map((item) => item.state)).toEqual(["active", "online"]);
});

test("an ESI fitting gets the states EVE gives an imported fit", async () => {
  const engine = await testEngine();

  const fit = engine.loadEsiFitting({
    fitting_id: 1,
    name: "My Rifter",
    description: "",
    ship_type_id: 587,
    items: [
      { type_id: typeIdOf(engine, "5MN Microwarpdrive II"), flag: "MedSlot0", quantity: 1 },
      { type_id: typeIdOf(engine, "1MN Afterburner II"), flag: "MedSlot1", quantity: 1 },
    ],
  });

  expect(fit.items.map((item) => item.state)).toEqual(["active", "online"]);
});

test("a fit as an ESI fitting, with mutated items as what they were mutated from", async () => {
  const engine = await testEngine();
  const base = typeIdOf(engine, "Damage Control II");
  const fit = engine.loadEsiFitting({
    fitting_id: 1,
    name: "My Rifter",
    description: "",
    ship_type_id: 587,
    items: [{ type_id: base, flag: "LoSlot0", quantity: 1 }],
  });
  const mutated = { ...fit, items: fit.items.map((item) => ({ ...item, type_id: 47702, mutation: { base } })) };

  expect(engine.saveEsiFitting(mutated)).toEqual({
    name: "My Rifter",
    description: "",
    ship_type_id: 587,
    items: [{ type_id: base, flag: "LoSlot0", quantity: 1 }],
  });
});

test("an ESI fitting has a load per module of each loaded charge in cargo", async () => {
  const engine = await testEngine();
  const emp = typeIdOf(engine, "EMP S");
  const cannon = typeIdOf(engine, "200mm AutoCannon II");
  const load = Math.floor(engine.sde.type(cannon)!.capacity! / engine.sde.type(emp)!.volume!);

  const fit = engine.loadText("[Rifter, Guns]\n\n200mm AutoCannon II, EMP S\n200mm AutoCannon II, EMP S\n");

  expect(engine.saveEsiFitting(fit).items).toContainEqual({ type_id: emp, flag: "Cargo", quantity: 2 * load });
});

test("an ESI fitting adds no charge the cargo already holds", async () => {
  const engine = await testEngine();
  const emp = typeIdOf(engine, "EMP S");

  const fit = engine.loadText("[Rifter, Guns]\n\n200mm AutoCannon II, EMP S\n\nHobgoblin II x2\n\nEMP S x7\n");

  expect(engine.saveEsiFitting(fit).items.filter((item) => item.flag === "Cargo")).toEqual([
    { type_id: emp, flag: "Cargo", quantity: 7 },
  ]);
});
