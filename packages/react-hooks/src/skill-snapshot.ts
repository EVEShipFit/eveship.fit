// SkillQ's share format 4: everything a link shares, in one range-coded stream with adaptive models. Ported from
// https://github.com/squizzlabs/skillq/blob/main/js/codec.js (MIT, Copyright (c) 2018 cvweiss). The models are
// part of the format: each one's name, size and use has to be the same when writing and reading.

/** What EVEShip.fit shares in a link, and reads from one. */
export interface SkillSnapshot {
  readonly characterId: number;
  /** When the link was made, in seconds since the epoch. */
  readonly time: number;
  readonly totalSp?: number;
  /** Levels by skill type ID. */
  readonly skills: Readonly<Record<number, number>>;
  readonly queue: readonly QueuedSkill[];
}

/** What was read from a link. SkillQ lets people choose what to share, so it may have no skills. */
export interface ReadSnapshot extends Omit<SkillSnapshot, "skills" | "queue"> {
  readonly skills: Readonly<Record<number, number>> | undefined;
  /** Undefined when the link has a queue, but not when it finishes; see `decodeSnapshot`. */
  readonly queue: readonly QueuedSkill[] | undefined;
}

export interface QueuedSkill {
  readonly typeId: number;
  readonly level: number;
  /** Seconds since the epoch; 0 when it has none, like in a paused queue. */
  readonly end: number;
}

/** How fast a skill trains: its rank, and the attributes it trains with. */
export interface SkillTraining {
  readonly rank: number;
  readonly primary: number;
  readonly secondary: number;
}

/** The link has a skill that is not in the list yet. */
export class UnknownSkillError extends Error {}

/** SkillQ shares this many skills of the queue at most. */
export const QUEUE_LIMIT = 25;

const TIME_BASE = Date.UTC(2026, 0, 1) / 1000;
const FLAGS = { skills: 1, queue: 2, totalSp: 4, wallet: 8, attributes: 64 };
/** More skills than EVE will have, so a broken link cannot ask for endless work. */
const MAX_SKILLS = 4096;

/**
 * `skillList` has the type IDs of the skills by the position links store them at; skills that are not in it take more
 * room. `queueStart` is when the first entry of the queue started, in seconds since the epoch; 0 when it is paused.
 */
export function encodeSnapshot(
  { characterId, time, totalSp, skills, queue }: SkillSnapshot,
  skillList: readonly number[],
  queueStart = 0,
): Uint8Array {
  const writer = new SnapshotWriter();
  writer.uniform(characterId, 2 ** 32);
  writer.uniform(
    FLAGS.skills | (queue.length > 0 ? FLAGS.queue : 0) | (totalSp === undefined ? 0 : FLAGS.totalSp),
    128,
  );
  writer.uint("time", Math.max(0, time - TIME_BASE));
  if (totalSp !== undefined) writer.uint("sp", totalSp);

  // 0 for a skill the character does not have, else its level plus 1.
  const stored = skillList.map((typeId) => (skills[typeId] === undefined ? 0 : skills[typeId] + 1));
  const used = stored.findLastIndex((value) => value > 0) + 1;
  writer.uint("skills", used);
  let previousLevel = 6;
  for (const value of stored.slice(0, used)) {
    writer.symbol(`level${previousLevel}`, 7, value);
    previousLevel = value;
  }
  const extra = Object.entries(skills)
    .map(([typeId, level]) => ({ typeId: Number(typeId), level }))
    .filter(({ typeId }) => !skillList.includes(typeId))
    .toSorted((a, b) => a.typeId - b.typeId);
  writer.small("extraSkills", extra.length);
  let previousId = 0;
  for (const { typeId, level } of extra) {
    writer.uint("extraSkill", typeId - previousId);
    writer.uniform(level, 6);
    previousId = typeId;
  }

  if (queue.length > 0) {
    // How much longer the list is. Without the rest of it, the link also reads where the newest skills are not known yet.
    writer.small("listLength", 0);
    const levels = stored.slice(0, used).map((value) => value - 1);
    writeQueue(writer, queue, skillList.slice(0, used), queueStart, time, levels);
  }
  return writer.finish();
}

