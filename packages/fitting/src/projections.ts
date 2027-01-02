import type { ModifierOperation, Sde, SdeAttribute, SdeBuff, SdeEffectModifier } from "@eveshipfit/sde-loader";

import type { AppliedBuff, BuffSource, Calculation, Fit, ProjectedBuff, ProjectedEffect, Projection } from "./types.js";

export interface IncomingBeaconSource {
  readonly kind: "beacon";
  readonly id: string;
  readonly typeId: number;
  readonly online: boolean;
}

/**
 * An incoming projection source attached to a fit.
 * Structured as a discriminated union to grow to fleet booster ships and projected logi/EWAR.
 */
export type IncomingSource = IncomingBeaconSource;

/** Owner metadata parallel to `Fit.incoming.buffs` and `Fit.incoming.effects`. */
export interface IncomingContext {
  readonly sources: readonly IncomingSource[];
  /** Source ID owning each entry in `Fit.incoming.buffs`, index-parallel. */
  readonly buffOwners: readonly string[];
  /** Source ID owning each entry in `Fit.incoming.effects`, index-parallel. */
  readonly effectOwners: readonly string[];
  /** Expanded projection of each source (including offline sources for display). */
  readonly projections: ReadonlyMap<string, Projection>;
}

export interface IncomingAssembly extends IncomingContext {
  readonly incoming: Projection;
}

export type EffectPolarity = "good" | "bad" | "neutral";

export interface EffectModifierRow {
  readonly key: string;
  readonly label: string;
  readonly valueText: string;
  readonly value: number;
  readonly polarity: EffectPolarity;
  readonly affectedAttributes: readonly string[];
  readonly buffId?: number;
  readonly overridden: boolean;
  readonly overriddenBy?: string;
}

export interface ActiveEffectSource {
  readonly source: IncomingSource;
  readonly name: string;
  readonly rows: readonly EffectModifierRow[];
}

export function beaconSourceId(typeId: number): string {
  return `beacon:${typeId}`;
}

export function addBeaconSource(sources: readonly IncomingSource[], typeId: number): readonly IncomingSource[] {
  const id = beaconSourceId(typeId);
  const existing = sources.findIndex((source) => source.id === id);
  if (existing !== -1) {
    const current = sources[existing]!;
    if (current.online) return sources;
    return sources.with(existing, { ...current, online: true });
  }
  return [...sources, { kind: "beacon", id, typeId, online: true }];
}

export function setIncomingSourceOnline(
  sources: readonly IncomingSource[],
  id: string,
  online: boolean,
): readonly IncomingSource[] {
  const index = sources.findIndex((source) => source.id === id);
  if (index === -1 || sources[index]!.online === online) return sources;
  return sources.with(index, { ...sources[index]!, online });
}

export function removeIncomingSource(sources: readonly IncomingSource[], id: string): readonly IncomingSource[] {
  const next = sources.filter((source) => source.id !== id);
  return next.length === sources.length ? sources : next;
}

/**
 * Expands `sources` into a `Fit.incoming` `Projection` and index-parallel owner arrays.
 * Offline sources are still expanded into `projections` for UI display, but omitted from `incoming`.
 */
export function assembleIncoming(
  sources: readonly IncomingSource[],
  expandBeacon: (typeId: number) => Projection,
): IncomingAssembly {
  const buffs: ProjectedBuff[] = [];
  const effects: ProjectedEffect[] = [];
  const buffOwners: string[] = [];
  const effectOwners: string[] = [];
  const projections = new Map<string, Projection>();

  for (const source of sources) {
    const projection = expandBeacon(source.typeId);
    projections.set(source.id, projection);
    if (!source.online) continue;
    for (const buff of projection.buffs ?? []) {
      buffs.push(buff);
      buffOwners.push(source.id);
    }
    for (const effect of projection.effects ?? []) {
      effects.push(effect);
      effectOwners.push(source.id);
    }
  }

  return {
    sources,
    incoming: {
      ...(buffs.length > 0 ? { buffs } : {}),
      ...(effects.length > 0 ? { effects } : {}),
    },
    buffOwners,
    effectOwners,
    projections,
  };
}

