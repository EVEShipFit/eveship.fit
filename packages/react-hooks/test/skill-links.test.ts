import { readFileSync } from "node:fs";

import { EsiError, type Esi } from "@eveshipfit/esi";
import { beforeEach, expect, test, vi, type Mock } from "vitest";

import { findSkillLink, readSkillLink, SkillLinkError, skillLinkUrl, skillqUrl, writeSkillLink } from "../src/index.js";

const PILOT = 90000001;
const CORPORATION = 1000001;
const JOINED = "2026-01-02T03:04:05Z";
const SHARED = 1796000100; // 2026-11-30T00:55:00Z
const NOW = (SHARED + 3600) * 1000;
const GUNNERY = 3300;
const SMALL_HYBRID = 3301;
const NAVIGATION = 3449;

let esi: {
  character: Mock<Esi["character"]>;
  characterCorporationHistory: Mock<Esi["characterCorporationHistory"]>;
};

beforeEach(() => {
  esi = {
    character: vi.fn<Esi["character"]>(async () => ({
      name: "Pilot",
      corporation_id: CORPORATION,
      birthday: "2020-01-01T00:00:00Z",
    })),
    characterCorporationHistory: vi.fn<Esi["characterCorporationHistory"]>(async () => [
      { corporation_id: CORPORATION, record_id: 3, start_date: JOINED },
      { corporation_id: 1000002, record_id: 2, start_date: "2025-01-01T00:00:00Z" },
      { corporation_id: CORPORATION, record_id: 1, start_date: "2024-01-01T00:00:00Z" },
    ]),
  };
});

const read = (data: string, now = NOW) => readSkillLink(esi as unknown as Esi, { characterId: PILOT, data }, now);
const write = (share: Parameters<typeof writeSkillLink>[1], now = NOW) =>
  writeSkillLink(esi as unknown as Esi, share, now);

async function sign(parts: string[]): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return Buffer.from(digest).toString("base64url").slice(0, 16);
}

test("finds EVEShip.fit and SkillQ links, and nothing else", () => {
  const link = { characterId: PILOT, data: "c2d_abc.sig.sp..time" };
  expect(findSkillLink(`https://eveship.fit/#skills:${PILOT}/c2d_abc.sig.sp..time`)).toEqual(link);
  expect(findSkillLink(`  https://eveship.fit/?fit=abc#skills:${PILOT}/c2d_abc.sig.sp..time\n`)).toEqual(link);
  expect(findSkillLink(`https://skillq.net/share/${PILOT}#c2d_abc.sig.sp..time`)).toEqual(link);
  expect(findSkillLink(`https://skillq.net/share/${PILOT}/c2d_abc.sig.sp..time`)).toEqual(link);
  expect(findSkillLink(`https://skillq.net/char/${PILOT}`)).toBeUndefined();
  expect(findSkillLink(`https://skillq.net/share/${PILOT}`)).toBeUndefined();
  expect(findSkillLink("https://eveship.fit/?fit=abc")).toBeUndefined();
  expect(findSkillLink("Gunnery 5")).toBeUndefined();
  expect(findSkillLink(`Look: https://skillq.net/share/${PILOT}#abc`)).toBeUndefined();
});

test("a link reads the same on EVEShip.fit and on SkillQ", () => {
  const link = { characterId: PILOT, data: "abc.sig.sp..time" };
  expect(skillLinkUrl(link, "https://eveship.fit/some/page?fit=x")).toBe(
    `https://eveship.fit/#skills:${PILOT}/abc.sig.sp..time`,
  );
  expect(skillqUrl(link)).toBe(`https://skillq.net/share/${PILOT}#abc.sig.sp..time`);
  expect(findSkillLink(skillqUrl(link))).toEqual(link);
});

test("the signature is SkillQ's", async () => {
  // Worked out with `openssl dgst -sha256` from SkillQ's createCharacterShareSignature.
  const time = SHARED.toString(36);
  await expect(read(`none.Y1ziaMczbKKAPyn_.7clzi..${time}`)).resolves.toMatchObject({ name: "Pilot", skills: {} });
  await expect(read(`none._1cpHW4F4jIywnRE.7clzi..${time}..notes`)).resolves.toMatchObject({ skills: {} });
});

