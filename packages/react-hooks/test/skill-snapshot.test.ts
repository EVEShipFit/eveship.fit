import { expect, test } from "vitest";

import {
  decodeSnapshot,
  encodeSnapshot,
  SnapshotWriter,
  type SkillSnapshot,
  UnknownSkillError,
} from "../src/skill-snapshot.js";
import { skillListOf } from "../src/skill-links.js";
import { testEngine } from "./files.js";

const { sde } = await testEngine();
const SKILLS = skillListOf(sde);
const GUNNERY = 3300;
const PLANETOLOGY = 2406;
const LAST = SKILLS.at(-1)!;
const UNLISTED = 99999999;
const TIME = 1797000000;

const noTraining = () => undefined;
const roundTrip = (snapshot: SkillSnapshot, queueStart?: number) =>
  decodeSnapshot(encodeSnapshot(snapshot, SKILLS, queueStart), SKILLS, noTraining);

/** A random number generator, the same on every run. */
function randomFrom(seed: number) {
  let state = seed;
  return (count: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * count);
  };
}

test("reads back unusual values", () => {
  const snapshots: SkillSnapshot[] = [
    { characterId: 1, time: Date.UTC(2026, 0, 1) / 1000, totalSp: 0, skills: {}, queue: [] },
    { characterId: 2 ** 32 - 1, time: TIME, totalSp: 2 ** 53 - 1, skills: { [LAST]: 5 }, queue: [] },
    {
      characterId: 2112000000,
      time: TIME,
      totalSp: undefined,
      skills: { [GUNNERY]: 0, 5: 1, [UNLISTED]: 5 },
      queue: [],
    },
  ];
  for (const snapshot of snapshots) expect(roundTrip(snapshot)).toEqual(snapshot);
});

test("reads back a queue that repeats, skips, goes back, and has skills that are at V or not in the list", () => {
  const snapshot: SkillSnapshot = {
    characterId: 1,
    time: TIME,
    totalSp: 5,
    skills: { [GUNNERY]: 2, [PLANETOLOGY]: 5 },
    queue: [
      { typeId: GUNNERY, level: 3, end: TIME + 100 },
      { typeId: GUNNERY, level: 5, end: TIME + 200 },
      { typeId: PLANETOLOGY, level: 5, end: TIME + 300 },
      { typeId: LAST, level: 1, end: TIME + 300 },
      { typeId: LAST, level: 1, end: TIME + 400 },
      { typeId: UNLISTED, level: 2, end: TIME + 40_000_000 },
      { typeId: 3301, level: 4, end: 0 },
    ],
  };
  expect(roundTrip(snapshot, TIME - 5000)).toEqual(snapshot);
});

test("reads back any character", () => {
  const random = randomFrom(1);
  for (let i = 0; i < 300; i++) {
    const spread = 1 + random(6);
    const skills: Record<number, number> = {};
    for (const typeId of SKILLS) if (random(spread) === 0) skills[typeId] = random(6);
    let end = TIME;
    const queue = Array.from({ length: random(26) }, () => {
      end += random(3) === 0 ? 0 : random(2 ** 21);
      return { typeId: SKILLS[random(SKILLS.length)]!, level: random(6), end };
    });
    const snapshot = { characterId: random(2 ** 31), time: TIME + random(1e6), totalSp: random(5e8), skills, queue };
    expect(roundTrip(snapshot, TIME)).toEqual(snapshot);
  }
});

test("reads where the newest skills are not known yet, unless the character has those", () => {
  const snapshot: SkillSnapshot = {
    characterId: 1,
    time: TIME,
    totalSp: 5,
    skills: { [GUNNERY]: 2 },
    queue: [
      { typeId: LAST, level: 1, end: TIME + 100 },
      { typeId: GUNNERY, level: 3, end: TIME + 200 },
    ],
  };
  const older = SKILLS.slice(0, -1);
  expect(decodeSnapshot(encodeSnapshot(snapshot, SKILLS, TIME), older, noTraining)).toEqual(snapshot);
  expect(decodeSnapshot(encodeSnapshot(snapshot, older, TIME), SKILLS, noTraining)).toEqual(snapshot);

  const trained = encodeSnapshot({ ...snapshot, skills: { [LAST]: 1 } }, SKILLS);
  expect(() => decodeSnapshot(trained, older, noTraining)).toThrow(UnknownSkillError);
});

