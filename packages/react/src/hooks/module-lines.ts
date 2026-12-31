import type { Attributes, ItemRef, State, Stats } from "@eveshipfit/fitting";
import type { Sde, SdeType } from "@eveshipfit/sde-loader";
import { useMemo } from "react";

import { formatAttribute, formatNumber } from "../format.js";
import { damagePerSecond, range, unit } from "../units.js";
import type { AttributeOptions } from "./attribute.js";
import { useStats } from "./fit.js";
import { useSde } from "./sde.js";

export interface ModuleLineValue {
  /** Attribute name whose icon is shown next to `text`. */
  readonly icon: string;
  readonly text: string;
}

export type ModuleLine =
  | {
      readonly kind: "attribute";
      /** Attribute name whose icon is shown on the left. */
      readonly icon: string;
      /** One line of text, or stacked lines beside the same icon. */
      readonly lines: readonly string[];
    }
  | {
      readonly kind: "info";
      readonly text: string;
    }
  | {
      readonly kind: "damage";
      readonly label: string;
      readonly values: readonly ModuleLineValue[];
    }
  | {
      readonly kind: "resistances";
      readonly label: string;
      /** Attribute name for the layer icon, when more than one layer is shown. */
      readonly icon?: string;
      readonly values: readonly ModuleLineValue[];
    }
  | {
      readonly kind: "bonuses";
      readonly label: string;
      readonly values: readonly ModuleLineValue[];
    };

interface Context {
  readonly sde: Sde;
  readonly stats: Stats;
  readonly itemRef: ItemRef;
  readonly type: SdeType | undefined;
  readonly state: State;
}

type LineGenerator = (ctx: Context) => ModuleLine[];

const percent = unit("%");
const hp = unit(" HP");

type Layout = (text: string, displayName: string | undefined) => string;
const valueFirst: Layout = (text, displayName) => `${text} ${displayName}`;
const nameFirst: Layout = (text, displayName) => `${displayName}: ${text}`;
const dashed: Layout = (text, displayName) => `${text} - ${displayName}`;

/** The falloff EVE shows for an effect, where it is not the one the effect names. */
const falloffOverrides = new Map<string, string | undefined>([
  ["shipModuleAncillaryRemoteArmorRepairer", undefined],
  ["shipScan", undefined],
  ["structureEnergyNeutralizerFalloff", undefined],
  ["structureModuleEffectECM", undefined],
  ["structureModuleEffectRemoteSensorDampener", undefined],
  ["structureModuleEffectTargetPainter", undefined],
  ["structureModuleEffectWeaponDisruption", undefined],
  ["targetDisintegratorAttack", "falloff"],
]);

/** The damage per second of one fighter, by the effect of its ability. */
const abilityDamage = new Map([
  ["fighterAbilityAttackM", "fighterAbilityAttackMissileDamagePerSecond"],
  ["fighterAbilityMissiles", "fighterAbilityMissilesDamagePerSecond"],
]);

function attributesOf(stats: Stats, { of = "ship", charge = false }: AttributeOptions): Attributes | undefined {
  if (of === "ship") return stats.ship;
  if (of === "character") return stats.character;
  const item = stats.items[of];
  return charge ? item?.charge : item?.attributes;
}

function readAttr(
  sde: Sde,
  stats: Stats,
  name: string,
  options: AttributeOptions = {},
): { value: number | undefined; text: string } {
  const attribute = sde.attribute(sde.attributeId(name) ?? 0);
  const value = attribute && (attributesOf(stats, options)?.get(attribute.id) ?? options.fallback);
  if (attribute === undefined || value === undefined) return { value: undefined, text: "–" };
  const { decimals, fixed, grouping, rounding } = options;
  const format = { decimals, fixed, grouping, rounding };
  const text = options.format?.(value, format) ?? formatAttribute(sde, attribute.id, value, format);
  return { value, text };
}

function displayNameOf(sde: Sde, name: string): string | undefined {
  return sde.attribute(sde.attributeId(name) ?? 0)?.displayName;
}

function hasEffect(sde: Sde, type: SdeType | undefined, name: string): boolean {
  return [...(type?.effectIds ?? [])].some((id) => sde.effect(id)?.name === name);
}

