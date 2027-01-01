import { readFileSync } from "node:fs";
import { deflateSync, gzipSync } from "node:zlib";

import { EsiError, type Esi } from "@eveshipfit/esi";
import { beforeEach, expect, test, vi, type Mock } from "vitest";

import { findSkillLink, readSkillLink, SkillLinkError, skillLinkUrl, skillqUrl, writeSkillLink } from "../src/index.js";
import { SnapshotWriter } from "../src/skill-snapshot.js";
import { skillListOf } from "../src/skill-links.js";
import { testSde } from "./files.js";

const sde = await testSde();
const SKILLS = skillListOf(sde);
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

const read = (data: string, now = NOW) => readSkillLink(esi as unknown as Esi, { characterId: PILOT, data }, now, sde);
const write = (share: Parameters<typeof writeSkillLink>[1], now = NOW) =>
  writeSkillLink(esi as unknown as Esi, share, now, sde);

async function sign(parts: string[], length = 16): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return Buffer.from(digest).toString("base64url").slice(0, length);
}

/** From before December 2026: Gunnery IV and Small Hybrid Turret III, and the same queue as in the test below. */
const OLD_DATA = "AwMGyjMBqgKpAgKYxwJsOAABgNat2AbA9AfA3ReArxo.SaxOYw4ONbIT9dV9.7clzi..tpalbo";

test("finds EVEShip.fit and SkillQ links, and nothing else", () => {
  const link = { characterId: PILOT, data: "c2d_abc.sig.sp..time" };
  expect(findSkillLink(`https://eveship.fit/#skills:${PILOT}/c2d_abc.sig.sp..time`)).toEqual(link);
  expect(findSkillLink(`  https://eveship.fit/?fit=abc#skills:${PILOT}/c2d_abc.sig.sp..time\n`)).toEqual(link);
  expect(findSkillLink(`https://skillq.net/share/${PILOT}#c2d_abc.sig.sp..time`)).toEqual(link);
  expect(findSkillLink(`https://skillq.net/share/${PILOT}/c2d_abc.sig.sp..time`)).toEqual(link);
  expect(findSkillLink(`https://skillq.net/char/${PILOT}`)).toBeUndefined();
  expect(findSkillLink("https://skillq.net/")).toBeUndefined();
  expect(findSkillLink("https://skillq.net/#settings")).toBeUndefined();
  expect(findSkillLink("https://skillq.net/#4short")).toBeUndefined();
  expect(findSkillLink(`https://skillq.net/share/${PILOT}`)).toBeUndefined();
  expect(findSkillLink("https://eveship.fit/?fit=abc")).toBeUndefined();
  expect(findSkillLink("Gunnery 5")).toBeUndefined();
  expect(findSkillLink(`Look: https://skillq.net/share/${PILOT}#abc`)).toBeUndefined();
});

test("a link reads the same on EVEShip.fit and on SkillQ", async () => {
  const link = await write({ characterId: PILOT, skills: { [GUNNERY]: 5 } });
  expect(link.characterId).toBe(PILOT);
  expect(skillLinkUrl(link, "https://eveship.fit/some/page?fit=x")).toBe(`https://eveship.fit/#skills:${link.data}`);
  expect(skillqUrl(link)).toBe(`https://skillq.net/#${link.data}`);
  expect(findSkillLink(skillLinkUrl(link, "https://eveship.fit/"))).toEqual(link);
  expect(findSkillLink(skillqUrl(link))).toEqual(link);
  expect(findSkillLink(`https://skillq.net#${link.data}`)).toEqual(link);
  expect(findSkillLink(`https://skillq.net/s#${link.data}`)).toEqual(link);
});

