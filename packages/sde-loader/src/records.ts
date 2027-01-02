import type {
  Category,
  DbuffCollection,
  DogmaAttribute,
  DogmaEffect,
  DogmaUnit,
  FighterAbility,
  Group,
  MarketGroup,
  MetaGroup,
  Mutaplasmid,
  Type,
} from "./generated/sde/eve.js";
import {
  BuffDomain as RawBuffDomain,
  DbuffAggregateMode as RawDbuffAggregateMode,
  DbuffDisplay as RawDbuffDisplay,
  EffectCategory as RawEffectCategory,
  ModifierDomain as RawModifierDomain,
  ModifierFunc as RawModifierFunc,
  ModifierOperation as RawModifierOperation,
} from "./generated/sde/eve.js";

export interface SdeGroup {
  readonly id: number;
  readonly name: string;
  readonly categoryId: number;
  readonly published: boolean;
}

export interface SdeCategory {
  readonly id: number;
  readonly name: string;
  readonly published: boolean;
}

export interface SdeMarketGroup {
  readonly id: number;
  readonly name: string;
  readonly parentGroupId: number | undefined;
}

export interface SdeMetaGroup {
  readonly id: number;
  readonly name: string;
}

export interface SdeAttribute {
  readonly id: number;
  readonly name: string;
  readonly displayName: string | undefined;
  readonly defaultValue: number;
  readonly highIsGood: boolean;
  readonly stackable: boolean;
  readonly published: boolean;
  readonly unitId: number;
  readonly categoryId: number;
}

export interface SdeUnit {
  readonly id: number;
  readonly name: string;
  readonly displayName: string | undefined;
}

export type EffectCategory = "passive" | "active" | "target" | "area" | "online" | "overload" | "dungeon" | "system";

export type ModifierDomain = "item" | "ship" | "char" | "other" | "structure" | "target" | "target_id";

export type ModifierFunc =
  | "item"
  | "location_group"
  | "location"
  | "location_required_skill"
  | "owner_required_skill"
  | "effect_stopper";

export type ModifierOperation =
  | "pre_assign"
  | "pre_mul"
  | "pre_div"
  | "mod_add"
  | "mod_sub"
  | "post_mul"
  | "post_div"
  | "post_percent"
  | "post_assign";

export type BuffDomain = "ship" | "target" | "burst";

export type BuffAggregateMode = "maximum" | "minimum";

export type BuffDisplay = "normal" | "inverted" | "hidden";

export interface SdeEffectModifier {
  readonly domain: ModifierDomain;
  readonly func: ModifierFunc;
  readonly operation: ModifierOperation | undefined;
  readonly modifiedAttributeId: number | undefined;
  readonly modifyingAttributeId: number | undefined;
  readonly groupId: number | undefined;
  readonly skillTypeId: number | undefined;
}

export interface SdeEffectBuff {
  readonly domain: BuffDomain;
  readonly buffId: number;
  readonly modifyingAttributeId: number | undefined;
  readonly value: number;
}

export interface SdeBuffModifier {
  readonly func: ModifierFunc;
  readonly modifiedAttributeId: number;
  readonly groupId: number | undefined;
  readonly skillTypeId: number | undefined;
}

export interface SdeBuff {
  readonly id: number;
  readonly displayName: string | undefined;
  readonly aggregateMode: BuffAggregateMode;
  readonly operation: ModifierOperation;
  readonly display: BuffDisplay;
  readonly modifiers: readonly SdeBuffModifier[];
}

export interface SdeEffect {
  readonly id: number;
  readonly name: string;
  readonly displayName: string | undefined;
  readonly category: EffectCategory;
  readonly published: boolean;
  readonly isOffensive: boolean;
  readonly isAssistance: boolean;
  readonly dischargeAttributeId: number | undefined;
  readonly durationAttributeId: number | undefined;
  readonly rangeAttributeId: number | undefined;
  readonly falloffAttributeId: number | undefined;
  readonly trackingSpeedAttributeId: number | undefined;
  readonly modifiers: readonly SdeEffectModifier[];
  readonly buffs: readonly SdeEffectBuff[];
}

export interface SdeFighterAbility {
  readonly slot: number;
  readonly abilityId: number;
  readonly cooldownSeconds: number;
  readonly chargeCount: number;
  readonly rearmTimeSeconds: number;
}

export interface SdeFighterAbilityInfo {
  readonly id: number;
  readonly name: string;
  readonly effectId: number;
}