function singleLine(icon: string, text: string): ModuleLine {
  return { kind: "attribute", icon, lines: [text] };
}

function attributeLine(
  ctx: Context,
  name: string,
  {
    hideZero = false,
    layout = valueFirst,
    ...options
  }: Omit<AttributeOptions, "of"> & { hideZero?: boolean; layout?: Layout } = {},
): ModuleLine[] {
  const { value, text } = readAttr(ctx.sde, ctx.stats, name, { of: ctx.itemRef, ...options });
  if (value === undefined || (hideZero && !value)) return [];
  return [singleLine(name, layout(text, displayNameOf(ctx.sde, name)))];
}

function rangeLines(
  ctx: Context,
  optimalName: string,
  falloff: string | undefined,
  label: string,
  falloffLabel = label,
): ModuleLine[] {
  const optimal = readAttr(ctx.sde, ctx.stats, optimalName, { of: ctx.itemRef, decimals: 0, format: range });
  const total = readAttr(ctx.sde, ctx.stats, falloff ?? optimalName, {
    of: ctx.itemRef,
    decimals: 0,
    format: (value, format) => range(value + (optimal.value ?? 0), format),
  });

  if (falloff === undefined || (total.value ?? 0) <= 1) {
    return [singleLine("maxRange", `${label} within ${optimal.text}`)];
  }

  return [
    {
      kind: "attribute",
      icon: "maxRange",
      lines: [`${falloffLabel} within ${total.text}`, `Optimal range within ${optimal.text}`],
    },
  ];
}

function effectRangeLines(ctx: Context, effectId: number, label = "Range", falloffLabel?: string): ModuleLine[] {
  const effect = ctx.sde.effect(effectId);
  const optimal = ctx.sde.attribute(effect?.rangeAttributeId ?? 0)?.name;
  if (effect === undefined || optimal === undefined) return [];
  const falloff = falloffOverrides.has(effect.name)
    ? falloffOverrides.get(effect.name)
    : ctx.sde.attribute(effect.falloffAttributeId ?? 0)?.name;

  return rangeLines(ctx, optimal, falloff, label, falloffLabel);
}

function activationRangeLines(ctx: Context, label?: string, falloffLabel?: string): ModuleLine[] {
  const effectId = ctx.type?.defaultEffectId;
  if (effectId === undefined) return [];
  return effectRangeLines(ctx, effectId, label, falloffLabel);
}

function flightRangeOf(ctx: Context): string | undefined {
  const velocity = readAttr(ctx.sde, ctx.stats, "maxVelocity", { of: ctx.itemRef, charge: true }).value;
  const flightTime = readAttr(ctx.sde, ctx.stats, "explosionDelay", { of: ctx.itemRef, charge: true }).value;
  const targetRange =
    readAttr(ctx.sde, ctx.stats, "maxFOFTargetRange", { of: ctx.itemRef, charge: true }).value ?? Infinity;
  if (!velocity || !flightTime) return undefined;
  return range(Math.min((velocity * flightTime) / 1000, targetRange), { decimals: 0 });
}

function flightRangeLines(ctx: Context): ModuleLine[] {
  const flightRange = flightRangeOf(ctx);
  return flightRange === undefined ? [] : [singleLine("maxRange", `Range within ${flightRange}`)];
}

function perCycleLines(
  ctx: Context,
  name: string,
  label: string,
  { charge = false, decimals = 0 }: { charge?: boolean; decimals?: number } = {},
): ModuleLine[] {
  const amount = readAttr(ctx.sde, ctx.stats, name, {
    of: ctx.itemRef,
    charge,
    decimals,
    fixed: true,
    format: formatNumber,
  });
  const duration = readAttr(ctx.sde, ctx.stats, "duration", { of: ctx.itemRef, format: unit("s", 1000) });
  if (amount.value === undefined) return [];
  return [singleLine(name, `${amount.text} ${label} per ${duration.text}`)];
}