/**
 * Resolves `Calculation.buffs` into `AppliedBuff[]` with `from: BuffSource`.
 *
 * Uses `buff.from` directly when provided by `@eveshipfit/dogma-engine` (PR #319+).
 * TODO: remove the v17 fallback once `@eveshipfit/dogma-engine` with PR #319 is published.
 */
export function resolveAppliedBuffs(sde: Sde, fit: Fit, calculation: Calculation): readonly AppliedBuff[] {
  const rawBuffs = calculation.buffs as readonly (ProjectedBuff & { readonly from?: BuffSource })[] | undefined;
  if (rawBuffs === undefined || rawBuffs.length === 0) return [];

  if (rawBuffs.every((buff): buff is AppliedBuff => buff.from !== undefined)) {
    return rawBuffs.map((buff) => Object.freeze({ id: buff.id, value: buff.value, from: buff.from }));
  }

  const candidates = collectBuffCandidates(sde, fit, calculation);
  return rawBuffs.map((buff) => {
    if (buff.from !== undefined) return Object.freeze({ id: buff.id, value: buff.value, from: buff.from });
    const matched = candidates.find((candidate) => candidate.id === buff.id && candidate.value === buff.value);
    return Object.freeze({
      id: buff.id,
      value: buff.value,
      from: matched?.from ?? ({ type: "ship" } as const),
    });
  });
}

const warfareBuffPairs: readonly (readonly [string, string])[] = [
  ["warfareBuff1ID", "warfareBuff1Value"],
  ["warfareBuff2ID", "warfareBuff2Value"],
  ["warfareBuff3ID", "warfareBuff3Value"],
  ["warfareBuff4ID", "warfareBuff4Value"],
];

function collectBuffCandidates(sde: Sde, fit: Fit, calculation: Calculation): AppliedBuff[] {
  const candidates: AppliedBuff[] = [];

  // 1. Fit.incoming.buffs
  for (const [index, buff] of (fit.incoming?.buffs ?? []).entries()) {
    candidates.push({ id: buff.id, value: buff.value, from: { type: "incoming_buff", index } });
  }

  // 2. Target-domain buffs carried by Fit.incoming.effects
  for (const [index, projected] of (fit.incoming?.effects ?? []).entries()) {
    if ((projected.quantity ?? 1) === 0) continue;
    const effect = sde.effect(projected.effect_id);
    if (effect === undefined) continue;
    for (const buff of effect.buffs) {
      if (buff.domain !== "target") continue;
      const value =
        buff.modifyingAttributeId !== undefined
          ? (readAttributeMap(projected.attributes, buff.modifyingAttributeId) ?? 0)
          : buff.value;
      candidates.push({ id: buff.buffId, value, from: { type: "incoming_effect", index } });
    }
  }

  // 3. Own ship: Ship -> Mode -> Items -> Charges
  const collectFromResult = (
    typeId: number | undefined,
    attributes: ReadonlyMap<number, { value: number }> | undefined,
    from: BuffSource,
  ) => {
    if (typeId === undefined || attributes === undefined) return;
    for (const [idAttrName, valueAttrName] of warfareBuffPairs) {
      const idAttr = sde.attributeId(idAttrName);
      const valueAttr = sde.attributeId(valueAttrName);
      if (idAttr === undefined || valueAttr === undefined) continue;
      const buffId = Math.trunc(attributes.get(idAttr)?.value ?? 0);
      if (buffId === 0) continue;
      const value = attributes.get(valueAttr)?.value ?? 0;
      if (value !== 0) candidates.push({ id: buffId, value, from });
    }
    const type = sde.type(typeId);
    if (type === undefined) return;
    for (const effectId of type.effectIds) {
      const effect = sde.effect(effectId);
      if (effect === undefined) continue;
      for (const buff of effect.buffs) {
        if (buff.domain !== "ship" && buff.domain !== "burst") continue;
        const value =
          buff.modifyingAttributeId !== undefined
            ? (attributes.get(buff.modifyingAttributeId)?.value ?? 0)
            : buff.value;
        candidates.push({ id: buff.buffId, value, from });
      }
    }
  };

  collectFromResult(fit.ship.type_id, calculation.ship.attributes, { type: "ship" });
  if (fit.ship.mode !== undefined && calculation.mode !== undefined) {
    collectFromResult(fit.ship.mode, calculation.mode.attributes, { type: "mode" });
  }
  for (const [index, item] of fit.items.entries()) {
    const result = calculation.items[index];
    if (result === undefined || result.state === "offline" || (item.quantity ?? 1) === 0) continue;
    collectFromResult(item.type_id, result.attributes, { type: "item", index });
  }
  for (const [index, item] of fit.items.entries()) {
    const result = calculation.items[index];
    if (
      item.charge === undefined ||
      result?.charge === undefined ||
      result.state === "offline" ||
      (item.quantity ?? 1) === 0
    ) {
      continue;
    }
    collectFromResult(item.charge.type_id, result.charge.attributes, { type: "charge", index });
  }

  return candidates;
}