test("a link shares the skills, and the queue counts what finished since", async () => {
  const queue = [
    {
      skill_id: SMALL_HYBRID,
      finished_level: 4,
      queue_position: 0,
      start_date: "2026-11-29T00:00:00Z",
      finish_date: "2026-11-30T12:00:00Z",
    },
    {
      skill_id: GUNNERY,
      finished_level: 5,
      queue_position: 1,
      start_date: "2026-11-30T12:00:00Z",
      finish_date: "2026-12-05T00:00:00Z",
    },
    {
      skill_id: NAVIGATION,
      finished_level: 1,
      queue_position: 2,
      start_date: "2026-12-05T00:00:00Z",
      finish_date: "2026-12-10T00:00:00Z",
    },
  ];
  const link = await write({
    characterId: PILOT,
    skills: { [GUNNERY]: 4, [SMALL_HYBRID]: 3, 24241: 0 },
    queue,
    totalSp: 12345678,
  });
  expect(link.data).toMatch(new RegExp(`^[\\w-]+\\.[\\w-]{16}\\.7clzi\\.\\.${(NOW / 1000).toString(36)}$`));

  const shared = await read(link.data);
  expect(shared).toEqual({
    characterId: PILOT,
    name: "Pilot",
    skills: { [GUNNERY]: 4, [SMALL_HYBRID]: 3, 24241: 0 },
    shared: NOW,
  });

  const days = (count: number) => NOW + count * 24 * 60 * 60 * 1000;
  expect((await read(link.data, days(1))).skills).toEqual({ [GUNNERY]: 4, [SMALL_HYBRID]: 4, 24241: 0 });
  expect((await read(link.data, days(6))).skills).toEqual({ [GUNNERY]: 5, [SMALL_HYBRID]: 4, 24241: 0 });
});

test("a paused queue never finishes, and a queue stops at an entry without times", async () => {
  const paused = await write({
    characterId: PILOT,
    skills: { [GUNNERY]: 3 },
    queue: [{ skill_id: GUNNERY, finished_level: 4, queue_position: 0 }],
  });
  expect((await read(paused.data, NOW + 86_400_000 * 29)).skills).toEqual({ [GUNNERY]: 3 });

  const broken = await write({
    characterId: PILOT,
    skills: { [GUNNERY]: 3, [NAVIGATION]: 1 },
    queue: [
      {
        skill_id: GUNNERY,
        finished_level: 4,
        queue_position: 0,
        start_date: "2026-11-30T00:00:00Z",
        finish_date: "2026-12-01T00:00:00Z",
      },
      { skill_id: NAVIGATION, finished_level: 2, queue_position: 1 },
      { skill_id: NAVIGATION, finished_level: 3, queue_position: 2, finish_date: "2026-12-03T00:00:00Z" },
    ],
  });
  expect((await read(broken.data, NOW + 86_400_000 * 29)).skills).toEqual({ [GUNNERY]: 4, [NAVIGATION]: 1 });
});

test("a SkillQ link reads", async () => {
  // A real share of SkillQ's tests: https://github.com/squizzlabs/skillq/blob/main/tests/fixtures/share-skills.txt (MIT).
  const skills = readFileSync(new URL("skillq-share.txt", import.meta.url), "utf8").trim();
  const time = SHARED.toString(36);
  const data = [
    skills,
    await sign(["skillq-share-v1", String(PILOT), String(CORPORATION), JOINED, skills, "", "", time]),
    "",
    "",
    time,
  ];

  const shared = await read(data.join("."));
  const levels = Object.values(shared.skills);
  expect(levels).toHaveLength(510);
  expect(levels.every((level) => level >= 0 && level <= 5)).toBe(true);
  expect(shared.skills).toHaveProperty("2406"); // Planetology
  expect(shared.skills).toHaveProperty(String(GUNNERY));
});

test("refuses links over 30 days old, from the future, changed, or broken", async () => {
  const link = await write({ characterId: PILOT, skills: { [GUNNERY]: 5 } });
  const day = 24 * 60 * 60 * 1000;

  await expect(read(link.data, NOW + 30 * day)).resolves.toBeDefined();
  await expect(read(link.data, NOW + 31 * day)).rejects.toThrow("more than 30 days old");
  await expect(read(link.data, NOW - day)).rejects.toThrow("broken");
  await expect(read(link.data.replace(/^[^.]+/, "none"))).rejects.toThrow("no longer matches Pilot");
  await expect(read("nonsense")).rejects.toThrow(SkillLinkError);

  esi.characterCorporationHistory.mockResolvedValue([
    { corporation_id: CORPORATION, record_id: 9, start_date: "2026-12-01T00:00:00Z" },
  ]);
  await expect(read(link.data)).rejects.toThrow("may have changed corporation");
});

test("says when EVE cannot be asked", async () => {
  const link = await write({ characterId: PILOT, skills: { [GUNNERY]: 5 } });
  esi.character.mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(read(link.data)).rejects.toThrow("Could not check this link with EVE");
  esi.character.mockRejectedValue(new EsiError("/characters/1", 404, "Character not found"));
  await expect(read(link.data)).rejects.toThrow("broken");
});