function damagePerSecondLines(ctx: Context, icon: string, decimals = 1): ModuleLine[] {
  const spool = readAttr(ctx.sde, ctx.stats, "damageMultiplierBonusMax", { of: ctx.itemRef }).value;
  const dps = readAttr(ctx.sde, ctx.stats, "damagePerSecondWithoutReload", {
    of: ctx.itemRef,
    decimals,
    fixed: true,
    fallback: 0,
    format: (value, format) =>
      spool && value
        ? `${formatNumber(value / (1 + spool), format)}-${formatNumber(value, format)}`
        : formatNumber(value, format),
  });
  return [singleLine(icon, `Damage Per Second ${dps.text}`)];
}

const damageAttributes = ["emDamage", "thermalDamage", "kineticDamage", "explosiveDamage"] as const;

function damageTypesLines(
  ctx: Context,
  { charge = false, multiplier = 1 }: { charge?: boolean; multiplier?: number } = {},
): ModuleLine[] {
  const damages = damageAttributes
    .map((name) => ({
      name,
      value: readAttr(ctx.sde, ctx.stats, name, { of: ctx.itemRef, charge }).value,
      displayName: displayNameOf(ctx.sde, name),
    }))
    .filter((damage) => damage.value)
    .map(({ name, value = 0, displayName }) => ({ name, displayName, text: hp(value * multiplier, { decimals: 0 }) }));

  const [first] = damages;
  if (first === undefined) return [];
  if (damages.length === 1) {
    return [singleLine(first.name, `${first.text} ${first.displayName}`)];
  }

  return [
    {
      kind: "damage",
      label: "Damage caused",
      values: damages.map(({ name, text }) => ({ icon: name, text })),
    },
  ];
}

function damageLines(ctx: Context): ModuleLine[] {
  const spool = readAttr(ctx.sde, ctx.stats, "damageMultiplierBonusMax", { of: ctx.itemRef }).value ?? 0;
  const multiplier = (readAttr(ctx.sde, ctx.stats, "damageMultiplier", { of: ctx.itemRef }).value ?? 1) * (1 + spool);
  return damageTypesLines(ctx, { charge: true, multiplier });
}

function trackingLines(ctx: Context): ModuleLine[] {
  return attributeLine(ctx, "trackingSpeed", { decimals: 2, fixed: true, layout: nameFirst, hideZero: true });
}

interface BonusValue {
  name: string;
  value: number | undefined;
  text: string;
  displayName: string | undefined;
}

function bonusValue(
  ctx: Context,
  name: string,
  { decimals = 0, fixed, format = percent }: Pick<AttributeOptions, "decimals" | "fixed" | "format"> = {},
): BonusValue {
  const { value, text } = readAttr(ctx.sde, ctx.stats, name, { of: ctx.itemRef, decimals, fixed, format });
  return { name, value, text, displayName: displayNameOf(ctx.sde, name) };
}

function bonusLine(ctx: Context, name: string): ModuleLine[] {
  return attributeLine(ctx, name, { decimals: 0, format: percent, hideZero: true });
}

function sensorStrengthLines(strengths: BonusValue[]): ModuleLine[] {
  const shown = strengths.filter(({ value }) => value);
  if (shown.length === 0) return [];
  return [
    {
      kind: "attribute",
      icon: "ECMResistance",
      lines: shown.map((strength) => `${strength.text} ${strength.displayName}`),
    },
  ];
}

function miningAmountLines(ctx: Context): ModuleLine[] {
  const amount = readAttr(ctx.sde, ctx.stats, "miningAmount", {
    of: ctx.itemRef,
    decimals: 0,
    grouping: false,
    format: unit(" m³"),
  });
  const duration = readAttr(ctx.sde, ctx.stats, "duration", { of: ctx.itemRef, decimals: 1, format: unit("s", 1000) });
  const rate = readAttr(ctx.sde, ctx.stats, "miningAmount", {
    of: ctx.itemRef,
    decimals: 1,
    fixed: true,
    format: (value, format) => unit(" m³/s")(value / ((duration.value ?? 0) / 1000), format),
  });
  return [singleLine("miningAmount", `${amount.text} per ${duration.text} (${rate.text})`)];
}