/** How far a mutaplasmid can roll an attribute, as a multiplier of its value. */
export interface SdeMutationRange {
  readonly min: number;
  readonly max: number;
}

/** The types a mutaplasmid works on, and the type they become. */
export interface SdeMutaplasmidMapping {
  readonly applicableTypeIds: readonly number[];
  readonly resultingTypeId: number;
}

export interface SdeMutaplasmid {
  readonly id: number;
  /** By attribute ID. */
  readonly attributes: ReadonlyMap<number, SdeMutationRange>;
  readonly mappings: readonly SdeMutaplasmidMapping[];
}

/**
 * A type from the SDE. The scalar fields are read up front; the name,
 * attributes, effects, fighter abilities and modes only when first asked for.
 */
export class SdeType {
  readonly id: number;
  readonly groupId: number;
  readonly categoryId: number;
  readonly published: boolean;
  readonly factionId: number | undefined;
  readonly marketGroupId: number | undefined;
  readonly metaGroupId: number | undefined;
  readonly raceId: number | undefined;
  /** The type this is a variation of, like the Tech I of a Tech II module. */
  readonly variationParentTypeId: number | undefined;
  readonly capacity: number | undefined;
  readonly mass: number | undefined;
  readonly radius: number | undefined;
  readonly volume: number | undefined;

  readonly #raw: Type;
  #name: string | undefined;
  #modeTypeIds: readonly number[] | undefined;
  #attributes: ReadonlyMap<number, number> | undefined;
  #effectIds: ReadonlySet<number> | undefined;
  #defaultEffectId: number | undefined | null = null;
  #fighterAbilities: readonly SdeFighterAbility[] | undefined;

  constructor(raw: Type) {
    this.#raw = raw;
    this.id = raw.id();
    this.groupId = raw.groupId();
    this.categoryId = raw.categoryId();
    this.published = raw.published();
    this.factionId = orUndefined(raw.factionId());
    this.marketGroupId = orUndefined(raw.marketGroupId());
    this.metaGroupId = orUndefined(raw.metaGroupId());
    this.raceId = orUndefined(raw.raceId());
    this.variationParentTypeId = orUndefined(raw.variationParentTypeId());
    this.capacity = raw.capacityPrecise() ?? raw.capacity() ?? undefined;
    this.mass = raw.massPrecise() ?? raw.mass() ?? undefined;
    this.radius = raw.radiusPrecise() ?? raw.radius() ?? undefined;
    this.volume = raw.volumePrecise() ?? raw.volume() ?? undefined;
  }

  get name(): string {
    this.#name ??= this.#raw.name() ?? "";
    return this.#name;
  }

  /** The modes of a ship, lowest ID first. */
  get modeTypeIds(): readonly number[] {
    this.#modeTypeIds ??= Array.from(this.#raw.modeTypeIdsArray() ?? []);
    return this.#modeTypeIds;
  }

  /** Base values by attribute ID, before any effect applies. */
  get attributes(): ReadonlyMap<number, number> {
    if (this.#attributes === undefined) {
      const attributes = new Map<number, number>();
      for (let i = 0; i < this.#raw.dogmaAttributesLength(); i++) {
        const attribute = this.#raw.dogmaAttributes(i)!;
        attributes.set(attribute.attributeId(), attribute.value());
      }
      for (let i = 0; i < this.#raw.dogmaAttributesPreciseLength(); i++) {
        const attribute = this.#raw.dogmaAttributesPrecise(i)!;
        attributes.set(attribute.attributeId(), attribute.value());
      }
      this.#attributes = attributes;
    }
    return this.#attributes;
  }

  get effectIds(): ReadonlySet<number> {
    this.#readEffects();
    return this.#effectIds!;
  }

  get defaultEffectId(): number | undefined {
    this.#readEffects();
    return this.#defaultEffectId ?? undefined;
  }

  get fighterAbilities(): readonly SdeFighterAbility[] {
    if (this.#fighterAbilities === undefined) {
      const abilities: SdeFighterAbility[] = [];
      for (let i = 0; i < this.#raw.fighterAbilitiesLength(); i++) {
        const ability = this.#raw.fighterAbilities(i)!;
        abilities.push({
          slot: ability.slot(),
          abilityId: ability.abilityId(),
          cooldownSeconds: ability.cooldownSeconds(),
          chargeCount: ability.chargeCount(),
          rearmTimeSeconds: ability.rearmTimeSeconds(),
        });
      }
      this.#fighterAbilities = abilities;
    }
    return this.#fighterAbilities;
  }