function writeQueue(
  writer: SnapshotWriter,
  queue: readonly QueuedSkill[],
  skillList: readonly number[],
  start: number,
  time: number,
  levels: (number | undefined)[],
) {
  writer.uniform(queue.length, QUEUE_LIMIT + 1);
  let previous = -1;
  for (const { typeId, level } of queue) {
    const index = skillList.indexOf(typeId);
    const canRepeat = isTrainable(levels, previous);
    if (canRepeat) writer.bit("queueRepeat", index === previous);
    if (!canRepeat || index !== previous) {
      const candidates = trainable(levels, canRepeat ? previous : -1);
      const position = candidates.indexOf(index);
      writer.uniform(position === -1 ? candidates.length : position, candidates.length + 1);
      if (position === -1) {
        writer.uint("queueSkill", typeId);
        writer.uniform(level, 6);
        if (index !== -1) levels[index] = level;
        previous = -1;
        continue;
      }
    }
    const isNext = level === (levels[index] ?? 0) + 1;
    writer.bit("queueLevel", isNext);
    if (!isNext) writer.uniform(level, 6);
    levels[index] = level;
    previous = index;
  }

  writer.bit("queueStarted", start > 0);
  if (start > 0) writer.uint("queueStart", zigZag(time - start));
  let boundary = start;
  for (const { end } of queue) {
    writer.bit("queueEnds", end > 0);
    if (end <= 0) continue;
    writer.bit("queueExact", end === boundary);
    if (end !== boundary) writer.uint("queueCorrection", zigZag(end - boundary));
    boundary = end;
  }
}

/** The character a snapshot is of, without reading the rest. */
export function snapshotCharacterId(bytes: Uint8Array): number {
  return new SnapshotReader(bytes).uniform(2 ** 32);
}

/**
 * Reads what `encodeSnapshot` or SkillQ wrote. SkillQ's links can leave out how long the queue takes when that follows
 * from the character's attributes; without the `training` of its skills, or when that changed since, the queue is unknown. So it is with a skill that is
 * not in the list yet.
 * They can also share jump clones and notes; those come last, and are not read.
 */
export function decodeSnapshot(
  bytes: Uint8Array,
  skillList: readonly number[],
  training: (typeId: number) => SkillTraining | undefined,
): ReadSnapshot {
  const reader = new SnapshotReader(bytes);
  const characterId = reader.uniform(2 ** 32);
  const flags = reader.uniform(128);
  const time = reader.uint("time") + TIME_BASE;
  const attributes = (flags & FLAGS.attributes) === 0 ? undefined : readAttributes(reader);
  const totalSp = (flags & FLAGS.totalSp) === 0 ? undefined : reader.uint("sp");
  if ((flags & FLAGS.wallet) !== 0) reader.uint("balance");

  const skills: Record<number, number> = {};
  const stored: number[] = [];
  const hasSkills = (flags & FLAGS.skills) !== 0;
  if (hasSkills) {
    const used = atMost(reader.uint("skills"), MAX_SKILLS);
    let previousLevel = 6;
    for (let i = 0; i < used; i++) {
      const value = reader.symbol(`level${previousLevel}`, 7);
      stored.push(value);
      previousLevel = value;
      if (value === 0) continue;
      const typeId = skillList[i];
      if (typeId === undefined) throw new UnknownSkillError(`Unknown skill at ${i}`);
      skills[typeId] = value - 1;
    }
    const extra = atMost(reader.small("extraSkills"), MAX_SKILLS);
    let typeId = 0;
    for (let i = 0; i < extra; i++) {
      typeId += reader.uint("extraSkill");
      skills[typeId] = reader.uniform(6);
    }
  }

  let queue: QueuedSkill[] | undefined = [];
  if ((flags & FLAGS.queue) !== 0) {
    // The queue refers to skills by their position in the list as it was when the link was made.
    const listLength = atMost(stored.length + reader.small("listLength"), MAX_SKILLS);
    const levels = Array.from({ length: listLength }, (_, i) => (hasSkills ? (stored[i] ?? 0) - 1 : undefined));
    queue = readQueue(reader, skillList, time, levels, attributes, training);
  }
  return { characterId, time, totalSp, skills: hasSkills ? skills : undefined, queue };
}