function resistanceLayers(ctx: Context) {
  const layers = [
    { label: "Shield", icon: "shieldCapacity", prefix: "shield" },
    { label: "Armor", icon: "armorHP", prefix: "armor" },
    { label: "Hull", icon: "hp", prefix: "hull" },
  ] as const;

  return layers.map(({ label, icon, prefix }) => ({
    label,
    icon,
    resistances: [
      `${prefix}EmDamageResonance`,
      `${prefix}ExplosiveDamageResonance`,
      `${prefix}KineticDamageResonance`,
      `${prefix}ThermalDamageResonance`,
    ].map((name) => {
      const { value, text } = readAttr(ctx.sde, ctx.stats, name, {
        of: ctx.itemRef,
        decimals: 1,
        fixed: true,
        fallback: 1,
        format: (resonance, format) => percent((1 - resonance) * 100, format),
      });
      return { name, value, text };
    }),
  }));
}

function dashedDamageLines(ctx: Context): ModuleLine[] {
  return damageAttributes.flatMap((name) =>
    attributeLine(ctx, name, { decimals: 0, format: hp, layout: dashed, hideZero: true }),
  );
}

const activationRange: LineGenerator = (ctx) => activationRangeLines(ctx);

const breacherPodLauncher: LineGenerator = (ctx) => {
  const dot = readAttr(ctx.sde, ctx.stats, "dotMaxDamagePerTick", {
    of: ctx.itemRef,
    charge: true,
    decimals: 1,
    fixed: true,
    format: formatNumber,
  });
  const duration = readAttr(ctx.sde, ctx.stats, "dotDuration", {
    of: ctx.itemRef,
    charge: true,
    decimals: 1,
    format: unit("s", 1000),
  });

  return [
    ...flightRangeLines(ctx),
    singleLine("launcherHardPointModifier", "Damage Per Second 0.0"),
    ...(dot.value !== undefined ? [singleLine("dotMaxDamagePerTick", `Damage Per Second ${dot.text}`)] : []),
    ...(duration.value !== undefined ? [singleLine("dotDuration", `Damage effect duration: ${duration.text}`)] : []),
  ];
};

const capacitorBooster: LineGenerator = (ctx) => perCycleLines(ctx, "capacitorBonus", "GJ", { charge: true });

const remoteCapacitorTransmitter: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...perCycleLines(ctx, "powerTransferAmount", "Points", { decimals: 2 }),
];

const cloak: LineGenerator = (ctx) =>
  attributeLine(ctx, "maxVelocityModifier", {
    decimals: 0,
    format: (value, format) => percent((value - 1) * 100, format),
  });

const commandBonus: LineGenerator = (ctx) =>
  attributeLine(ctx, "commandBonus", { decimals: 2, fixed: true, format: percent, layout: nameFirst });

const compressor: LineGenerator = (ctx) => {
  const maxRange = readAttr(ctx.sde, ctx.stats, "maxRange", { of: ctx.itemRef, decimals: 0, format: range });
  return [{ kind: "info", text: `Ships in your fleet have to be within ${maxRange.text} to use compression.` }];
};

const weaponDisruptor: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...bonusLine(ctx, "falloffBonus"),
  ...bonusLine(ctx, "maxRangeBonus"),
  ...bonusLine(ctx, "trackingSpeedBonus"),
  ...bonusLine(ctx, "missileVelocityBonus"),
  ...bonusLine(ctx, "explosionDelayBonus"),
  ...bonusLine(ctx, "aoeVelocityBonus"),
  ...bonusLine(ctx, "aoeCloudSizeBonus"),
];

const ecm: LineGenerator = (ctx) => {
  const options = { decimals: 1, fixed: true, format: formatNumber };
  return [
    ...activationRangeLines(ctx),
    ...sensorStrengthLines([
      bonusValue(ctx, "scanGravimetricStrengthBonus", options),
      bonusValue(ctx, "scanLadarStrengthBonus", options),
      bonusValue(ctx, "scanMagnetometricStrengthBonus", options),
      bonusValue(ctx, "scanRadarStrengthBonus", options),
    ]),
  ];
};

const energyNeutralizer: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...perCycleLines(ctx, "energyNeutralizerAmount", "GJ neutralized"),
];

const energyNosferatu: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...perCycleLines(ctx, "powerTransferAmount", "Points leeched"),
];

