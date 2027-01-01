import type { Sde } from "@eveshipfit/sde-loader";

export type Rounding = "down" | "up" | "nearest";

export interface NumberFormat {
  /** The most decimals to show. */
  decimals?: number;
  /** Keep trailing zeros. */
  fixed?: boolean;
  /** Group thousands with commas; on by default. */
  grouping?: boolean;
  /** To the nearest by default. */
  rounding?: Rounding;
}

function formatDecimal(value: number, decimals: number, fixed: boolean, grouping: boolean): string {
  if (!Number.isFinite(value)) return Number.isNaN(value) ? "NaN" : value < 0 ? "-∞" : "∞";

  const abs = Math.abs(value);
  let [intPart, fracPart] = toDecimalParts(abs, decimals);
  if (!fixed && fracPart !== "") fracPart = fracPart.replace(/0+$/, "");
  if (grouping && intPart.length > 3) intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  const negative = value < 0 && (intPart !== "0" || /[1-9]/.test(fracPart));
  const sign = negative ? "-" : "";
  return fracPart === "" ? `${sign}${intPart}` : `${sign}${intPart}.${fracPart}`;
}

function toDecimalParts(abs: number, decimals: number): [string, string] {
  const raw = abs.toFixed(decimals);
  if (!raw.includes("e")) {
    const [intPart = "0", fracPart = ""] = raw.split(".");
    return [intPart, fracPart];
  }
  // Numbers >= 1e21 are exact integers in IEEE-754 float64; expand scientific notation.
  const [mantissa = "0", exp = "0"] = raw.split("e");
  const [whole = "0", frac = ""] = mantissa.split(".");
  const zeros = Number(exp) - frac.length;
  return [`${whole}${frac}${"0".repeat(Math.max(0, zeros))}`, "0".repeat(decimals)];
}

function round(value: number, decimals: number, rounding: Rounding): number {
  const scale = 10 ** decimals;
  const scaled = value * scale;
  const nearest = Math.sign(scaled) * Math.round(Math.abs(scaled));
  // The SDE stores 32-bit floats: 0.2 comes out as 0.19999999, which should not round down to 0.1.
  if (rounding === "nearest" || Math.abs(scaled - nearest) <= Math.abs(scaled) * 1e-6) return nearest / scale;
  return (rounding === "down" ? Math.floor(scaled) : Math.ceil(scaled)) / scale;
}

export function formatNumber(
  value: number,
  { decimals = 2, fixed = false, grouping = true, rounding = "nearest" }: NumberFormat = {},
): string {
  return formatDecimal(round(value, decimals, rounding), decimals, fixed, grouping);
}

/** Like "1h 2m 3s". */
export function formatDuration(seconds: number, rounding: Rounding = "nearest"): string {
  const { hours, minutes, secs } = split(seconds, rounding);
  const parts = [hours && `${hours}h`, minutes && `${minutes}m`, secs && `${secs}s`].filter(Boolean);
  return parts.length === 0 ? "0s" : parts.join(" ");
}

/** Like "01:02:03". */
export function formatClock(seconds: number, rounding: Rounding = "nearest"): string {
  const { hours, minutes, secs } = split(seconds, rounding);
  return [hours, minutes, secs].map((part) => String(part).padStart(2, "0")).join(":");
}

function split(seconds: number, rounding: Rounding) {
  const total = round(seconds, 0, rounding);
  return { hours: Math.floor(total / 3600), minutes: Math.floor(total / 60) % 60, secs: total % 60 };
}

/** Dogma unit IDs whose values are shown differently from how they are stored. */
const Unit = {
  Meter: 1,
  Milliseconds: 101,
  InverseAbsolutePercent: 108,
  ModifierPercent: 109,
  InversedModifierPercent: 111,
  GroupId: 115,
  TypeId: 116,
  SizeClass: 117,
  AbsolutePercent: 127,
  Boolean: 137,
  Level: 140,
} as const;

const sizeClasses: Record<number, string> = { 1: "Small", 2: "Medium", 3: "Large", 4: "X-Large" };

/** An attribute's value the way EVE shows it: converted, rounded, with its unit. */
export function formatAttribute(sde: Sde, attributeId: number, value: number, format: NumberFormat = {}): string {
  const unit = sde.unit(sde.attribute(attributeId)?.unitId ?? 0);
  const number = (shown: number, suffix = unit?.displayName) =>
    suffix ? `${formatNumber(shown, format)} ${suffix}` : formatNumber(shown, format);

  switch (unit?.id) {
    case Unit.Meter:
      return value >= 10_000 ? number(value / 1000, "km") : number(value, "m");
    case Unit.Milliseconds:
      return number(value / 1000, "s");
    case Unit.InverseAbsolutePercent:
    case Unit.InversedModifierPercent:
      return number((1 - value) * 100, "%");
    case Unit.ModifierPercent:
      return number((value - 1) * 100, "%");
    case Unit.AbsolutePercent:
      return number(value * 100, "%");
    case Unit.GroupId:
      return sde.group(value)?.name ?? number(value, "");
    case Unit.TypeId:
      return sde.type(value)?.name ?? number(value, "");
    case Unit.SizeClass:
      return sizeClasses[value] ?? number(value, "");
    case Unit.Boolean:
      return value ? "Yes" : "No";
    case Unit.Level:
      return `Level ${formatNumber(value, format)}`;
    default:
      return number(value);
  }
}