/** Charisma, intelligence, memory, perception and willpower. */
function readAttributes(reader: SnapshotReader): number[] {
  return Array.from({ length: 5 }, () => {
    const offset = reader.uniform(33);
    return offset < 32 ? offset + 10 : reader.uniform(256);
  });
}

function readQueue(
  reader: SnapshotReader,
  skillList: readonly number[],
  time: number,
  levels: (number | undefined)[],
  attributes: readonly number[] | undefined,
  training: (typeId: number) => SkillTraining | undefined,
): QueuedSkill[] | undefined {
  const count = reader.uniform(QUEUE_LIMIT + 1);
  const rows: { typeId: number; level: number }[] = [];
  let isKnown = true;
  let previous = -1;
  for (let i = 0; i < count; i++) {
    const canRepeat = isTrainable(levels, previous);
    let index = previous;
    if (!canRepeat || !reader.bit("queueRepeat")) {
      const candidates = trainable(levels, canRepeat ? previous : -1);
      const position = reader.uniform(candidates.length + 1);
      if (position === candidates.length) {
        const typeId = reader.uint("queueSkill");
        const level = reader.uniform(6);
        const known = skillList.indexOf(typeId);
        if (known !== -1 && known < levels.length) levels[known] = level;
        rows.push({ typeId, level });
        previous = -1;
        continue;
      }
      index = candidates[position]!;
    }
    const level = reader.bit("queueLevel") ? (levels[index] ?? 0) + 1 : reader.uniform(6);
    levels[index] = level;
    const typeId = skillList[index];
    if (typeId === undefined) isKnown = false;
    else rows.push({ typeId, level });
    previous = index;
  }

  if (!isKnown) return undefined;

  let durations: number[] | undefined;
  if (attributes !== undefined) {
    durations = predictedDurations(rows, attributes, training, reader.uniform(CHECK_RANGE));
    if (durations === undefined) return undefined;
  }
  let boundary = reader.bit("queueStarted") ? time - unZigZag(reader.uint("queueStart")) : 0;
  return rows.map(({ typeId, level }, i) => {
    let end = 0;
    if (reader.bit("queueEnds")) {
      if (boundary > 0) boundary += durations?.[i] ?? 0;
      if (!reader.bit("queueExact")) boundary += unZigZag(reader.uint("queueCorrection"));
      end = boundary;
    }
    return { typeId, level, end };
  });
}

/** Whether the skill can be trained further; its level is undefined in a link without skills. */
function isTrainable(levels: readonly (number | undefined)[], index: number): boolean {
  return index >= 0 && (levels[index] ?? 0) < 5;
}

/** The positions of the skills the next entry of the queue can be. */
function trainable(levels: readonly (number | undefined)[], except: number): number[] {
  return [...levels.keys()].filter((index) => index !== except && isTrainable(levels, index));
}

const CHECK_RANGE = 4096;
/** The attributes' IDs, in the order links store them. */
const ATTRIBUTE_IDS = [164, 165, 166, 167, 168];
/** The skill points of each level, for a skill of rank 1. */
const LEVEL_SP = [0, 250, 1415, 8000, 45255, 256000];

