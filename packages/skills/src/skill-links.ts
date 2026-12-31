import { EsiError, type Esi, type SkillQueueEntry } from "@eveshipfit/esi";
import type { Sde } from "@eveshipfit/sde-loader";

import {
  decodeSnapshot,
  encodeSnapshot,
  QUEUE_LIMIT,
  snapshotCharacterId,
  UnknownSkillError,
  type QueuedSkill,
  type ReadSnapshot,
  type SkillTraining,
} from "./skill-snapshot.js";
import { SKILL_CATEGORY } from "./skills.js";

/**
 * A link to a character's skills, as EVEShip.fit and SkillQ share them: `https://eveship.fit/#skills:<data>` and
 * `https://skillq.net/#<data>`. Links made before December 2026 have the character apart from the data:
 * `https://eveship.fit/#skills:<characterId>/<data>` and `https://skillq.net/share/<characterId>#<data>`.
 */
export interface SkillLink {
  readonly characterId: number;
  /**
   * SkillQ's share data: a 4, the snapshot and a signature. In older links the skills, a signature, the skill points,
   * the wallet and when it was shared, joined by dots.
   */
  readonly data: string;
}

/** The skills a link shares. */
export interface SharedSkills {
  readonly characterId: number;
  readonly name: string;
  /** Levels by skill type ID, with what the skill queue finished since. */
  readonly skills: Record<number, number>;
  /** When the link was made, in milliseconds since the epoch. */
  readonly shared: number;
  /** False when the link has a skill queue, but what it finished since cannot be told. */
  readonly queueCounted: boolean;
}

/** What a link shares from a character logged in through EVE's login. */
export interface SkillsToShare {
  readonly characterId: number;
  /** Levels by skill type ID. */
  readonly skills: Readonly<Record<number, number>>;
  readonly queue?: readonly SkillQueueEntry[];
  readonly totalSp?: number;
}

/** Why a skill link cannot be used; the message says so to the user. */
export class SkillLinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SkillLinkError";
  }
}

/** SkillQ refuses links older than this. */
export const SKILL_LINK_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** How far ahead of this clock a link may say it was made. */
const CLOCK_SKEW_MS = 10 * 60 * 1000;
const PREFIX = "#skills:";
const SKILLQ = "https://skillq.net/";
/** What the data of a link starts with, unless it is an older one. */
const SNAPSHOT_MARKER = "4";
const SNAPSHOT_SIGNATURE_LENGTH = 6;
const NO_SKILLS = "none";
const BROKEN = "This link is broken. Ask for a new one.";

/** The skill link in a URL or pasted text, of EVEShip.fit or SkillQ; undefined when it holds none. */
export function findSkillLink(text: string): SkillLink | undefined {
  const trimmed = text.trim();
  if (/\s/.test(trimmed)) return undefined;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (url.hash.startsWith(PREFIX)) {
    const data = url.hash.slice(PREFIX.length);
    const match = /^(\d+)\/(.+)$/.exec(data);
    return match === null ? snapshotLink(data) : { characterId: Number(match[1]), data: match[2]! };
  }
  if (url.hostname !== "skillq.net" && url.hostname !== "www.skillq.net") return undefined;
  const parts = url.pathname.split("/").filter(Boolean);
  // SkillQ's first links with a snapshot were on /s.
  if (parts.length === 0 || (parts.length === 1 && parts[0] === "s")) return snapshotLink(url.hash.slice(1));
  if (parts[0] !== "share" || !/^\d+$/.test(parts[1] ?? "")) return undefined;
  // SkillQ's links had the data in the path before they had it in the hash.
  const data = parts.length === 2 ? url.hash.slice(1) : parts.slice(2).join("/");
  return data === "" ? undefined : { characterId: Number(parts[1]), data };
}

function isSnapshot(data: string): boolean {
  return new RegExp(`^${SNAPSHOT_MARKER}[\\w-]{8,}$`).test(data);
}