/** Derives per-source modifier rows for every active/offline incoming source on a snapshot. */
export function describeIncomingSources(
  sde: Sde,
  fit: Fit,
  appliedBuffs: readonly AppliedBuff[],
  context: IncomingContext | undefined,
): readonly ActiveEffectSource[] {
  if (context === undefined || context.sources.length === 0) return [];

  const appliedById = new Map(appliedBuffs.map((buff) => [buff.id, buff]));
  const sourceLabels = new Map<string, string>();
  for (const source of context.sources) {
    sourceLabels.set(source.id, sourceLabel(sde, source));
  }

  const ownerOf = (from: BuffSource): { sourceId?: string; label: string } => {
    switch (from.type) {
      case "incoming_buff": {
        const sourceId = context.buffOwners[from.index];
        return {
          sourceId,
          label: (sourceId !== undefined ? sourceLabels.get(sourceId) : undefined) ?? "Incoming Buff",
        };
      }
      case "incoming_effect": {
        const sourceId = context.effectOwners[from.index];
        return {
          sourceId,
          label: (sourceId !== undefined ? sourceLabels.get(sourceId) : undefined) ?? "Incoming Effect",
        };
      }
      case "ship":
      case "mode":
        return { label: sde.type(fit.ship.type_id)?.name ?? "Own Ship" };
      case "item": {
        const item = fit.items[from.index];
        return { label: (item && sde.type(item.type_id)?.name) ?? "Own Ship" };
      }
      case "charge": {
        const item = fit.items[from.index];
        const charge = item?.charge && sde.type(item.charge.type_id)?.name;
        return { label: charge ?? "Own Ship" };
      }
    }
  };

  return context.sources.map((source) => {
    const name = sourceLabels.get(source.id) ?? sourceLabel(sde, source);
    const projection = context.projections.get(source.id);
    const rows = describeProjectionRows(sde, projection, source.online ? source.id : undefined, appliedById, ownerOf);
    return Object.freeze({ source, name, rows });
  });
}

/** Derives concise modifier rows for a single beacon projection (e.g. for catalog tooltips). */
export function describeBeaconProjection(sde: Sde, projection: Projection): readonly EffectModifierRow[] {
  return describeProjectionRows(sde, projection, undefined, undefined, undefined);
}

function sourceLabel(sde: Sde, source: IncomingSource): string {
  return sde.beaconLabel(source.typeId) ?? sde.type(source.typeId)?.name ?? `Beacon ${source.typeId}`;
}

function describeProjectionRows(
  sde: Sde,
  projection: Projection | undefined,
  onlineSourceId: string | undefined,
  appliedById: ReadonlyMap<number, AppliedBuff> | undefined,
  ownerOf: ((from: BuffSource) => { sourceId?: string; label: string }) | undefined,
): readonly EffectModifierRow[] {
  if (projection === undefined) return [];
  const rows: EffectModifierRow[] = [];

  // 1. Dbuff rows
  for (const [index, buff] of (projection.buffs ?? []).entries()) {
    const sdeBuff = sde.buff(buff.id);
    if (sdeBuff?.display === "hidden") continue;
    const label = sdeBuff?.displayName ?? `Buff ${buff.id}`;
    const valueText = formatBuffValue(sdeBuff, buff.value);
    const polarity = buffPolarity(sde, sdeBuff, buff.value);
    const affectedAttributes = buffAffectedAttributes(sde, sdeBuff);

    let overridden = false;
    let overriddenBy: string | undefined;
    if (onlineSourceId !== undefined && appliedById !== undefined && ownerOf !== undefined) {
      const applied = appliedById.get(buff.id);
      if (applied !== undefined) {
        const winner = ownerOf(applied.from);
        if (winner.sourceId !== onlineSourceId) {
          overridden = true;
          overriddenBy = winner.label;
        }
      }
    }

    rows.push(
      Object.freeze({
        key: `buff:${buff.id}:${index}`,
        label,
        valueText,
        value: buff.value,
        polarity,
        affectedAttributes,
        buffId: buff.id,
        overridden,
        overriddenBy,
      }),
    );
  }

  // 2. Projected dogma effect modifier rows (grouped cleanly for wormholes, storms, incursions, observatories)
  rows.push(...describeProjectedEffects(sde, projection.effects ?? []));

  return rows;
}