/** How long each entry trains, in seconds; undefined when that is unknown, or not what the link was made with. */
function predictedDurations(
  rows: readonly { typeId: number; level: number }[],
  attributes: readonly number[],
  training: (typeId: number) => SkillTraining | undefined,
  check: number,
): number[] | undefined {
  const durations: number[] = [];
  let hash = 0x811c9dc5;
  for (const { typeId, level } of rows) {
    const skill = training(typeId);
    if (skill === undefined) return undefined;
    const { rank, primary, secondary } = skill;
    for (const value of [typeId, rank, primary, secondary]) hash = Math.imul(hash ^ value, 0x01000193) >>> 0;
    const perMinute =
      (attributes[ATTRIBUTE_IDS.indexOf(primary)] ?? 0) + (attributes[ATTRIBUTE_IDS.indexOf(secondary)] ?? 0) / 2;
    if (rank <= 0 || perMinute <= 0) return undefined;
    const points = level < 1 ? 0 : Math.ceil(LEVEL_SP[level]! * rank) - Math.ceil(LEVEL_SP[level - 1]! * rank);
    durations.push(Math.round((points / perMinute) * 60));
  }
  return hash % CHECK_RANGE === check ? durations : undefined;
}

function atMost(value: number, limit: number): number {
  if (value > limit) throw new Error(`${value} is more than ${limit}`);
  return value;
}

const zigZag = (value: number) => (value >= 0 ? value * 2 : -value * 2 - 1);
const unZigZag = (value: number) => (value % 2 === 0 ? value / 2 : -(value + 1) / 2);

/** How many bits it takes to write the number. */
function bitLength(value: number): number {
  let length = 0;
  for (let rest = value; rest >= 1; rest = Math.floor(rest / 2)) length++;
  return length;
}

const MAX_BIT_LENGTH = 53;
const FREQUENCY_LIMIT = 1 << 16;
const RANGE_TOP = 1 << 24;

/** How often each symbol came up so far, by the name of what it is for. */
class Models {
  #models = new Map<string, { counts: number[]; total: number }>();

  get(name: string, size: number) {
    let model = this.#models.get(name);
    if (model === undefined) {
      model = { counts: Array.from({ length: size }, () => 1), total: size };
      this.#models.set(name, model);
    }
    return model;
  }

  count(name: string, size: number, symbol: number) {
    const model = this.get(name, size);
    model.counts[symbol]! += 3;
    model.total += 3;
    if (model.total <= FREQUENCY_LIMIT) return;
    model.counts = model.counts.map((count) => (count + 1) >> 1);
    model.total = model.counts.reduce((sum, count) => sum + count, 0);
  }
}

/** A range coder with carry, as in LZMA. */
export class SnapshotWriter {
  #models = new Models();
  #out: number[] = [];
  #low = 0;
  #range = 0xffffffff;
  #cache = 0;
  #cacheSize = 1;

  symbol(name: string, size: number, value: number) {
    const { counts, total } = this.#models.get(name, size);
    const start = counts.slice(0, value).reduce((sum, count) => sum + count, 0);
    this.#encode(start, counts[value]!, total);
    this.#models.count(name, size, value);
  }

  bit(name: string, value: boolean) {
    this.symbol(name, 2, value ? 1 : 0);
  }

  /** A number from 0 up to `count`, each as likely. */
  uniform(value: number, count: number) {
    if (!Number.isInteger(value) || value < 0 || value >= count) throw new Error(`Cannot encode ${value}`);
    if (count <= 1) return;
    if (count <= FREQUENCY_LIMIT) return this.#encode(value, 1, count);
    this.#encode(value % FREQUENCY_LIMIT, 1, FREQUENCY_LIMIT);
    this.uniform(Math.floor(value / FREQUENCY_LIMIT), Math.ceil(count / FREQUENCY_LIMIT));
  }

  /** Any whole number: how many bits it has, and then those below the top one. */
  uint(name: string, value: number) {
    const length = bitLength(value);
    this.symbol(name, MAX_BIT_LENGTH + 1, length);
    this.#lowBits(value, length);
  }

  /** As `uint`, shorter for a number that is nearly always 0. */
  small(name: string, value: number) {
    const length = bitLength(value);
    for (let i = 0; i < length; i++) this.bit(`${name}${i}`, true);
    if (length < MAX_BIT_LENGTH) this.bit(`${name}${length}`, false);
    this.#lowBits(value, length);
  }