/** The part of the data the signature covers, and the signature. */
function splitSnapshot(data: string) {
  const payload = data.slice(0, -SNAPSHOT_SIGNATURE_LENGTH);
  return { payload, signature: data.slice(-SNAPSHOT_SIGNATURE_LENGTH) };
}

function snapshotLink(data: string): SkillLink | undefined {
  if (!isSnapshot(data)) return undefined;
  try {
    // The start is enough, so a link that lost its end is still found, and `readSkillLink` says what is wrong.
    const start = splitSnapshot(data).payload.slice(SNAPSHOT_MARKER.length).slice(0, 16);
    return { characterId: snapshotCharacterId(fromBase64Url(start)), data };
  } catch {
    return undefined;
  }
}

/** The link on EVEShip.fit; `base` is the site's address. */
export function skillLinkUrl({ characterId, data }: SkillLink, base: string): string {
  return `${new URL("/", base).href}${PREFIX}${isSnapshot(data) ? data : `${characterId}/${data}`}`;
}

/** The same link on SkillQ. */
export function skillqUrl({ characterId, data }: SkillLink): string {
  return isSnapshot(data) ? `${SKILLQ}#${data}` : `${SKILLQ}share/${characterId}#${data}`;
}

/**
 * Reads the skills a link shares, after checking with ESI that its signature still holds; throws a `SkillLinkError` when
 * it cannot be used. Only links from before December 2026 can be read without the `sde`.
 */
export async function readSkillLink(esi: Esi, link: SkillLink, now = Date.now(), sde?: Sde): Promise<SharedSkills> {
  return isSnapshot(link.data) ? readSnapshot(esi, link, now, sde) : readOldLink(esi, link, now);
}

async function readSnapshot(
  esi: Esi,
  { characterId, data }: SkillLink,
  now: number,
  sde: Sde | undefined,
): Promise<SharedSkills> {
  const { payload, signature } = splitSnapshot(data);
  // First, as a damaged link can read as anything.
  const name = await checkSignature(esi, characterId, signature, (character) => snapshotSignature(character, payload));

  let snapshot: ReadSnapshot;
  try {
    const bytes = fromBase64Url(payload.slice(SNAPSHOT_MARKER.length));
    snapshot = decodeSnapshot(bytes, skillListOf(sde), (typeId) => trainingOf(sde, typeId));
  } catch (error) {
    console.error(error);
    if (error instanceof UnknownSkillError) {
      throw new SkillLinkError("This link has a skill EVEShip.fit does not know yet.");
    }
    throw new SkillLinkError(BROKEN);
  }
  const { skills, queue } = snapshot;
  const shared = snapshot.time * 1000;
  checkAge(shared, now);
  if (skills === undefined) throw new SkillLinkError("This link does not share skills. Ask for a new one.");
  return {
    characterId,
    name,
    skills: withFinished(skills, queue ?? [], now),
    shared,
    queueCounted: queue !== undefined,
  };
}

/** Reads a link from before December 2026. */
async function readOldLink(esi: Esi, { characterId, data }: SkillLink, now: number): Promise<SharedSkills> {
  const segments = data.split(".");
  // Links can also share jump clones and notes; EVEShip.fit has no use for those, but the signature covers them.
  const notes = segments.length >= 7 ? segments.pop()! : "";
  const clones = segments.length >= 6 ? segments.pop()! : "";
  if (segments.length < 5) throw new SkillLinkError(BROKEN);
  const [time, wallet, totalSp, signature] = [segments.pop()!, segments.pop()!, segments.pop()!, segments.pop()!];
  const encodedSkills = segments.join(".");
  const extra = [...(clones !== "" || notes !== "" ? [clones] : []), ...(notes !== "" ? [notes] : [])];

  const shared = parseInt(time, 36) * 1000;
  checkAge(shared, now);
  const name = await checkSignature(esi, characterId, signature, (character) =>
    signatureOf(["skillq-share-v1", ...character, encodedSkills, totalSp, wallet, time, ...extra], 16),
  );

  let records: SkillRecord[];
  try {
    records = await decodeSkills(encodedSkills);
  } catch (error) {
    console.error(error);
    throw new SkillLinkError(BROKEN);
  }
  return { characterId, name, skills: levelsOf(records, now), shared, queueCounted: true };
}