const maxVelocity: LineGenerator = (ctx) => {
  const velocity = readAttr(ctx.sde, ctx.stats, "maxVelocity", {
    decimals: 2,
    fixed: true,
    grouping: false,
    format: unit(" m/s"),
  });
  const running = ctx.state === "active" || ctx.state === "overload";
  return [singleLine("maxVelocity", `Max Velocity ${running ? "with" : "without"}: ${velocity.text}`)];
};

const miningRange: LineGenerator = (ctx) => {
  const turret = hasEffect(ctx.sde, ctx.type, "turretFitted");
  return activationRangeLines(ctx, turret ? "Optimal range" : "Range");
};

const mining: LineGenerator = (ctx) => {
  const turret = hasEffect(ctx.sde, ctx.type, "turretFitted");
  const crystals = readAttr(ctx.sde, ctx.stats, "chargeGroup1", { of: ctx.itemRef }).value !== undefined;
  return [
    ...miningRange(ctx),
    ...(turret && crystals ? damagePerSecondLines(ctx, "damageMultiplier") : []),
    ...miningAmountLines(ctx),
  ];
};

const missile: LineGenerator = (ctx) => {
  const flightRange = flightRangeOf(ctx);
  const launcher = hasEffect(ctx.sde, ctx.type, "launcherFitted");
  const rangePart: ModuleLine[] = launcher
    ? flightRange === undefined
      ? []
      : [{ kind: "attribute", icon: "maxRange", lines: ["Max flight range", flightRange] }]
    : flightRangeLines(ctx);

  return [...rangePart, ...damagePerSecondLines(ctx, "launcherHardPointModifier"), ...damageLines(ctx)];
};

const probeLauncher: LineGenerator = (ctx) => {
  const loaded = ctx.stats.items[ctx.itemRef]?.charge !== undefined;
  return [
    ...damagePerSecondLines(ctx, "launcherHardPointModifier", loaded ? 1 : 0),
    ...attributeLine(ctx, "baseSensorStrength", { charge: true, decimals: 0, layout: nameFirst, hideZero: true }),
  ];
};

const shieldBooster: LineGenerator = (ctx) => perCycleLines(ctx, "shieldBonus", "HP bonus");

const remoteShieldBooster: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...perCycleLines(ctx, "shieldBonus", "HP transported"),
];

const armorRepairer: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...perCycleLines(ctx, "armorDamageAmount", "HP repaired"),
];

const hullRepairer: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...perCycleLines(ctx, "structureDamageAmount", "HP"),
];

const resistance: LineGenerator = (ctx) => {
  const layers = resistanceLayers(ctx).filter(({ resistances }) => resistances.some(({ value }) => value !== 1));
  const withIcon = layers.length > 1;
  return layers.map((layer) => ({
    kind: "resistances",
    label: `${layer.label} damage resistance`,
    icon: withIcon ? layer.icon : undefined,
    values: layer.resistances.map(({ name, text }) => ({ icon: name, text })),
  }));
};

const damageControl: LineGenerator = (ctx) =>
  resistanceLayers(ctx).map((layer) => ({
    kind: "resistances",
    label: `${layer.label} damage resistance`,
    icon: layer.icon,
    values: layer.resistances.map(({ name, text }) => ({ icon: name, text })),
  }));

const resistanceBonus: LineGenerator = (ctx) => {
  const options = { decimals: 1 };
  const bonuses = [
    bonusValue(ctx, "emDamageResistanceBonus", options),
    bonusValue(ctx, "explosiveDamageResistanceBonus", options),
    bonusValue(ctx, "kineticDamageResistanceBonus", options),
    bonusValue(ctx, "thermalDamageResistanceBonus", options),
  ].filter((bonus) => bonus.value);

  const [first] = bonuses;
  if (first === undefined) return [];
  if (bonuses.length === 1) {
    return [singleLine(first.name, `${percent(first.value ?? 0, { decimals: 0 })} ${first.displayName}`)];
  }

  return [
    {
      kind: "bonuses",
      label: "Resistance Bonus:",
      values: bonuses.map(({ name, text }) => ({ icon: name, text })),
    },
  ];
};