  #lowBits(value: number, length: number) {
    if (length > 1) this.uniform(value - 2 ** (length - 1), 2 ** (length - 1));
  }

  #encode(start: number, size: number, total: number) {
    const step = Math.floor(this.#range / total);
    this.#low += step * start;
    this.#range = step * size;
    while (this.#range < RANGE_TOP) {
      this.#range *= 256;
      this.#shiftLow();
    }
  }

  #shiftLow() {
    if (this.#low < 0xff000000 || this.#low > 0xffffffff) {
      const carry = this.#low > 0xffffffff ? 1 : 0;
      this.#out.push((this.#cache + carry) & 0xff);
      for (; this.#cacheSize > 1; this.#cacheSize--) this.#out.push((0xff + carry) & 0xff);
      this.#cacheSize = 0;
      this.#cache = Math.floor(this.#low / RANGE_TOP) & 0xff;
    }
    this.#cacheSize++;
    this.#low = (this.#low % RANGE_TOP) * 256;
  }

  finish(): Uint8Array {
    // Any number in the range reads the same; the one ending in the most zeros is the shortest, as those are left out.
    for (let bits = 32; bits > 0; bits--) {
      const value = Math.ceil(this.#low / 2 ** bits) * 2 ** bits;
      if (value >= this.#low + this.#range) continue;
      this.#low = value;
      break;
    }
    for (let i = 0; i < 5; i++) this.#shiftLow();
    // The first byte is always 0.
    return Uint8Array.from(this.#out.slice(1, this.#out.findLastIndex((byte) => byte !== 0) + 1));
  }
}

class SnapshotReader {
  #models = new Models();
  #bytes: Uint8Array;
  #offset = 0;
  #range = 0xffffffff;
  #code = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
    for (let i = 0; i < 4; i++) this.#code = this.#code * 256 + this.#next();
  }

  symbol(name: string, size: number): number {
    const { counts, total } = this.#models.get(name, size);
    const target = this.#frequency(total);
    let start = 0;
    let symbol = 0;
    while (start + counts[symbol]! <= target) start += counts[symbol++]!;
    this.#decode(start, counts[symbol]!, total);
    this.#models.count(name, size, symbol);
    return symbol;
  }

  bit(name: string): boolean {
    return this.symbol(name, 2) === 1;
  }

  uniform(count: number): number {
    if (count <= 1) return 0;
    if (count > FREQUENCY_LIMIT) {
      const low = this.uniform(FREQUENCY_LIMIT);
      return this.uniform(Math.ceil(count / FREQUENCY_LIMIT)) * FREQUENCY_LIMIT + low;
    }
    const value = this.#frequency(count);
    this.#decode(value, 1, count);
    return value;
  }

  uint(name: string): number {
    return this.#lowBits(this.symbol(name, MAX_BIT_LENGTH + 1));
  }

  small(name: string): number {
    let length = 0;
    while (length < MAX_BIT_LENGTH && this.bit(`${name}${length}`)) length++;
    return this.#lowBits(length);
  }

  #lowBits(length: number): number {
    return length <= 1 ? length : 2 ** (length - 1) + this.uniform(2 ** (length - 1));
  }

  #frequency(total: number): number {
    const value = Math.floor(this.#code / Math.floor(this.#range / total));
    if (value >= total) throw new Error("The link is not a snapshot");
    return value;
  }

  #decode(start: number, size: number, total: number) {
    const step = Math.floor(this.#range / total);
    this.#code -= step * start;
    this.#range = step * size;
    while (this.#range < RANGE_TOP) {
      this.#range *= 256;
      this.#code = this.#code * 256 + this.#next();
    }
  }

  /** Zeros at the end are left out of the link. */
  #next(): number {
    return this.#bytes[this.#offset++] ?? 0;
  }
}