interface RawEffectEntry {
  readonly modifyingAttributeId: number;
  readonly modifiedAttribute: SdeAttribute;
  readonly operation: ModifierOperation;
  readonly value: number;
  readonly valueText: string;
  readonly polarity: EffectPolarity;
  readonly label: string;
}

const RESISTANCE_GROUPS: readonly { prefix: string; label: string; names: readonly string[] }[] = [
  {
    prefix: "armor",
    label: "Armor Resistances",
    names: [
      "armorEmDamageResonance",
      "armorThermalDamageResonance",
      "armorKineticDamageResonance",
      "armorExplosiveDamageResonance",
    ],
  },
  {
    prefix: "shield",
    label: "Shield Resistances",
    names: [
      "shieldEmDamageResonance",
      "shieldThermalDamageResonance",
      "shieldKineticDamageResonance",
      "shieldExplosiveDamageResonance",
    ],
  },
  {
    prefix: "structure",
    label: "Structure Resistances",
    names: ["emDamageResonance", "thermalDamageResonance", "kineticDamageResonance", "explosiveDamageResonance"],
  },
  {
    prefix: "sensor",
    label: "Sensor Strength",
    names: ["scanRadarStrength", "scanLadarStrength", "scanMagnetometricStrength", "scanGravimetricStrength"],
  },
];

const MODIFYING_GROUP_SPECS: Readonly<Record<string, { label: string; highIsGood?: boolean }>> = {
  overloadBonusMultiplier: { label: "Overload Bonus", highIsGood: true },
  damageMultiplierMultiplier: { label: "Weapon & Drone Damage", highIsGood: true },
  smartbombDamageMultiplier: { label: "Smartbomb & Bomb Damage", highIsGood: true },
  trackingSpeedMultiplier: { label: "Turret & Drone Tracking", highIsGood: true },
  energyWarfareStrengthMultiplier: { label: "Energy Warfare Strength", highIsGood: true },
  aoeVelocityMultiplier: { label: "Missile Explosion Velocity", highIsGood: true },
  aoeCloudSizeMultiplier: { label: "Missile Explosion Radius", highIsGood: false },
  smallWeaponDamageMultiplier: { label: "Small Weapon Damage", highIsGood: true },
};