function checkAge(shared: number, now: number) {
  if (!(shared > 0) || shared > now + CLOCK_SKEW_MS) throw new SkillLinkError(BROKEN);
  if (now - shared > SKILL_LINK_MAX_AGE_MS) {
    throw new SkillLinkError("This link is more than 30 days old. Ask for a new one.");
  }
}

/** Throws unless the link's signature is the one of the character as it is now; gives the character's name. */
async function checkSignature(
  esi: Esi,
  characterId: number,
  signature: string,
  sign: (character: string[]) => Promise<string>,
): Promise<string> {
  const { name, signed } = await corporationOf(esi, characterId);
  if ((await sign(signed)) !== signature) {
    throw new SkillLinkError(
      `This link no longer matches ${name}. They may have changed corporation since sharing it. Ask for a new one.`,
    );
  }
  return name;
}

/**
 * A link to the character's skills and skill queue, as they are `now`; SkillQ shows it too. The link is a lot longer
 * without the `sde`.
 */
export async function writeSkillLink(esi: Esi, share: SkillsToShare, now = Date.now(), sde?: Sde): Promise<SkillLink> {
  const { characterId, skills, totalSp } = share;
  const { signed } = await corporationOf(esi, characterId);
  const { start, queue } = pendingQueue(share.queue ?? [], now);
  const bytes = encodeSnapshot(
    {
      characterId,
      time: Math.floor(now / 1000),
      totalSp: totalSp === undefined ? undefined : Math.max(0, Math.floor(totalSp)),
      skills,
      queue,
    },
    skillListOf(sde),
    start,
  );
  const payload = `${SNAPSHOT_MARKER}${toBase64Url(bytes)}`;
  return { characterId, data: `${payload}${await snapshotSignature(signed, payload)}` };
}

function snapshotSignature(character: readonly string[], payload: string): Promise<string> {
  return signatureOf(["skillq-share-v2", ...character, payload], SNAPSHOT_SIGNATURE_LENGTH);
}

/**
 * The skills in the order links store their levels. SkillQ has a list for this that only grows at the end:
 * https://github.com/squizzlabs/skillq/blob/main/js/share-skill-index.js. New skills have the highest IDs, so that list
 * is every published skill by ID.
 */
export function skillListOf(sde: Sde | undefined): number[] {
  const skills = sde?.typesInCategory(SKILL_CATEGORY) ?? [];
  return skills
    .filter((skill) => skill.published)
    .map((skill) => skill.id)
    .toSorted((a, b) => a - b);
}

function trainingOf(sde: Sde | undefined, typeId: number): SkillTraining | undefined {
  const attributes = sde?.type(typeId)?.attributes;
  const valueOf = (name: string) => attributes?.get(sde?.attributeId(name) ?? 0);
  const [rank, primary, secondary] = [
    valueOf("skillTimeConstant"),
    valueOf("primaryAttribute"),
    valueOf("secondaryAttribute"),
  ];
  if (rank === undefined || primary === undefined || secondary === undefined) return undefined;
  return { rank, primary, secondary };
}

/** The character's name, and what the signature covers of it: its ID, its corporation and when it joined that. */
async function corporationOf(esi: Esi, characterId: number) {
  try {
    const [character, history] = await Promise.all([
      esi.character(characterId),
      esi.characterCorporationHistory(characterId),
    ]);
    const joined = history
      .filter((entry) => entry.corporation_id === character.corporation_id)
      .toSorted(
        (a, b) => Date.parse(b.start_date) - Date.parse(a.start_date) || b.record_id - a.record_id,
      )[0]?.start_date;
    if (joined === undefined) throw new Error(`No corporation history for ${characterId}`);
    return { name: character.name, signed: [String(characterId), String(character.corporation_id), joined] };
  } catch (error) {
    console.error(error);
    if (error instanceof EsiError && error.status === 404) throw new SkillLinkError(BROKEN);
    throw new SkillLinkError("Could not check this link with EVE. Please try again.");
  }
}