const sensorBooster: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...bonusLine(ctx, "scanResolutionBonus"),
  ...bonusLine(ctx, "maxTargetRangeBonus"),
  ...sensorStrengthLines([
    bonusValue(ctx, "scanGravimetricStrengthPercent"),
    bonusValue(ctx, "scanLadarStrengthPercent"),
    bonusValue(ctx, "scanMagnetometricStrengthPercent"),
    bonusValue(ctx, "scanRadarStrengthPercent"),
  ]),
];

const targetPainter: LineGenerator = (ctx) => [...activationRangeLines(ctx), ...bonusLine(ctx, "signatureRadiusBonus")];

const signatureSuppressor: LineGenerator = (ctx) =>
  attributeLine(ctx, "signatureSuppressorSignatureRadiusBonusPassive", {
    decimals: 0,
    format: (value, format) => percent((1 - value) * 100, format),
  });

const smartbomb: LineGenerator = (ctx) => {
  const radius = readAttr(ctx.sde, ctx.stats, "empFieldRange", { of: ctx.itemRef, decimals: 0, format: range });
  return [singleLine("empFieldRange", `Area of Effect Radius ${radius.text}`), ...dashedDamageLines(ctx)];
};

const pointDefense: LineGenerator = (ctx) => [...activationRangeLines(ctx), ...damageLines(ctx)];

const doomsday: LineGenerator = (ctx) => dashedDamageLines(ctx);

const stasisWebifier: LineGenerator = (ctx) => {
  const reduction = readAttr(ctx.sde, ctx.stats, "speedFactor", {
    of: ctx.itemRef,
    decimals: 0,
    format: (value, format) => percent(-value, format),
  });
  return [
    ...activationRangeLines(ctx),
    singleLine("speedFactor", `Reduces target ship's velocity by ${reduction.text}`),
  ];
};

const trackingComputer: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...attributeLine(ctx, "falloffBonus", { decimals: 0, fallback: 0, format: percent, layout: nameFirst }),
  ...attributeLine(ctx, "maxRangeBonus", { decimals: 0, fallback: 0, format: percent, layout: nameFirst }),
  ...attributeLine(ctx, "trackingSpeedBonus", { decimals: 0, fallback: 0, format: percent, layout: nameFirst }),
];

const tractorBeam: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...attributeLine(ctx, "maxTractorVelocity", { decimals: 0, format: unit(" m/s") }),
];

const turret: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx, "Optimal range", "Falloff range"),
  ...damagePerSecondLines(ctx, "damageMultiplier"),
  ...damageLines(ctx),
  ...trackingLines(ctx),
];

const warpScrambler: LineGenerator = (ctx) => [
  ...activationRangeLines(ctx),
  ...attributeLine(ctx, "warpScrambleStrength", { decimals: 0, layout: nameFirst }),
];

