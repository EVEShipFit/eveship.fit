import type { Sde, SdeType } from "@eveshipfit/sde-loader";

import { Category } from "./ids.js";
import { baseValue } from "./rules/attributes.js";
import type { Character, Fit } from "./types.js";

/** A character with every published skill at `level`. */
export function allSkills(sde: Sde, level: number): Character {
  const skills: Record<number, number> = {};
  for (const type of sde.typesInCategory(Category.Skill)) {
    if (type.published) skills[type.id] = level;
  }
  return { skills };
}

/** What `parseSkillList` read. */
export interface SkillList {
  /** Levels by skill type ID. */
  readonly skills: Record<number, number>;
  /** The lines with a level whose skill is not known. */
  readonly unknown: readonly string[];
}

const LEVELS: Record<string, number> = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, i: 1, ii: 2, iii: 3, iv: 4, v: 5 };
const SKILL_LINE = /^(.+?)(?:\s*[:=\t]\s*|\s+)(?:level\s*)?(0|1|2|3|4|5|i|ii|iii|iv|v)(?:\s*\/\s*5)?$/i;

/**
 * The skills in a list with a skill and its level on each line, like `Gunnery 5`, `Gunnery: V` or `Gunnery\tLevel 5`.
 * Lines without a level, like headings, are skipped; text in brackets at the end of a line is left out.
 */
export function parseSkillList(sde: Sde, text: string): SkillList {
  // Unpublished skills, like Polaris, can be trained too; when names clash, the published one wins.
  const byName = new Map<string, SdeType>();
  for (const type of sde.typesInCategory(Category.Skill)) {
    const name = type.name.toLowerCase();
    const existing = byName.get(name);
    if (existing === undefined || (!existing.published && type.published)) byName.set(name, type);
  }

  const skills: Record<number, number> = {};
  const unknown: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s*[([][^)\]]*[)\]]\s*$/, "").trim();
    const match = SKILL_LINE.exec(line);
    if (match === null) continue;
    const skillId = byName.get(match[1]!.trim().toLowerCase())?.id;
    if (skillId === undefined) {
      unknown.push(raw.trim());
      continue;
    }
    skills[skillId] = Math.max(skills[skillId] ?? 0, LEVELS[match[2]!.toLowerCase()]!);
  }
  return { skills, unknown };
}

/** A skill trained below the level something asks of it. */
export interface MissingSkill {
  readonly type_id: number;
  readonly required: number;
  readonly level: number;
}

const requiredSkills = [
  ["requiredSkill1", "requiredSkill1Level"],
  ["requiredSkill2", "requiredSkill2Level"],
  ["requiredSkill3", "requiredSkill3Level"],
  ["requiredSkill4", "requiredSkill4Level"],
  ["requiredSkill5", "requiredSkill5Level"],
  ["requiredSkill6", "requiredSkill6Level"],
] as const;

/** The skills, and the skills those need, that `character` lacks to use `typeIds`. */
export function missingSkills(sde: Sde, character: Character, typeIds: Iterable<number>): MissingSkill[] {
  const wanted = new Map<number, number>();
  const note = (type: SdeType | undefined) => {
    if (type === undefined) return;
    for (const [skill, level] of requiredSkills) {
      const skillId = baseValue(sde, type, skill);
      if (skillId === undefined) continue;
      wanted.set(skillId, Math.max(wanted.get(skillId) ?? 0, baseValue(sde, type, level) ?? 0));
    }
  };

  for (const typeId of typeIds) note(sde.type(typeId));
  // A Map visits what is added while it is walked, and each key once.
  for (const skillId of wanted.keys()) note(sde.type(skillId));

  const missing: MissingSkill[] = [];
  for (const [skillId, required] of wanted) {
    const level = trainedLevel(character, skillId);
    if (level < required) missing.push({ type_id: skillId, required, level });
  }
  return missing;
}

/** The types of a fit that need skills: its ship, and every item and charge outside the cargo. */
export function typesInUse(fit: Fit): number[] {
  const types = [fit.ship.type_id];
  for (const item of fit.items) {
    if (item.slot.type === "cargo") continue;
    types.push(item.type_id);
    if (item.charge !== undefined) types.push(item.charge.type_id);
  }
  return types;
}

function trainedLevel({ skills }: Character, skillId: number): number {
  return (skills instanceof Map ? skills.get(skillId) : skills?.[skillId]) ?? 0;
}