async function signatureOf(parts: readonly string[], length: number): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return toBase64Url(new Uint8Array(digest)).slice(0, length);
}

/** A skill at a level; with a training time, an entry of the skill queue instead. */
interface SkillRecord {
  type_id: number;
  level: number;
  /** Seconds since the epoch. */
  training_start?: number;
  /** For the first entry, seconds after its start; for the others, seconds after the entry before it ends. */
  training_end?: number;
}

/** The levels, with the queue entries finished by `now` counted in, as SkillQ shows them. */
function withFinished(
  skills: Readonly<Record<number, number>>,
  queue: readonly QueuedSkill[],
  now: number,
): Record<number, number> {
  const levels = { ...skills };
  for (const { typeId, level, end } of queue) {
    if (level > 0 && end > 0 && end * 1000 <= now) levels[typeId] = Math.max(levels[typeId] ?? 0, level);
  }
  return levels;
}

function levelsOf(records: readonly SkillRecord[], now: number): Record<number, number> {
  const levels: Record<number, number> = {};
  const queue: SkillRecord[] = [];
  for (const record of records) {
    if (record.training_start !== undefined || record.training_end !== undefined) queue.push(record);
    else levels[record.type_id] = Math.max(levels[record.type_id] ?? 0, record.level);
  }
  return withFinished(levels, queueTimes(queue), now);
}

/** The queue with when each entry ends; 0 when it has no end, like in a paused queue. */
function queueTimes(queue: readonly SkillRecord[]): QueuedSkill[] {
  const firstStart = queue[0]?.training_start ?? 0;
  const firstEnd = queue[0]?.training_end ?? 0;
  if (!(firstStart > 1_000_000_000 && firstEnd < firstStart)) {
    return queue.map(({ type_id, level, training_end }) => ({ typeId: type_id, level, end: training_end ?? 0 }));
  }
  let previous = firstStart;
  return queue.map(({ type_id, level, training_end }) => {
    previous += Math.max(0, training_end ?? 0);
    return { typeId: type_id, level, end: previous };
  });
}

/**
 * The queue entries not finished by `now`, and when the first one started, in seconds since the epoch. A paused queue
 * has no times; it is shared without them, as never finishing.
 */
function pendingQueue(entries: readonly SkillQueueEntry[], now: number): { start: number; queue: QueuedSkill[] } {
  const pending = entries
    .filter((entry) => entry.finish_date === undefined || Date.parse(entry.finish_date) > now)
    .toSorted((a, b) => a.queue_position - b.queue_position)
    .slice(0, QUEUE_LIMIT);
  const start = secondsOf(pending[0]?.start_date);
  if (!(start > 0)) return { start: 0, queue: pending.map((entry) => queuedSkill(entry, 0)) };
  const queue: QueuedSkill[] = [];
  let previous = start;
  for (const entry of pending) {
    const end = secondsOf(entry.finish_date);
    // Past an entry without a time, when the rest finishes is anyone's guess.
    if (!(end >= previous)) break;
    queue.push(queuedSkill(entry, end));
    previous = end;
  }
  return { start, queue };
}

function queuedSkill(entry: SkillQueueEntry, end: number): QueuedSkill {
  return { typeId: entry.skill_id, level: Math.max(0, Math.min(5, entry.finished_level)), end };
}

/** In seconds since the epoch. */
function secondsOf(date: string | undefined): number {
  return date === undefined ? NaN : Math.floor(Date.parse(date) / 1000);
}

// The skills in older links: a version, then the records' type IDs as deltas, their levels in 3 bits each, and the queue's
// timings; base64url, and maybe deflated or gzipped. See https://github.com/squizzlabs/skillq/blob/main/js/codec.js.

