import type { Sde, SdeType } from "@eveshipfit/sde-loader";

import type { Fit, ItemRef, Rack, Slot, SlotType } from "../types.js";
import { acceptsCharge, canFit } from "./filters.js";
import { placementOf } from "./placement.js";

/** A numbered slot on one of a ship's racks. */
export type RackSlot = Extract<Slot, { type: Rack }>;

const movableSlots: readonly SlotType[] = ["high", "medium", "low", "rig", "service", "fighter_tube"];

/** Whether a fitted item can move to `slot`, swapping places with what is there. */
export function movesTo(fit: Fit, ref: ItemRef, slot: Slot): boolean {
  const item = fit.items[ref];
  if (item === undefined || !movableSlots.includes(item.slot.type) || slot.type !== item.slot.type) return false;
  return "index" in item.slot && "index" in slot && item.slot.index !== slot.index;
}

/** Whether `type` can be fitted in `slot` of `fit`, or loaded as a charge into the module already there. */
export function slotTakes(sde: Sde, fit: Fit, type: SdeType, slot: RackSlot): boolean {
  const place = placementOf(sde, type);
  if (place === undefined) return false;
  if (place.type === "charge") {
    const fitted = fit.items.find(
      (item) => item.slot.type === slot.type && "index" in item.slot && item.slot.index === slot.index,
    );
    const module = fitted && sde.type(fitted.type_id);
    return module !== undefined && acceptsCharge(sde, module, type);
  }
  const ship = sde.type(fit.ship.type_id);
  return (
    ship !== undefined &&
    place.type === slot.type &&
    (place.type !== "subsystem" || place.index === slot.index) &&
    canFit(sde, type, ship)
  );
}