function describeProjectedEffects(sde: Sde, effects: readonly ProjectedEffect[]): EffectModifierRow[] {
  const entries: RawEffectEntry[] = [];

  for (const projected of effects) {
    const effect = sde.effect(projected.effect_id);
    if (effect === undefined) continue;
    for (const modifier of effect.modifiers) {
      const entry = toEffectEntry(sde, projected, modifier);
      if (entry !== undefined) entries.push(entry);
    }
  }
  if (entries.length === 0) return [];

  // Collapse full 4-type resistance or sensor sets with identical valueText & polarity.
  const consumed = new Set<number>();
  const rows: EffectModifierRow[] = [];

  for (const group of RESISTANCE_GROUPS) {
    const indicesByName = new Map<string, number[]>();
    for (const [index, entry] of entries.entries()) {
      if (consumed.has(index)) continue;
      if (!group.names.includes(entry.modifiedAttribute.name)) continue;
      const list = indicesByName.get(entry.modifiedAttribute.name);
      if (list === undefined) indicesByName.set(entry.modifiedAttribute.name, [index]);
      else list.push(index);
    }
    if (indicesByName.size !== group.names.length) continue;
    const first = entries[indicesByName.values().next().value![0]!]!;
    const allMatch = [...indicesByName.values()].every((indices) =>
      indices.every((idx) => entries[idx]!.valueText === first.valueText && entries[idx]!.polarity === first.polarity),
    );
    if (!allMatch) continue;
    const affected: string[] = [];
    for (const indices of indicesByName.values()) {
      for (const idx of indices) {
        consumed.add(idx);
        const attrName = entries[idx]!.label;
        if (!affected.includes(attrName)) affected.push(attrName);
      }
    }
    rows.push(
      Object.freeze({
        key: `group:${group.prefix}:${first.valueText}`,
        label: group.label,
        valueText: first.valueText,
        value: first.value,
        polarity: first.polarity,
        affectedAttributes: affected,
        overridden: false,
      }),
    );
  }

  // Group remaining entries that share the same (modifyingAttributeId, valueText, polarity),
  // collapsing known multi-attribute modifying attributes (like overloadBonusMultiplier) regardless of per-attribute polarity.
  const grouped = new Map<string, RawEffectEntry[]>();
  for (const [index, entry] of entries.entries()) {
    if (consumed.has(index)) continue;
    const modifyingName = sde.attribute(entry.modifyingAttributeId)?.name;
    const spec = modifyingName !== undefined ? MODIFYING_GROUP_SPECS[modifyingName] : undefined;
    const key =
      spec !== undefined
        ? `${entry.modifyingAttributeId}:${entry.valueText}`
        : `${entry.modifyingAttributeId}:${entry.valueText}:${entry.polarity}`;
    const bucket = grouped.get(key);
    if (bucket === undefined) grouped.set(key, [entry]);
    else bucket.push(entry);
  }

  for (const [key, bucket] of grouped) {
    const first = bucket[0]!;
    const affected = [...new Set(bucket.map((entry) => entry.label))];
    const modifyingAttr = sde.attribute(first.modifyingAttributeId);
    const spec = modifyingAttr !== undefined ? MODIFYING_GROUP_SPECS[modifyingAttr.name] : undefined;
    let label: string;
    if (spec !== undefined && bucket.length > 1) {
      label = spec.label;
    } else if (affected.length === 1) {
      label = affected[0]!;
    } else {
      label = spec?.label ?? modifyingAttr?.displayName ?? humanizeAttributeName(modifyingAttr?.name ?? first.label);
    }
    const delta = operationDelta(first.operation, first.value);
    const polarity: EffectPolarity =
      spec?.highIsGood !== undefined
        ? delta === 0
          ? "neutral"
          : (spec.highIsGood ? delta > 0 : delta < 0)
            ? "good"
            : "bad"
        : first.polarity;
    rows.push(
      Object.freeze({
        key: `effect:${key}`,
        label,
        valueText: first.valueText,
        value: first.value,
        polarity,
        affectedAttributes: affected,
        overridden: false,
      }),
    );
  }

  return rows;
}

function toEffectEntry(sde: Sde, projected: ProjectedEffect, modifier: SdeEffectModifier): RawEffectEntry | undefined {
  if (
    modifier.func === "effect_stopper" ||
    modifier.operation === undefined ||
    modifier.modifiedAttributeId === undefined ||
    modifier.modifyingAttributeId === undefined
  ) {
    return undefined;
  }

  const value = readAttributeMap(projected.attributes, modifier.modifyingAttributeId);
  if (value === undefined) return undefined;

  const modifiedAttribute = sde.attribute(modifier.modifiedAttributeId);
  if (modifiedAttribute === undefined) return undefined;

  // Skip no-op modifiers.
  if (
    (modifier.operation === "post_mul" ||
      modifier.operation === "pre_mul" ||
      modifier.operation === "post_div" ||
      modifier.operation === "pre_div") &&
    value === 1
  ) {
    return undefined;
  }
  if (
    (modifier.operation === "post_percent" || modifier.operation === "mod_add" || modifier.operation === "mod_sub") &&
    value === 0
  ) {
    return undefined;
  }

  const label = modifiedAttribute.displayName ?? humanizeAttributeName(modifiedAttribute.name);

  // Boolean flag attributes (unit 137, e.g. disallowCloaking)
  if (modifiedAttribute.unitId === 137) {
    return {
      modifyingAttributeId: modifier.modifyingAttributeId,
      modifiedAttribute,
      operation: modifier.operation,
      value,
      valueText: value !== 0 ? "Yes" : "No",
      polarity: modifiedAttribute.name.toLowerCase().includes("disallow") ? "bad" : "neutral",
      label,
    };
  }

  const inverted = modifiedAttribute.unitId === 108;
  const valueText = formatOperationValue(modifier.operation, value, inverted);
  const delta = operationDelta(modifier.operation, value);
  const polarity: EffectPolarity =
    delta === 0 ? "neutral" : (modifiedAttribute.highIsGood ? delta > 0 : delta < 0) ? "good" : "bad";

  return {
    modifyingAttributeId: modifier.modifyingAttributeId,
    modifiedAttribute,
    operation: modifier.operation,
    value,
    valueText,
    polarity,
    label,
  };
}

