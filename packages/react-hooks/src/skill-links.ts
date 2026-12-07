import { EsiError, type Esi, type SkillQueueEntry } from "@eveshipfit/esi";

/**
 * A link to a character's skills, as EVEShip.fit and SkillQ share them:
 * `https://eveship.fit/#skills:<characterId>/<data>` and `https://skillq.net/share/<characterId>#<data>`.
 */
export interface SkillLink {
  readonly characterId: number;
  /** SkillQ's share data: the skills, a signature, the skill points, the wallet and when it was shared, joined by dots. */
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
const SKILLQ = "https://skillq.net/share/";
const SIGNATURE_VERSION = "skillq-share-v1";
const NO_SKILLS = "none";
/** SkillQ shares this many skills of the queue at most. */
const QUEUE_LIMIT = 25;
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
    const match = /^(\d+)\/(.+)$/.exec(url.hash.slice(PREFIX.length));
    return match === null ? undefined : { characterId: Number(match[1]), data: match[2]! };
  }
  if (url.hostname !== "skillq.net" && url.hostname !== "www.skillq.net") return undefined;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] !== "share" || !/^\d+$/.test(parts[1] ?? "")) return undefined;
  // SkillQ's links had the data in the path before they had it in the hash.
  const data = parts.length === 2 ? url.hash.slice(1) : parts.slice(2).join("/");
  return data === "" ? undefined : { characterId: Number(parts[1]), data };
}

/** The link on EVEShip.fit; `base` is the site's address. */
export function skillLinkUrl(link: SkillLink, base: string): string {
  return `${new URL("/", base).href}${PREFIX}${link.characterId}/${link.data}`;
}

/** The same link on SkillQ. */
export function skillqUrl(link: SkillLink): string {
  return `${SKILLQ}${link.characterId}#${link.data}`;
}

/** Reads the skills a link shares, after checking with ESI that its signature still holds; throws a `SkillLinkError` when it cannot be used. */
export async function readSkillLink(esi: Esi, link: SkillLink, now = Date.now()): Promise<SharedSkills> {
  const segments = link.data.split(".");
  // Links can also share jump clones and notes; EVEShip.fit has no use for those, but the signature covers them.
  const notes = segments.length >= 7 ? segments.pop()! : "";
  const clones = segments.length >= 6 ? segments.pop()! : "";
  if (segments.length < 5) throw new SkillLinkError(BROKEN);
  const [time, wallet, totalSp, signature] = [segments.pop()!, segments.pop()!, segments.pop()!, segments.pop()!];
  const encodedSkills = segments.join(".");
  const extra = [...(clones !== "" || notes !== "" ? [clones] : []), ...(notes !== "" ? [notes] : [])];

  const shared = parseInt(time, 36) * 1000;
  if (!(shared > 0) || shared > now + CLOCK_SKEW_MS) throw new SkillLinkError(BROKEN);
  if (now - shared > SKILL_LINK_MAX_AGE_MS) {
    throw new SkillLinkError("This link is more than 30 days old. Ask for a new one.");
  }

  const { name, corporationId, joined } = await corporationOf(esi, link.characterId);
  const expected = await signatureOf([
    SIGNATURE_VERSION,
    String(link.characterId),
    String(corporationId),
    joined,
    encodedSkills,
    totalSp,
    wallet,
    time,
    ...extra,
  ]);
  if (expected !== signature) {
    throw new SkillLinkError(
      `This link no longer matches ${name}. They may have changed corporation since sharing it. Ask for a new one.`,
    );
  }

  let records: SkillRecord[];
  try {
    records = await decodeSkills(encodedSkills);
  } catch (error) {
    console.error(error);
    throw new SkillLinkError(BROKEN);
  }
  return { characterId: link.characterId, name, skills: levelsOf(records, now), shared };
}