async function decodeSkills(encoded: string): Promise<SkillRecord[]> {
  if (encoded === "" || encoded === NO_SKILLS) return [];
  if (encoded.startsWith("c1_")) {
    return decodeRecords(new TextDecoder().decode(await decompress(fromBase64Url(encoded.slice(3)), "gzip")));
  }
  if (encoded.startsWith("c2d_"))
    return decodeRecords(toBase64Url(await decompress(fromBase64Url(encoded.slice(4)), "deflate")));
  if (encoded.startsWith("c2g_"))
    return decodeRecords(toBase64Url(await decompress(fromBase64Url(encoded.slice(4)), "gzip")));
  return decodeRecords(encoded);
}

async function decompress(bytes: Uint8Array, format: "deflate" | "gzip"): Promise<Uint8Array> {
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function decodeRecords(encoded: string): SkillRecord[] {
  const reader = new Reader(fromBase64Url(encoded));
  const version = reader.varUint();
  const records =
    version === 3 ? decodeV3(reader) : version === 1 || version === 2 ? decodeV1(reader, version) : undefined;
  if (records === undefined) throw new Error(`Unknown skill format ${version}`);
  if (!reader.done) throw new Error("Trailing bytes after the skills");
  return records;
}

function decodeV1(reader: Reader, version: 1 | 2): SkillRecord[] {
  const count = reader.varUint();
  const records: SkillRecord[] = [];
  let previous = 0;
  for (let i = 0; i < count; i++) {
    previous += version === 1 ? reader.varUint() : unZigZag(reader.varUint());
    const typeId = previous;
    const flags = reader.byte();
    const record: SkillRecord = { type_id: typeId, level: flags & 0x07 };
    if (flags & 0x08) record.training_start = reader.varUint();
    if (flags & 0x10) record.training_end = reader.varUint();
    records.push(record);
  }
  return records;
}

function decodeV3(reader: Reader): SkillRecord[] {
  const timedCount = reader.byte();
  const count = reader.varUint();
  if (timedCount > count) throw new Error("More queue entries than skills");
  const records: SkillRecord[] = [];
  let previous = 0;
  for (let i = 0; i < count; i++) {
    previous += unZigZag(reader.varUint());
    records.push({ type_id: previous, level: 0 });
  }
  for (const record of records) record.level = reader.bits(3);
  reader.alignBits();
  const hasStart = records.slice(0, timedCount).map(() => reader.bits(1) === 1);
  reader.alignBits();
  let previousStart = 0;
  for (let i = 0; i < timedCount; i++) {
    if (hasStart[i]) {
      previousStart += reader.varUint();
      records[i]!.training_start = previousStart;
    }
    records[i]!.training_end = reader.varUint();
  }
  return records;
}

const unZigZag = (value: number) => (value % 2 === 0 ? value / 2 : -(value + 1) / 2);

class Reader {
  #offset = 0;
  #buffer = 0;
  #count = 0;
  constructor(readonly bytes: Uint8Array) {}

  get done() {
    return this.#offset === this.bytes.length;
  }

  byte(): number {
    if (this.#offset >= this.bytes.length) throw new Error("The skills end too soon");
    return this.bytes[this.#offset++]!;
  }

  varUint(): number {
    let result = 0;
    for (let shift = 0; ; shift += 7) {
      if (shift > 49) throw new Error("A number in the skills is too large");
      const byte = this.byte();
      result += (byte & 0x7f) * 2 ** shift;
      if ((byte & 0x80) === 0) return result;
    }
  }

  bits(bits: number): number {
    while (this.#count < bits) {
      this.#buffer |= this.byte() << this.#count;
      this.#count += 8;
    }
    const value = this.#buffer & ((1 << bits) - 1);
    this.#buffer >>= bits;
    this.#count -= bits;
    return value;
  }

  /** Drops what is left of the byte the bits were read from. */
  alignBits() {
    this.#buffer = 0;
    this.#count = 0;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const base64 = text
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(text.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}
