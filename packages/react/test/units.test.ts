import { expect, test } from "vitest";

import { damagePerSecond, hitpoints, range, slotName, unit } from "../src/index.js";

test("unit formats with a suffix and optional divisor", () => {
  expect(unit(" m/s")(420.5, { decimals: 1, fixed: true })).toBe("420.5 m/s");
  expect(unit(" km", 1000)(12_500, { decimals: 1 })).toBe("12.5 km");
});

test("hitpoints in millions above 100 thousand, and in billions above 100 million", () => {
  const format = { decimals: 0 };
  expect(hitpoints(562, format)).toBe("562 hp");
  expect(hitpoints(100_000, format)).toBe("100,000 hp");
  expect(hitpoints(100_001, format)).toBe("0.10M hp");
  expect(hitpoints(33_750_000, format)).toBe("33.75M hp");
  expect(hitpoints(100_000_000, format)).toBe("100.00M hp");
  expect(hitpoints(108_000_000, format)).toBe("0.11B hp");
  expect(hitpoints(135_000_000, format)).toBe("0.14B hp");
});

test("damagePerSecond omits decimals for zero", () => {
  expect(damagePerSecond(0, { decimals: 1, fixed: true })).toBe("0");
  expect(damagePerSecond(57.5, { decimals: 1, fixed: true })).toBe("57.5");
});

test("range switches from meters to kilometers at 10 km", () => {
  const format = { decimals: 0 };
  expect(range(750, format)).toBe("750 m");
  expect(range(9_999, format)).toBe("9,999 m");
  expect(range(10_000, format)).toBe("10 km");
  expect(range(28_000, format)).toBe("28 km");
});

test("slotName names slots the way EVE does", () => {
  expect(slotName({ type: "high", index: 0 })).toBe("High Slot 1");
  expect(slotName({ type: "medium", index: 1 })).toBe("Mid Slot 2");
  expect(slotName({ type: "low", index: 2 })).toBe("Low Slot 3");
  expect(slotName({ type: "rig", index: 0 })).toBe("Rig Slot 1");
  expect(slotName({ type: "subsystem", index: 0 })).toBe("Subsystem Slot 1");
  expect(slotName({ type: "service", index: 0 })).toBe("Service Slot 1");
  expect(slotName({ type: "fighter_tube", index: 0 })).toBe("Fighter Tube 1");
  expect(slotName({ type: "implant", index: 1 })).toBe("Implant Slot 1");
  expect(slotName({ type: "booster", index: 3 })).toBe("Booster Slot 3");
  expect(slotName({ type: "drone_bay" })).toBe("Drone Bay");
  expect(slotName({ type: "fighter_bay" })).toBe("Fighter Bay");
  expect(slotName({ type: "cargo" })).toBe("Cargo");
});