/** A link to the character's skills and skill queue, as they are `now`; SkillQ shows it too. */
export async function writeSkillLink(esi: Esi, share: SkillsToShare, now = Date.now()): Promise<SkillLink> {
  const { corporationId, joined } = await corporationOf(esi, share.characterId);
  const records: SkillRecord[] = [
    ...queueRecords(share.queue ?? [], now),
    ...Object.entries(share.skills).map(([typeId, level]) => ({ type_id: Number(typeId), level })),
  ];
  const encodedSkills = records.length === 0 ? NO_SKILLS : await encodeSkills(records);
  const totalSp = share.totalSp === undefined ? "" : Math.max(0, Math.floor(share.totalSp)).toString(36);
  const time = Math.floor(now / 1000).toString(36);
  const signature = await signatureOf([
    SIGNATURE_VERSION,
    String(share.characterId),
    String(corporationId),
    joined,
    encodedSkills,
    totalSp,
    "",
    time,
  ]);
  return { characterId: share.characterId, data: [encodedSkills, signature, totalSp, "", time].join(".") };
}

/** The character's name, its corporation and when it joined that, which the signature covers. */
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
    return { name: character.name, corporationId: character.corporation_id, joined };
  } catch (error) {
    console.error(error);
    if (error instanceof EsiError && error.status === 404) throw new SkillLinkError(BROKEN);
    throw new SkillLinkError("Could not check this link with EVE. Please try again.");
  }
}

async function signatureOf(parts: readonly string[]): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return toBase64Url(new Uint8Array(digest)).slice(0, 16);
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
function levelsOf(records: readonly SkillRecord[], now: number): Record<number, number> {
  const levels: Record<number, number> = {};
  const raise = (typeId: number, level: number) => {
    levels[typeId] = Math.max(levels[typeId] ?? 0, level);
  };
  const queue: SkillRecord[] = [];
  for (const record of records) {
    if (record.training_start === undefined && record.training_end === undefined) raise(record.type_id, record.level);
    else queue.push(record);
  }
  for (const { type_id, level, end } of queueTimes(queue)) {
    if (level > 0 && end > 0 && end * 1000 <= now) raise(type_id, level);
  }
  return levels;
}

/** The end of each queue entry in seconds since the epoch; 0 when it has none, like in a paused queue. */
function queueTimes(queue: readonly SkillRecord[]): { type_id: number; level: number; end: number }[] {
  const firstStart = queue[0]?.training_start ?? 0;
  const firstEnd = queue[0]?.training_end ?? 0;
  if (!(firstStart > 1_000_000_000 && firstEnd < firstStart)) {
    return queue.map(({ type_id, level, training_end }) => ({ type_id, level, end: training_end ?? 0 }));
  }
  let previous = firstStart;
  return queue.map(({ type_id, level, training_end }) => {
    previous += Math.max(0, training_end ?? 0);
    return { type_id, level, end: previous };
  });
}

/**
 * The queue entries not finished by `now`, in SkillQ's compact timing: the first entry's start, then how long each
 * entry takes after the one before. A paused queue has no times; it is shared without them, as never finishing.
 */
function queueRecords(queue: readonly SkillQueueEntry[], now: number): SkillRecord[] {
  const pending = queue
    .filter((entry) => entry.finish_date === undefined || Date.parse(entry.finish_date) > now)
    .toSorted((a, b) => a.queue_position - b.queue_position)
    .slice(0, QUEUE_LIMIT);
  const level = (entry: SkillQueueEntry) => Math.max(0, Math.min(5, entry.finished_level));
  const timeOf = (date: string | undefined) => (date === undefined ? NaN : Math.floor(Date.parse(date) / 1000));

  const start = timeOf(pending[0]?.start_date);
  if (!(start > 0)) return pending.map((entry) => ({ type_id: entry.skill_id, level: level(entry), training_end: 0 }));
  const records: SkillRecord[] = [];
  let previous = start;
  for (const entry of pending) {
    const end = timeOf(entry.finish_date);
    // Times can only grow; past an entry without one, the rest cannot be told apart from finished.
    if (!(end >= previous)) break;
    records.push({
      type_id: entry.skill_id,
      level: level(entry),
      ...(records.length === 0 && { training_start: start }),
      training_end: end - previous,
    });
    previous = end;
  }
  return records;
}

