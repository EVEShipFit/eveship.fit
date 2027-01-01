import { Sde } from "@eveshipfit/sde-loader";
import { expect, test } from "vitest";

import { Engine } from "../src/index.js";
import { createEngine, createWasmBackend } from "../src/wasm.js";
import { readDependencyFile, testEngine } from "./engine.js";

test("a failed load can be tried again", async () => {
  const sde = new Sde(readDependencyFile("@eveshipfit/sde/dist/sde.dat"));
  await expect(createEngine(sde, { wasm: new Uint8Array() })).rejects.toMatchObject({ name: "CompileError" });
  await expect(testEngine()).resolves.toBeDefined();
});

test("the SDE of the engine is the one it was created with", async () => {
  const engine = await testEngine();
  const again = await createEngine(engine.sde);
  expect(again.sde).toBe(engine.sde);
});

test("createWasmBackend supplies a DogmaBackend for new Engine", async () => {
  const engine = await testEngine();
  const backend = await createWasmBackend(engine.sde);
  const custom = new Engine(engine.sde, backend);
  const stats = custom.calculate({ ship: { type_id: 587 }, items: [] });
  expect(stats.ship.get("cpuOutput")).toBeGreaterThan(0);
});

test("a second SDE is refused", async () => {
  await testEngine();
  const other = new Sde(readDependencyFile("@eveshipfit/sde/dist/sde.dat"));
  await expect(createEngine(other)).rejects.toThrow("already holds another SDE");
});

test("calculate without a store", async () => {
  const engine = await testEngine();
  const stats = engine.calculate({ ship: { type_id: 587 }, items: [] });
  expect(stats.ship.get("cpuOutput")).toBeGreaterThan(0);
});