const effectLines = new Map<string, LineGenerator[]>([
  ["adaptiveArmorHardener", [resistance]],
  ["armorRepair", [armorRepairer]],
  ["cargoScan", [activationRange]],
  ["ChainLightning", [turret]],
  ["cloaking", [cloak]],
  ["cloakingPrototype", [cloak]],
  ["cloakingWarpSafe", [cloak]],
  ["damageControl", [damageControl]],
  ["debuffLance", [doomsday]],
  ["doHacking", [activationRange]],
  ["doomsdayBeamDOT", [doomsday]],
  ["doomsdayConeDOT", [doomsday]],
  ["doomsdaySlash", [doomsday]],
  ["ECMBurstJammer", [ecm]],
  ["emergencyHullEnergizer", [damageControl]],
  ["empWave", [smartbomb]],
  ["energyNeutralizerFalloff", [energyNeutralizer]],
  ["energyNosferatuFalloff", [energyNosferatu]],
  ["entosisLink", [activationRange]],
  ["fueledArmorRepair", [armorRepairer]],
  ["fueledShieldBoosting", [shieldBooster]],
  ["gunneryMaxRangeFalloffTrackingSpeedBonus", [trackingComputer]],
  ["industrialItemCompression", [compressor]],
  ["lightningWeapon", [doomsday]],
  ["miningClouds", [mining]],
  ["miningLaser", [mining]],
  ["modifyActiveArmorResonancePostPercent", [resistanceBonus]],
  ["modifyActiveShieldResonancePostPercent", [resistanceBonus]],
  ["modifyArmorResonancePostPercent", [resistanceBonus]],
  ["modifyShieldResonancePostPercent", [resistanceBonus]],
  ["moduleBonusAfterburner", [maxVelocity]],
  ["moduleBonusIndustrialInvulnerability", [activationRange]],
  ["moduleBonusMicrowarpdrive", [maxVelocity]],
  ["moduleBonusWarfareLinkArmor", [activationRange]],
  ["moduleBonusWarfareLinkInfo", [activationRange]],
  ["moduleBonusWarfareLinkMining", [activationRange]],
  ["moduleBonusWarfareLinkShield", [activationRange]],
  ["moduleBonusWarfareLinkSkirmish", [activationRange]],
  ["moduleTitanEffectGenerator", [activationRange]],
  ["pointDefense", [pointDefense]],
  ["powerBooster", [capacitorBooster]],
  ["projectileFired", [turret]],
  ["remoteECMFalloff", [ecm]],
  ["remoteSensorBoostFalloff", [sensorBooster]],
  ["remoteSensorDampFalloff", [sensorBooster]],
  ["remoteTargetPaintFalloff", [targetPainter]],
  ["remoteWebifierFalloff", [stasisWebifier]],
  ["salvaging", [activationRange]],
  ["sensorBoosterActivePercentage", [sensorBooster]],
  ["shieldBoosting", [shieldBooster]],
  ["shipModuleAncillaryRemoteArmorRepairer", [armorRepairer]],
  ["shipModuleAncillaryRemoteShieldBooster", [activationRange]],
  ["shipModuleGuidanceDisruptor", [weaponDisruptor]],
  ["ShipModuleRemoteArmorMutadaptiveRepairer", [armorRepairer]],
  ["shipModuleRemoteArmorRepairer", [armorRepairer]],
  ["shipModuleRemoteCapacitorTransmitter", [remoteCapacitorTransmitter]],
  ["shipModuleRemoteHullRepairer", [hullRepairer]],
  ["shipModuleRemoteShieldBooster", [remoteShieldBooster]],
  ["shipModuleRemoteTrackingComputer", [trackingComputer]],
  ["shipModuleTrackingDisruptor", [weaponDisruptor]],
  ["shipScan", [activationRange]],
  ["signatureRadiusBonusOnline", [signatureSuppressor]],
  ["structureEnergyNeutralizerFalloff", [energyNeutralizer]],
  ["structureModuleEffectECM", [ecm]],
  ["structureModuleEffectStasisWebifier", [stasisWebifier]],
  ["structureRepair", [hullRepairer]],
  ["structureWarpScrambleBlockMWDWithNPCEffect", [warpScrambler]],
  ["superWeaponAmarr", [doomsday]],
  ["superWeaponCaldari", [doomsday]],
  ["superWeaponGallente", [doomsday]],
  ["superWeaponMinmatar", [doomsday]],
  ["targetAttack", [turret]],
  ["targetDisintegratorAttack", [turret]],
  ["tractorBeamCan", [tractorBeam]],
  ["useMissiles", [missile]],
  ["warpDisrupt", [warpScrambler]],
  ["warpDisruptSphere", [activationRange]],
  ["warpScrambleBlockMWDWithNPCEffect", [warpScrambler]],
]);

/** Tooltip lines of a group, in place of those from its effects. */
const groupLines = new Map<string, LineGenerator[]>([
  ["Breacher Pod Launchers", [breacherPodLauncher]],
  ["Citizen Mining Laser", [miningRange]],
  ["Flex Armor Hardener", []],
  ["Flex Shield Hardener", []],
  ["Gang Coordinator", [commandBonus]],
  ["Scan Probe Launcher", [probeLauncher]],
  ["Stasis Grappler", [activationRange]],
  ["Structure Disruption Battery", [activationRange]],
  ["Survey Probe Launcher", [probeLauncher]],
]);

/** Tooltip lines of a type, in place of those from its group. */
const typeLines = new Map<string, LineGenerator[]>([
  ["Standup Remote Sensor Dampener I", [sensorBooster]],
  ["Standup Target Painter I", [targetPainter]],
  ["Standup Weapon Disruptor I", [weaponDisruptor]],
]);