  #readEffects() {
    if (this.#effectIds !== undefined) return;

    const effectIds = new Set<number>();
    let defaultEffectId: number | undefined;
    for (let i = 0; i < this.#raw.dogmaEffectsLength(); i++) {
      const effect = this.#raw.dogmaEffects(i)!;
      effectIds.add(effect.effectId());
      if (effect.isDefault()) defaultEffectId = effect.effectId();
    }
    this.#effectIds = effectIds;
    this.#defaultEffectId = defaultEffectId;
  }
}

export function toGroup(raw: Group): SdeGroup {
  return Object.freeze({
    id: raw.id(),
    name: raw.name() ?? "",
    categoryId: raw.categoryId(),
    published: raw.published(),
  });
}

export function toCategory(raw: Category): SdeCategory {
  return Object.freeze({ id: raw.id(), name: raw.name() ?? "", published: raw.published() });
}

export function toMarketGroup(raw: MarketGroup): SdeMarketGroup {
  return Object.freeze({ id: raw.id(), name: raw.name() ?? "", parentGroupId: orUndefined(raw.parentGroupId()) });
}

export function toMetaGroup(raw: MetaGroup): SdeMetaGroup {
  return Object.freeze({ id: raw.id(), name: raw.name() ?? "" });
}

export function toFighterAbility(raw: FighterAbility): SdeFighterAbilityInfo {
  return Object.freeze({ id: raw.id(), name: raw.name() ?? "", effectId: raw.effectId() });
}

export function toMutaplasmid(raw: Mutaplasmid): SdeMutaplasmid {
  const attributes = new Map<number, SdeMutationRange>();
  for (let index = 0; index < raw.attributesLength(); index++) {
    const attribute = raw.attributes(index)!;
    attributes.set(attribute.attributeId(), Object.freeze({ min: attribute.min(), max: attribute.max() }));
  }
  const mappings = Array.from({ length: raw.mappingsLength() }, (_, index) => {
    const mapping = raw.mappings(index)!;
    return Object.freeze({
      applicableTypeIds: Object.freeze([...(mapping.applicableTypeIdsArray() ?? [])]),
      resultingTypeId: mapping.resultingTypeId(),
    });
  });
  return Object.freeze({ id: raw.id(), attributes, mappings: Object.freeze(mappings) });
}

export function toAttribute(raw: DogmaAttribute): SdeAttribute {
  return Object.freeze({
    id: raw.id(),
    name: raw.name() ?? "",
    displayName: raw.displayName() || undefined,
    defaultValue: raw.defaultValuePrecise() ?? raw.defaultValue(),
    highIsGood: raw.highIsGood(),
    stackable: raw.stackable(),
    published: raw.published(),
    unitId: raw.unitId(),
    categoryId: raw.categoryId(),
  });
}

export function toUnit(raw: DogmaUnit): SdeUnit {
  return Object.freeze({ id: raw.id(), name: raw.name() ?? "", displayName: raw.displayName() || undefined });
}

const effectCategories: Record<RawEffectCategory, EffectCategory> = {
  [RawEffectCategory.Passive]: "passive",
  [RawEffectCategory.Active]: "active",
  [RawEffectCategory.Target]: "target",
  [RawEffectCategory.Area]: "area",
  [RawEffectCategory.Online]: "online",
  [RawEffectCategory.Overload]: "overload",
  [RawEffectCategory.Dungeon]: "dungeon",
  [RawEffectCategory.System]: "system",
};

const modifierDomains: Record<RawModifierDomain, ModifierDomain> = {
  [RawModifierDomain.ItemID]: "item",
  [RawModifierDomain.ShipID]: "ship",
  [RawModifierDomain.CharID]: "char",
  [RawModifierDomain.OtherID]: "other",
  [RawModifierDomain.StructureID]: "structure",
  [RawModifierDomain.Target]: "target",
  [RawModifierDomain.TargetID]: "target_id",
};

const modifierFuncs: Record<RawModifierFunc, ModifierFunc> = {
  [RawModifierFunc.ItemModifier]: "item",
  [RawModifierFunc.LocationGroupModifier]: "location_group",
  [RawModifierFunc.LocationModifier]: "location",
  [RawModifierFunc.LocationRequiredSkillModifier]: "location_required_skill",
  [RawModifierFunc.OwnerRequiredSkillModifier]: "owner_required_skill",
  [RawModifierFunc.EffectStopper]: "effect_stopper",
};