test("an older link keeps its address", () => {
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
  const [, payload, signature] = /^(4[\w-]+)([\w-]{6})$/.exec(link.data)!;
  expect(signature).toBe(await sign(["skillq-share-v2", String(PILOT), String(CORPORATION), JOINED, payload!], 6));

  const days = (count: number) => NOW + count * 24 * 60 * 60 * 1000;
  for (const data of [link.data, OLD_DATA]) {
    expect(await read(data)).toEqual({
      characterId: PILOT,
      name: "Pilot",
      skills: { [GUNNERY]: 4, [SMALL_HYBRID]: 3, 24241: 0 },
      shared: NOW,
      queueCounted: true,
    });
    expect((await read(data, days(1))).skills).toEqual({ [GUNNERY]: 4, [SMALL_HYBRID]: 4, 24241: 0 });
    expect((await read(data, days(6))).skills).toEqual({ [GUNNERY]: 5, [SMALL_HYBRID]: 4, 24241: 0 });
  }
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

test("an older SkillQ link reads", async () => {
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

test("legacy gzip and deflate SkillQ links read without DecompressionStream", async () => {
  vi.stubGlobal("DecompressionStream", undefined);
  try {
    const raw = OLD_DATA.split(".")[0]!;
    const rawBytes = Buffer.from(raw, "base64url");
    const time = SHARED.toString(36);
    const variants = [
      `c1_${gzipSync(raw).toString("base64url")}`,
      `c2d_${deflateSync(rawBytes).toString("base64url")}`,
      `c2g_${gzipSync(rawBytes).toString("base64url")}`,
    ];

    for (const encoded of variants) {
      const signature = await sign([
        "skillq-share-v1",
        String(PILOT),
        String(CORPORATION),
        JOINED,
        encoded,
        "",
        "",
        time,
      ]);
      const shared = await read([encoded, signature, "", "", time].join("."));
      expect(shared.skills).toEqual({ [GUNNERY]: 4, [SMALL_HYBRID]: 3, 24241: 0 });
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

test("refuses links over 30 days old, from the future, changed, or broken", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const link = await write({ characterId: PILOT, skills: { [GUNNERY]: 5 } });
  const day = 24 * 60 * 60 * 1000;

  for (const data of [link.data, OLD_DATA]) {
    await expect(read(data, NOW + 30 * day)).resolves.toBeDefined();
    await expect(read(data, NOW + 31 * day)).rejects.toThrow("more than 30 days old");
    await expect(read(data, NOW - day)).rejects.toThrow("broken");
  }
  await expect(read(link.data.replace(/.{6}$/, "AAAAAA"))).rejects.toThrow("no longer matches Pilot");
  await expect(read(OLD_DATA.replace(/^[^.]+/, "none"))).rejects.toThrow("no longer matches Pilot");
  await expect(read("nonsense")).rejects.toThrow(SkillLinkError);

  esi.characterCorporationHistory.mockResolvedValue([
    { corporation_id: CORPORATION, record_id: 9, start_date: "2026-12-01T00:00:00Z" },
  ]);
  await expect(read(link.data)).rejects.toThrow("may have changed corporation");
});

/** A link of the pilot, with the signature SkillQ would give it. */
async function signed(bytes: Uint8Array): Promise<string> {
  const payload = `4${Buffer.from(bytes).toString("base64url")}`;
  return payload + (await sign(["skillq-share-v2", String(PILOT), String(CORPORATION), JOINED, payload], 6));
}

function snapshotStart(flags: number): SnapshotWriter {
  const writer = new SnapshotWriter();
  writer.uniform(PILOT, 2 ** 32);
  writer.uniform(flags, 128);
  writer.uint("time", SHARED - Date.UTC(2026, 0, 1) / 1000);
  return writer;
}

test("a link that lost its end is found, and refused", async () => {
  const { data } = await write({ characterId: PILOT, skills: { [GUNNERY]: 5, [NAVIGATION]: 3 }, totalSp: 12345678 });
  for (let lost = 1; lost <= 4; lost++) {
    const link = findSkillLink(`https://skillq.net/#${data.slice(0, -lost)}`);
    expect(link?.characterId).toBe(PILOT);
    await expect(read(link!.data)).rejects.toThrow("no longer matches Pilot");
  }
});

test("refuses a link without skills, or with one that is not known yet", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const onlySp = snapshotStart(4);
  onlySp.uint("sp", 5);
  await expect(read(await signed(onlySp.finish()))).rejects.toThrow("does not share skills");

  const newSkill = snapshotStart(1);
  newSkill.uint("skills", SKILLS.length + 1);
  newSkill.symbol("level6", 7, 0);
  for (let i = 1; i < SKILLS.length; i++) newSkill.symbol("level0", 7, 0);
  newSkill.symbol("level0", 7, 6);
  newSkill.small("extraSkills", 0);
  await expect(read(await signed(newSkill.finish()))).rejects.toThrow("does not know yet");
});

test("a link made without the SDE reads the same", async () => {
  const share = { characterId: PILOT, skills: { [GUNNERY]: 4, [SMALL_HYBRID]: 3, [NAVIGATION]: 0 } };
  const { data } = await writeSkillLink(esi as unknown as Esi, share, NOW);
  expect((await read(data)).skills).toEqual(share.skills);
});

test("says when it cannot tell what the queue finished", async () => {
  // Gunnery V, at the time that follows from the attributes, made with other skill data than ours.
  const writer = snapshotStart(1 + 2 + 64);
  for (let i = 0; i < 5; i++) writer.uniform(10, 33);
  writer.uint("skills", 0);
  writer.small("extraSkills", 0);
  writer.small("listLength", SKILLS.length);
  writer.uniform(1, 26);
  writer.uniform(SKILLS.indexOf(GUNNERY), SKILLS.length + 1);
  writer.bit("queueLevel", false);
  writer.uniform(5, 6);
  writer.uniform(0, 4096);
  await expect(read(await signed(writer.finish()))).resolves.toMatchObject({ skills: {}, queueCounted: false });
});

test("says when EVE cannot be asked", async () => {
  const link = await write({ characterId: PILOT, skills: { [GUNNERY]: 5 } });
  esi.character.mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(read(link.data)).rejects.toThrow("Could not check this link with EVE");
  esi.character.mockRejectedValue(new EsiError("/characters/1", 404, "Character not found"));
  await expect(read(link.data)).rejects.toThrow("broken");
});