/** Structured tooltip lines from the effects of a fitted module. */
export function useModuleLines(itemRef: ItemRef, typeId: number, state: State): readonly ModuleLine[] {
  const sde = useSde();
  const stats = useStats();
  return useMemo(() => {
    const type = sde.type(typeId);
    const generators = new Set(
      typeLines.get(type?.name ?? "") ??
        groupLines.get(sde.group(type?.groupId ?? 0)?.name ?? "") ??
        [...(type?.effectIds ?? [])].flatMap((id) => effectLines.get(sde.effect(id)?.name ?? "") ?? []),
    );
    const ctx: Context = { sde, stats, itemRef, type, state };
    return [...generators].flatMap((generate) => generate(ctx));
  }, [sde, stats, itemRef, typeId, state]);
}

/** Structured tooltip lines for a drone in the drone bay. */
export function useDroneLines(itemRef: ItemRef, typeId: number): readonly ModuleLine[] {
  const sde = useSde();
  const stats = useStats();
  return useMemo(() => {
    const type = sde.type(typeId);
    const ctx: Context = { sde, stats, itemRef, type, state: "active" };
    const effectId = type?.defaultEffectId;
    const isMining = sde.group(type?.groupId ?? 0)?.name === "Mining Drone";
    const dps = readAttr(sde, stats, "damagePerSecondWithoutReload", {
      of: itemRef,
      decimals: 1,
      fixed: true,
      fallback: 0,
      format: damagePerSecond,
    });
    const bandwidth = readAttr(sde, stats, "droneBandwidthUsed", {
      of: itemRef,
      decimals: 1,
      format: unit(" Mbit/sec"),
    });

    return [
      ...(effectId !== undefined ? effectRangeLines(ctx, effectId) : []),
      singleLine("damageMultiplier", `Damage Per Second ${dps.text}`),
      ...damageTypesLines(ctx),
      ...(isMining ? miningAmountLines(ctx) : []),
      ...trackingLines(ctx),
      singleLine("droneBandwidthUsed", `Bandwidth Needed ${bandwidth.text}`),
    ];
  }, [sde, stats, itemRef, typeId]);
}

/** Structured tooltip lines for a fighter squadron. */
export function useFighterLines(itemRef: ItemRef, typeId: number, quantity: number): readonly ModuleLine[] {
  const sde = useSde();
  const stats = useStats();
  return useMemo(() => {
    const type = sde.type(typeId);
    const ctx: Context = { sde, stats, itemRef, type, state: "active" };
    const lines: ModuleLine[] = [];

    for (const ability of type?.fighterAbilities ?? []) {
      if (ability.slot === 1) continue;
      const { name = "", effectId } = sde.fighterAbility(ability.abilityId) ?? {};
      if (effectId === undefined) continue;
      const damage = abilityDamage.get(sde.effect(effectId)?.name ?? "");
      if (damage !== undefined) {
        const dps = readAttr(sde, stats, damage, {
          of: itemRef,
          decimals: 1,
          fixed: true,
          fallback: 0,
          format: (value, format) => damagePerSecond(value * quantity, format),
        });
        lines.push(singleLine("damageMultiplier", `${name} - Damage Per Second ${dps.text}`));
      }
      lines.push(...effectRangeLines(ctx, effectId, "Optimal range", "Falloff range"));
    }

    const targetRange = readAttr(sde, stats, "maxTargetRange", { of: itemRef, decimals: 0, format: range });
    const scanResolution = readAttr(sde, stats, "scanResolution", {
      of: itemRef,
      decimals: 1,
      fixed: true,
      format: unit(" mm"),
    });
    const signatureRadius = readAttr(sde, stats, "signatureRadius", {
      of: itemRef,
      decimals: 1,
      fixed: true,
      format: unit(" m"),
    });

    lines.push(
      singleLine("maxTargetRange", `Maximum Targeting Range: ${targetRange.text}`),
      singleLine("scanResolution", `Scan Resolution: ${scanResolution.text}`),
      singleLine("signatureRadius", `Signature Radius: ${signatureRadius.text}`),
    );
    return lines;
  }, [sde, stats, itemRef, typeId, quantity]);
}
