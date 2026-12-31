import type { Fit } from "./types.js";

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