// SkillQ's skill format: a version, then the records' type IDs as deltas, their levels in 3 bits each, and the queue's
// timings; base64url, and maybe deflated or gzipped. See https://github.com/squizzlabs/skillq/blob/main/js/codec.js.

async function decodeSkills(encoded: string): Promise<SkillRecord[]> {
  if (encoded === "" || encoded === NO_SKILLS) return [];
  if (encoded.startsWith("c1_")) {
    return decodeRecords(new TextDecoder().decode(await transform(fromBase64Url(encoded.slice(3)), "gzip", false)));
  }
  if (encoded.startsWith("c2d_"))
    return decodeRecords(toBase64Url(await transform(fromBase64Url(encoded.slice(4)), "deflate", false)));
  if (encoded.startsWith("c2g_"))
    return decodeRecords(toBase64Url(await transform(fromBase64Url(encoded.slice(4)), "gzip", false)));
  return decodeRecords(encoded);
}

/** The shortest of the plain and the deflated encoding. */
async function encodeSkills(records: readonly SkillRecord[]): Promise<string> {
  const timed = records.filter((record) => record.training_start !== undefined || record.training_end !== undefined);
  const untimed = records.filter((record) => record.training_start === undefined && record.training_end === undefined);
  const plain = encodeRecords([...timed, ...untimed.toSorted((a, b) => a.type_id - b.type_id)]);
  if (typeof CompressionStream === "undefined") return plain;
  const deflated = `c2d_${toBase64Url(await transform(fromBase64Url(plain), "deflate", true))}`;
  return deflated.length < plain.length ? deflated : plain;
}

async function transform(bytes: Uint8Array, format: "deflate" | "gzip", compress: boolean): Promise<Uint8Array> {
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(compress ? new CompressionStream(format) : new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function encodeRecords(records: readonly SkillRecord[]): string {
  const timed = records.filter((record) => record.training_start !== undefined || record.training_end !== undefined);
  if (timed.length > 255) throw new Error("Too many queue entries");
  const sorted = [...timed, ...records.filter((record) => !timed.includes(record))];
  const out: number[] = [];
  writeVarUint(out, 3);
  out.push(timed.length);
  writeVarUint(out, sorted.length);
  let previous = 0;
  for (const record of sorted) {
    writeVarUint(out, zigZag(record.type_id - previous));
    previous = record.type_id;
  }
  const bits = new BitWriter(out);
  for (const record of sorted) bits.write(record.level & 0x07, 3);
  bits.flush();
  for (const record of timed) bits.write(record.training_start === undefined ? 0 : 1, 1);
  bits.flush();
  let previousStart = 0;
  for (const record of timed) {
    if (record.training_start !== undefined) {
      writeVarUint(out, record.training_start - previousStart);
      previousStart = record.training_start;
    }
    writeVarUint(out, record.training_end ?? 0);
  }
  return toBase64Url(Uint8Array.from(out));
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

function writeVarUint(out: number[], value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Cannot encode ${value}`);
  while (value >= 0x80) {
    out.push((value & 0x7f) | 0x80);
    value = Math.floor(value / 128);
  }
  out.push(value);
}

const zigZag = (value: number) => (value >= 0 ? value * 2 : -value * 2 - 1);
const unZigZag = (value: number) => (value % 2 === 0 ? value / 2 : -(value + 1) / 2);

class BitWriter {
  #buffer = 0;
  #count = 0;
  constructor(readonly out: number[]) {}

  write(value: number, bits: number) {
    this.#buffer |= value << this.#count;
    this.#count += bits;
    while (this.#count >= 8) {
      this.out.push(this.#buffer & 0xff);
      this.#buffer >>= 8;
      this.#count -= 8;
    }
  }

  flush() {
    if (this.#count > 0) this.out.push(this.#buffer & 0xff);
    this.#buffer = 0;
    this.#count = 0;
  }
}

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
