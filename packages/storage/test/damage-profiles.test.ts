import { expect, test, vi } from "vitest";

import { DamageProfiles, MemoryChangeHub, memoryKeyValueStorage } from "../src/index.js";

const em = { em: 1, thermal: 0, kinetic: 0, explosive: 0 };
const thermal = { em: 0, thermal: 1, kinetic: 0, explosive: 0 };

test("profiles are kept in storage", () => {
  const storage = memoryKeyValueStorage();
  new DamageProfiles({ storage }).save({ name: "EM", profile: em });
  expect(new DamageProfiles({ storage }).list()).toEqual([{ name: "EM", profile: em }]);
});

test("saving replaces in place, also when renaming", () => {
  const profiles = new DamageProfiles();
  profiles.save({ name: "A", profile: em });
  profiles.save({ name: "B", profile: em });
  profiles.save({ name: "A", profile: thermal });
  expect(profiles.list().map(({ name, profile }) => [name, profile])).toEqual([
    ["A", thermal],
    ["B", em],
  ]);

  profiles.save({ name: "C", profile: thermal }, "A");
  expect(profiles.list().map(({ name }) => name)).toEqual(["C", "B"]);

  profiles.save({ name: "B", profile: thermal }, "C");
  expect(profiles.list()).toEqual([{ name: "B", profile: thermal }]);
});

test("remove", () => {
  const profiles = new DamageProfiles();
  profiles.save({ name: "A", profile: em });
  profiles.remove("A");
  expect(profiles.list()).toEqual([]);
});

test("broken entries are skipped", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const storage = memoryKeyValueStorage([
    [
      "eveshipfit.damage-profiles",
      JSON.stringify([
        { name: "Good", profile: em },
        { name: "Zero", profile: { em: 0, thermal: 0, kinetic: 0, explosive: 0 } },
        { name: "Negative", profile: { em: -1, thermal: 1, kinetic: 0, explosive: 0 } },
        { name: 1, profile: em },
        "nonsense",
      ]),
    ],
  ]);
  expect(new DamageProfiles({ storage }).list()).toEqual([{ name: "Good", profile: em }]);

  storage.setItem("eveshipfit.damage-profiles", "{");
  expect(new DamageProfiles({ storage }).list()).toEqual([]);
});

test("syncs across instances over a change channel until closed", () => {
  const storage = memoryKeyValueStorage();
  const hub = new MemoryChangeHub();
  const one = new DamageProfiles({ storage, channel: hub.channel() });
  const other = new DamageProfiles({ storage, channel: hub.channel() });
  const listener = vi.fn<() => void>();
  other.subscribe(listener);

  one.save({ name: "EM", profile: em });
  expect(other.list()).toEqual([{ name: "EM", profile: em }]);
  expect(listener).toHaveBeenCalledOnce();

  other.close();
  one.save({ name: "Thermal", profile: thermal });
  expect(other.list()).toEqual([{ name: "EM", profile: em }]);
  expect(listener).toHaveBeenCalledOnce();
  one.close();
});
