import { beforeAll, expect, test } from "vitest";

import type { Sde } from "@eveshipfit/sde-loader";

import { allSkills, missingSkills, parseSkillList } from "../src/index.js";
import { testSde, typeIdOf } from "./files.js";

let sde: Sde;
beforeAll(async () => {
  sde = await testSde();
});

const noSkills = { skills: {} };

test("all skills at V miss nothing", () => {
  const ships = ["Rifter", "Thanatos", "Avatar"].map((name) => typeIdOf(sde, name));
  expect(missingSkills(sde, allSkills(sde, 5), ships)).toEqual([]);
});

test("a ship needs its skills and what those need", () => {
  const missing = missingSkills(sde, noSkills, [typeIdOf(sde, "Rifter")]);
  expect(missing[0]).toEqual({ type_id: typeIdOf(sde, "Minmatar Frigate"), required: 1, level: 0 });
  expect(missing).toContainEqual({ type_id: typeIdOf(sde, "Spaceship Command"), required: 1, level: 0 });
});

test("a skill trained high enough is not missing", () => {
  const minmatarFrigate = typeIdOf(sde, "Minmatar Frigate");
  const trained = missingSkills(sde, { skills: new Map([[minmatarFrigate, 1]]) }, [typeIdOf(sde, "Rifter")]);
  expect(trained.map((skill) => skill.type_id)).not.toContain(minmatarFrigate);
});

test("a skill list reads a skill and its level from each line", () => {
  const gunnery = typeIdOf(sde, "Gunnery");
  const drones = typeIdOf(sde, "Drones");
  const navigation = typeIdOf(sde, "Navigation");
  const command = typeIdOf(sde, "Spaceship Command");
  const list = parseSkillList(
    sde,
    ["Gunnery 5", "drones: IV", "Navigation\tLevel 3", "Spaceship Command V (in training)"].join("\n"),
  );
  expect(list).toEqual({ skills: { [gunnery]: 5, [drones]: 4, [navigation]: 3, [command]: 5 }, unknown: [] });
});

test("a skill list skips headings and keeps the lines it cannot read", () => {
  const list = parseSkillList(sde, "Gunnery\n  Gunnery 2\r\n\nNot A Skill 4\nRifter 5\n");
  expect(list).toEqual({ skills: { [typeIdOf(sde, "Gunnery")]: 2 }, unknown: ["Not A Skill 4", "Rifter 5"] });
});

test("a skill list reads unpublished skills, like Polaris", () => {
  const list = parseSkillList(sde, "Polaris 5");
  expect(list).toEqual({ skills: { [typeIdOf(sde, "Polaris")]: 5 }, unknown: [] });
});