test("garbage reads as something or throws, but never hangs", () => {
  const random = randomFrom(2);
  const read = (bytes: Uint8Array) => {
    try {
      return decodeSnapshot(bytes, SKILLS, noTraining);
    } catch (error) {
      return error;
    }
  };
  for (let i = 0; i < 2000; i++) {
    expect(read(Uint8Array.from({ length: random(60) }, () => random(256)))).toBeInstanceOf(Object);
  }
});

// Queue entries of a real share, whose times follow from the attributes; from SkillQ's tests:
// https://github.com/squizzlabs/skillq/blob/main/tests/fixtures/share-v3.json (MIT).
const ATTRIBUTES = [20, 25, 25, 26, 30];
const QUEUE_START = 1821880562;
const QUEUE = [
  { typeId: 18025, level: 5, end: 1823566522 },
  { typeId: 3397, level: 5, end: 1825252482 },
  { typeId: 22552, level: 5, end: 1827058868 },
];

/** A link as SkillQ makes it, without skills and with only what the queue's times differ from the predicted ones. */
function predictedLink() {
  const training = (typeId: number) => {
    const { attributes } = sde.type(typeId)!;
    return { rank: attributes.get(275)!, primary: attributes.get(180)!, secondary: attributes.get(181)! };
  };
  const writer = new SnapshotWriter();
  writer.uniform(1633218082, 2 ** 32);
  writer.uniform(2 + 64, 128);
  writer.uint("time", TIME - 1767225600);
  for (const value of ATTRIBUTES) writer.uniform(value - 10, 33);
  writer.small("listLength", SKILLS.length);
  writer.uniform(QUEUE.length, 26);
  let check = 0x811c9dc5;
  for (const [i, { typeId, level }] of QUEUE.entries()) {
    // At V after the first entry, the skill before is no longer one to pick from.
    const trainable = SKILLS.filter((id) => !QUEUE.slice(0, i).some((one) => one.typeId === id));
    writer.uniform(trainable.indexOf(typeId), trainable.length + 1);
    writer.bit("queueLevel", false);
    writer.uniform(level, 6);
    const { rank, primary, secondary } = training(typeId);
    for (const value of [typeId, rank, primary, secondary]) check = Math.imul(check ^ value, 0x01000193) >>> 0;
  }
  writer.uniform(check % 4096, 4096);
  writer.bit("queueStarted", true);
  writer.uint("queueStart", (QUEUE_START - TIME) * 2 - 1);
  QUEUE.forEach(() => {
    writer.bit("queueEnds", true);
    writer.bit("queueExact", true);
  });
  return { bytes: writer.finish(), training };
}

test("works out the times SkillQ leaves out", () => {
  const { bytes, training } = predictedLink();
  expect(decodeSnapshot(bytes, SKILLS, training)).toEqual({
    characterId: 1633218082,
    time: TIME,
    totalSp: undefined,
    skills: undefined,
    queue: QUEUE,
  });
});

test("leaves the queue out when its times cannot be worked out", () => {
  const { bytes, training } = predictedLink();
  expect(decodeSnapshot(bytes, SKILLS, noTraining).queue).toBeUndefined();
  // The skill's rank changed since the link was made.
  const changed = (typeId: number) => ({ ...training(typeId), rank: 3 });
  expect(decodeSnapshot(bytes, SKILLS, changed).queue).toBeUndefined();
});

test("the skills are still in the order of SkillQ's list", async () => {
  // Of the 513 skills in SkillQ's list in December 2026. New skills go after those, which does not change this. When it
  // fails, EVE added or removed one in between: the levels in links now go to the wrong skills, unless SkillQ's list
  // changed the same way. https://github.com/squizzlabs/skillq/blob/main/js/share-skill-index.js
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SKILLS.slice(0, 513).join()));
  expect(Buffer.from(digest).toString("hex")).toBe("7d0fe1033396296e0bd27b36faf9d42c604b93e46f7499f69acc72f31d432a15");
});
