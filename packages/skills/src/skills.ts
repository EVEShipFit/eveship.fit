import type { Sde, SdeType } from "@eveshipfit/sde-loader";

/** The SDE category ID for skills; CCP does not renumber this. */
export const SKILL_CATEGORY = 16;

/** Trained skill levels by skill type ID. */
export type SkillLevels = ReadonlyMap<number, number> | Readonly<Record<number, number>>;

/** A character with every published skill at `level`. */
export function allSkills(sde: Sde, level: number): { skills: Record<number, number> } {
  const skills: Record<number, number> = {};
  for (const type of sde.typesInCategory(SKILL_CATEGORY)) {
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
  for (const type of sde.typesInCategory(SKILL_CATEGORY)) {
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
export function missingSkills(
  sde: Sde,
  character: { readonly skills?: SkillLevels },
  typeIds: Iterable<number>,
): MissingSkill[] {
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

function baseValue(sde: Sde, type: SdeType, name: string): number | undefined {
  const id = sde.attributeId(name);
  return id === undefined ? undefined : type.attributes.get(id);
}

function trainedLevel({ skills }: { readonly skills?: SkillLevels }, skillId: number): number {
  return (
    (skills instanceof Map
      ? skills.get(skillId)
      : (skills as Readonly<Record<number, number>> | undefined)?.[skillId]) ?? 0
  );
}