const modifierOperations: Record<RawModifierOperation, ModifierOperation | undefined> = {
  [RawModifierOperation.Unset]: undefined,
  [RawModifierOperation.PreAssign]: "pre_assign",
  [RawModifierOperation.PreMul]: "pre_mul",
  [RawModifierOperation.PreDiv]: "pre_div",
  [RawModifierOperation.ModAdd]: "mod_add",
  [RawModifierOperation.ModSub]: "mod_sub",
  [RawModifierOperation.PostMul]: "post_mul",
  [RawModifierOperation.PostDiv]: "post_div",
  [RawModifierOperation.PostPercent]: "post_percent",
  [RawModifierOperation.PostAssign]: "post_assign",
};

const buffDomains: Record<RawBuffDomain, BuffDomain> = {
  [RawBuffDomain.Ship]: "ship",
  [RawBuffDomain.Target]: "target",
  [RawBuffDomain.Burst]: "burst",
};

const buffAggregateModes: Record<RawDbuffAggregateMode, BuffAggregateMode> = {
  [RawDbuffAggregateMode.Maximum]: "maximum",
  [RawDbuffAggregateMode.Minimum]: "minimum",
};

const buffDisplays: Record<RawDbuffDisplay, BuffDisplay> = {
  [RawDbuffDisplay.Normal]: "normal",
  [RawDbuffDisplay.Inverted]: "inverted",
  [RawDbuffDisplay.Hidden]: "hidden",
};

export function toBuff(raw: DbuffCollection): SdeBuff {
  const modifiers = Array.from({ length: raw.modifiersLength() }, (_, index) => {
    const modifier = raw.modifiers(index)!;
    return Object.freeze({
      func: modifierFuncs[modifier.func()],
      modifiedAttributeId: modifier.modifiedAttributeId(),
      groupId: orUndefined(modifier.groupId()),
      skillTypeId: orUndefined(modifier.skillTypeId()),
    });
  });
  return Object.freeze({
    id: raw.id(),
    displayName: raw.displayName() || undefined,
    aggregateMode: buffAggregateModes[raw.aggregateMode()] ?? "maximum",
    operation: modifierOperations[raw.operation()] ?? "pre_mul",
    display: buffDisplays[raw.display()] ?? "normal",
    modifiers: Object.freeze(modifiers),
  });
}

export function toEffect(raw: DogmaEffect): SdeEffect {
  const modifiers = Array.from({ length: raw.modifiersLength() }, (_, index) => {
    const modifier = raw.modifiers(index)!;
    return Object.freeze({
      domain: modifierDomains[modifier.domain()],
      func: modifierFuncs[modifier.func()],
      operation: modifierOperations[modifier.operation()],
      modifiedAttributeId: orUndefined(modifier.modifiedAttributeId()),
      modifyingAttributeId: orUndefined(modifier.modifyingAttributeId()),
      groupId: orUndefined(modifier.groupId()),
      skillTypeId: orUndefined(modifier.skillTypeId()),
    });
  });
  const buffs = Array.from({ length: raw.buffsLength() }, (_, index) => {
    const buff = raw.buffs(index)!;
    return Object.freeze({
      domain: buffDomains[buff.domain()],
      buffId: buff.buffId(),
      modifyingAttributeId: orUndefined(buff.modifyingAttributeId()),
      value: buff.value(),
    });
  });
  return Object.freeze({
    id: raw.id(),
    name: raw.name() ?? "",
    displayName: raw.displayName() || undefined,
    category: effectCategories[raw.effectCategory()],
    published: raw.published(),
    isOffensive: raw.isOffensive(),
    isAssistance: raw.isAssistance(),
    dischargeAttributeId: orUndefined(raw.dischargeAttributeId()),
    durationAttributeId: orUndefined(raw.durationAttributeId()),
    rangeAttributeId: orUndefined(raw.rangeAttributeId()),
    falloffAttributeId: orUndefined(raw.falloffAttributeId()),
    trackingSpeedAttributeId: orUndefined(raw.trackingSpeedAttributeId()),
    modifiers: Object.freeze(modifiers),
    buffs: Object.freeze(buffs),
  });
}

/** The SDE writes 0 for "none" in its ID fields. */
function orUndefined(id: number): number | undefined {
  return id === 0 ? undefined : id;
}

export function toDate(raw: string | null): Date | undefined {
  return raw === null ? undefined : new Date(raw);
}