function readAttributeMap(
  attributes: ProjectedEffect["attributes"] | undefined,
  attributeId: number,
): number | undefined {
  if (attributes === undefined) return undefined;
  if (attributes instanceof Map) return attributes.get(attributeId);
  return attributes[attributeId];
}

function formatBuffValue(buff: SdeBuff | undefined, value: number): string {
  if (buff === undefined || buff.display === "hidden") return "";
  return formatOperationValue(buff.operation, value, buff.display === "inverted");
}

function formatOperationValue(operation: ModifierOperation, value: number, inverted: boolean): string {
  switch (operation) {
    case "post_percent": {
      const shown = inverted ? -value : value;
      return `${formatSigned(shown)}%`;
    }
    case "post_mul":
    case "pre_mul": {
      const percent = inverted ? (1 - value) * 100 : (value - 1) * 100;
      return `${formatSigned(percent)}%`;
    }
    case "post_div":
    case "pre_div": {
      if (value === 0) return "";
      const percent = inverted ? (1 - 1 / value) * 100 : (1 / value - 1) * 100;
      return `${formatSigned(percent)}%`;
    }
    case "mod_add": {
      const shown = inverted ? -value : value;
      return formatSigned(shown);
    }
    case "mod_sub": {
      const shown = inverted ? value : -value;
      return formatSigned(shown);
    }
    case "pre_assign":
    case "post_assign":
      return formatCompactNumber(value);
  }
}

function operationDelta(operation: ModifierOperation, value: number): number {
  switch (operation) {
    case "post_percent":
    case "mod_add":
      return value;
    case "mod_sub":
      return -value;
    case "post_mul":
    case "pre_mul":
      return value - 1;
    case "post_div":
    case "pre_div":
      return value > 0 ? 1 / value - 1 : 0;
    case "pre_assign":
    case "post_assign":
      return 0;
  }
}

function buffPolarity(sde: Sde, buff: SdeBuff | undefined, value: number): EffectPolarity {
  if (buff === undefined) return "neutral";
  const delta = operationDelta(buff.operation, value);
  if (delta === 0) return "neutral";

  const attrs = buff.modifiers
    .map((modifier) => sde.attribute(modifier.modifiedAttributeId))
    .filter((attr): attr is SdeAttribute => attr !== undefined);
  // Prefer player/ship attributes over NPC `behavior*` attributes when both appear on a dbuff.
  const primary = attrs.find((attr) => !attr.name.startsWith("behavior")) ?? attrs[0];
  if (primary === undefined) return "neutral";
  return (primary.highIsGood ? delta > 0 : delta < 0) ? "good" : "bad";
}

function buffAffectedAttributes(sde: Sde, buff: SdeBuff | undefined): readonly string[] {
  if (buff === undefined) return [];
  const names: string[] = [];
  for (const modifier of buff.modifiers) {
    const attr = sde.attribute(modifier.modifiedAttributeId);
    if (attr === undefined || attr.name.startsWith("behavior")) continue;
    const label = attr.displayName ?? humanizeAttributeName(attr.name);
    if (!names.includes(label)) names.push(label);
  }
  return names;
}

function formatSigned(value: number): string {
  const rounded = Math.abs(value) < 1e-9 ? 0 : value;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${formatCompactNumber(rounded)}`;
}

function formatCompactNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1);
}

function humanizeAttributeName(name: string): string {
  const spaced = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .trim();
  return spaced.length === 0 ? name : spaced[0]!.toUpperCase() + spaced.slice(1);
}
