import type { Sde, SdeType } from "@eveshipfit/sde-loader";

import { droneRoom } from "./rules/drones.js";
import { firstFreeTube, squadronSize, tubeTakes } from "./rules/fighters.js";
import { acceptsCharge } from "./rules/filters.js";
import { modesOf } from "./rules/modes.js";
import {
  canMutate,
  completeRoll,
  mutatedDronesOf,
  mutatedTypeOf,
  rolledValues,
  type MutatedDrones,
  type MutationRoll,
} from "./rules/mutation.js";
import { firstFreeIndex, placementOf } from "./rules/placement.js";
import type { Stats } from "./stats.js";
import type { BaySlotType, Fit, FitItem, ItemRef, Slot, SlotType, State } from "./types.js";

// Edits never change the fit they are given; when nothing changes, they return that same fit.

export interface Placed {
  readonly fit: Fit;
  /** Where the item ended up; `undefined` when it did not fit. */
  readonly ref: ItemRef | undefined;
}

export function emptyFit(shipTypeId: number): Fit {
  return { ship: { type_id: shipTypeId }, items: [] };
}

/**
 * Put a type where EVE would: modules in the first free slot of their rack,
 * charges in every module that takes them, drones in their bay, and a full
 * squadron of fighters in the first free tube that takes them, else in their bay.
 * With `slot`, only that slot is tried, replacing what is there; the cargo
 * takes anything, and is the only way in for what goes nowhere else.
 */
export function fitType(sde: Sde, fit: Fit, stats: Stats, typeId: number, slot?: Slot): Placed {
  const nowhere = { fit, ref: undefined };
  const type = sde.type(typeId);
  const placement = type && placementOf(sde, type);
  if (type === undefined || placement === undefined) return nowhere;
  if (slot?.type === "cargo") {
    return addToStack(fit, { type_id: typeId, slot: { type: "cargo" }, quantity: 1, state: "offline" });
  }
  const launched = placement.type === "fighter_bay" && slot?.type === "fighter_tube";
  if (slot !== undefined && placement.type !== "charge" && slot.type !== placement.type && !launched) return nowhere;

  switch (placement.type) {
    case "high":
    case "medium":
    case "low":
    case "rig":
    case "service": {
      const index =
        slot === undefined ? firstFreeIndex(fit, placement.type, stats.slots[placement.type].total) : slotIndex(slot);
      if (index === undefined) return nowhere;
      return refit(fit, { type_id: typeId, slot: { type: placement.type, index }, state: "active" });
    }

    case "subsystem":
    case "implant":
    case "booster":
      if (placement.type !== "subsystem" && !stats.piloted) return nowhere;
      if (slot !== undefined && !sameSlot(slot, placement)) return nowhere;
      return refit(fit, { type_id: typeId, slot: placement, state: "active" });

    case "charge": {
      const modules = fit.items
        .map((item, ref) => ({ item, ref }))
        .filter(({ item }) => !bays.includes(item.slot.type))
        .filter(({ item }) => slot === undefined || sameSlot(item.slot, slot))
        .filter(({ item }) => {
          const module = sde.type(item.type_id);
          return module !== undefined && acceptsCharge(sde, module, type);
        });
      if (modules.length === 0) return nowhere;

      let loaded = fit;
      for (const { ref } of modules) loaded = setCharge(loaded, ref, typeId);
      return { fit: loaded, ref: modules[0]!.ref };
    }

    case "drone_bay": {
      const state = droneRoom(sde, stats, type) > 0 ? "active" : "offline";
      return addToStack(fit, { type_id: typeId, slot: { type: "drone_bay" }, quantity: 1, state });
    }

    case "fighter_bay": {
      const quantity = squadronSize(sde, type);
      const index = slot === undefined ? firstFreeTube(sde, fit, stats, type) : slotIndex(slot);
      if (index === undefined) {
        return addToStack(fit, { type_id: typeId, slot: { type: "fighter_bay" }, quantity, state: "offline" });
      }
      if (!tubeTakes(sde, fit, stats, type, index)) return nowhere;
      return refit(fit, { type_id: typeId, slot: { type: "fighter_tube", index }, quantity, state: "active" });
    }

    case "cargo":
      return nowhere;
  }
}

/**
 * Like `fitType`, for a type taken from a bay: it leaves that bay, as in EVE,
 * and what it replaces goes back in. A charge stays there, as the reload for
 * what it loaded into. A squadron of fighters takes no more than the bay has.
 * Without the type in that bay, back into that bay, or when nothing changes, it goes nowhere.
 */
export function fitFrom(sde: Sde, fit: Fit, stats: Stats, bay: BaySlotType, typeId: number, slot?: Slot): Placed {
  const nowhere = { fit, ref: undefined };
  const type = sde.type(typeId);
  const inBay = bayQuantity(fit, bay, typeId);
  if (slot?.type === bay || type === undefined || inBay === 0) return nowhere;
  const placed = fitType(sde, fit, stats, typeId, slot);
  if (placed.ref === undefined || placed.fit === fit || placed.fit.items[placed.ref]!.slot.type === bay) return nowhere;
  const placement = placementOf(sde, type)?.type;
  if (placement === "charge") return placed;

  // A squadron goes in whole, on its own or onto a stack in the fighter bay; it is cut down to what the bay has.
  const added = placement === "fighter_bay" ? squadronSize(sde, type) : 1;
  const taken = Math.min(added, inBay);
  let next = placed.fit;
  if (taken < added) next = setQuantity(next, placed.ref, (next.items[placed.ref]!.quantity ?? 1) - (added - taken));
  const item = next.items[placed.ref]!;

  next = setBayQuantity(sde, next, stats, bay, typeId, inBay - taken);
  // Fitting into a slot replaces what is there in place, so it goes back in the bay after the bay gave up its own.
  const replaced = fit.items[placed.ref];
  if (replaced !== undefined && !bays.includes(item.slot.type) && sameSlot(replaced.slot, item.slot)) {
    next = putInBay(next, replaced, bay);
  }
  return { fit: next, ref: next.items.indexOf(item) };
}

/**
 * Like `fitFrom`, for one item of a bay as it is: a mutated one keeps its roll,
 * as a module where `fitType` would put its unmutated type, or as a drone in the
 * drone bay, and what it replaces goes back in the bay. With `keep`, it also stays there.
 */
export function fitBayItem(sde: Sde, fit: Fit, stats: Stats, ref: ItemRef, slot?: Slot, keep = false): Placed {
  const nowhere = { fit, ref: undefined };
  const item = fit.items[ref];
  if (item === undefined || !bays.includes(item.slot.type)) return nowhere;
  const bay = item.slot.type as BaySlotType;
  if (item.mutation === undefined) {
    return keep ? fitType(sde, fit, stats, item.type_id, slot) : fitFrom(sde, fit, stats, bay, item.type_id, slot);
  }

  const { mutation } = item;
  const base = sde.type(mutation.base);
  const placement = base && placementOf(sde, base)?.type;
  if (base === undefined || placement === undefined || placement === bay || slot?.type === bay) return nowhere;
  const left = keep ? fit : setQuantity(fit, ref, (item.quantity ?? 1) - 1);

  if (placement === "drone_bay") {
    if ((slot !== undefined && slot.type !== "drone_bay") || stats.droneBay.total === 0) return nowhere;
    const state = droneRoom(sde, stats, base) > 0 ? "active" : "offline";
    return append(left, { type_id: item.type_id, slot: { type: "drone_bay" }, quantity: 1, state, mutation });
  }
  if (!copiedRacks.some((rack) => rack === placement)) return nowhere;

  const placed = fitType(sde, left, stats, base.id, slot);
  if (placed.ref === undefined) return nowhere;
  // Whatever was in that slot, even the unmutated type, goes back in the bay.
  const replaced = left.items[placed.ref];
  const { slot: into, state } = placed.fit.items[placed.ref]!;
  let next = update(placed.fit, placed.ref, () => ({ type_id: item.type_id, slot: into, state, mutation }));
  if (replaced !== undefined) next = putInBay(next, replaced, bay);
  return { fit: next, ref: placed.ref };
}

/**
 * Put fitted items in a bay, as EVE's Unfit does, without the charge they hold;
 * with `keep`, they also stay where they are. Only what `goesInBay` there moves.
 */
export function moveToBay(fit: Fit, bay: BaySlotType, refs: readonly ItemRef[], keep = false): Fit {
  // From the last ref down, so removing one leaves the refs before it as they are.
  let next = fit;
  for (const ref of [...new Set(refs)].toSorted((a, b) => b - a)) {
    const item = fit.items[ref];
    if (item === undefined || !goesInBay(item, bay)) continue;
    next = putInBay(keep ? next : remove(next, ref), item, bay);
  }
  return next;
}

/**
 * Whether an item of a fit can go in a bay: anything into the cargo but a
 * structure's service module; a launched squadron into the fighter bay.
 */
export function goesInBay(item: FitItem, bay: BaySlotType): boolean {
  if (bay === "fighter_bay") return item.slot.type === "fighter_tube";
  return bay === "cargo" && !["cargo", "service"].includes(item.slot.type);
}

/** How many of a type, unmutated, are in a bay. */
function bayQuantity(fit: Fit, bay: BaySlotType, typeId: number): number {
  return fit.items
    .filter((item) => item.slot.type === bay && item.type_id === typeId && item.mutation === undefined)
    .reduce((total, item) => total + (item.quantity ?? 1), 0);
}

function setBayQuantity(sde: Sde, fit: Fit, stats: Stats, bay: BaySlotType, typeId: number, quantity: number): Fit {
  if (bay === "drone_bay") return setDroneQuantity(sde, fit, stats, typeId, quantity);
  return setStackQuantity(fit, bay, typeId, quantity);
}

/** An item, without its charge, offline on the stack of its type in a bay; a mutated one keeps a place of its own. */
function putInBay(fit: Fit, item: FitItem, bay: BaySlotType): Fit {
  const { charge: _, ...rest } = item;
  const stored: FitItem = { ...rest, slot: { type: bay }, quantity: rest.quantity ?? 1, state: "offline" };
  return stored.mutation === undefined ? addToStack(fit, stored).fit : append(fit, stored).fit;
}

const bays: readonly SlotType[] = ["cargo", "drone_bay", "fighter_bay"];

const movableRacks: readonly SlotType[] = ["high", "medium", "low", "rig", "service", "fighter_tube"];

/** Move an item to another slot of its rack, swapping places with what is there. */
export function move(fit: Fit, ref: ItemRef, slot: Slot): Fit {
  const item = fit.items[ref];
  if (item === undefined || !movableRacks.includes(item.slot.type)) return fit;
  if (slot.type !== item.slot.type || sameSlot(slot, item.slot)) return fit;

  const other = fit.items.findIndex((existing) => sameSlot(existing.slot, slot));
  let items = fit.items.with(ref, { ...item, slot });
  if (other !== -1) items = items.with(other, { ...fit.items[other]!, slot: item.slot });
  return { ...fit, items };
}

const copiedRacks: readonly SlotType[] = ["high", "medium", "low", "rig", "service"];

/** Copy a module to another slot of its rack, replacing what is there. */
export function copy(fit: Fit, ref: ItemRef, slot: Slot): Fit {
  const item = fit.items[ref];
  if (item === undefined || !copiedRacks.includes(item.slot.type)) return fit;
  if (slot.type !== item.slot.type || sameSlot(slot, item.slot)) return fit;
  return putInSlot(fit, { ...item, slot }).fit;
}

const typedRacks: readonly SlotType[] = [...copiedRacks, "implant", "booster"];

/** Swap a module, implant or booster for another type that goes in its slot, keeping its state, and its charge when the new one takes it. */
export function setType(sde: Sde, fit: Fit, stats: Stats, ref: ItemRef, typeId: number): Fit {
  const item = fit.items[ref];
  if (item === undefined || item.type_id === typeId || !typedRacks.includes(item.slot.type)) return fit;
  const placed = fitType(sde, fit, stats, typeId, item.slot);
  if (placed.ref === undefined) return fit;

  const module = sde.type(typeId);
  const charge = item.charge && sde.type(item.charge.type_id);
  const keepsCharge = module !== undefined && charge !== undefined && acceptsCharge(sde, module, charge);
  return update(placed.fit, placed.ref, (swapped) => ({
    ...swapped,
    state: item.state,
    ...(keepsCharge && { charge: item.charge }),
  }));
}

/** Mutate a module, or with `undefined` turn it back. */
export function setMutation(sde: Sde, fit: Fit, ref: ItemRef, roll: MutationRoll | undefined): Fit {
  const item = fit.items[ref];
  if (item === undefined) return fit;
  if (roll === undefined) {
    if (item.mutation === undefined) return fit;
    const { mutation, ...rest } = item;
    return update(fit, ref, () => ({ ...rest, type_id: mutation.base }));
  }

  const base = sde.type(item.mutation?.base ?? item.type_id);
  const typeId = mutatedTypeOf(sde, roll.base, roll.mutaplasmid);
  const type = typeId === undefined ? undefined : sde.type(typeId);
  if (base?.id !== roll.base || !canMutate(sde, base) || type === undefined) return fit;

  const { attributes } = completeRoll(sde, roll);
  const rolled = rolledValues(item.mutation?.attributes);
  const same =
    item.type_id === type.id &&
    rolled.size === Object.keys(attributes).length &&
    Object.entries(attributes).every(([id, value]) => rolled.get(Number(id)) === value);
  if (same) return fit;

  const charge = item.charge && sde.type(item.charge.type_id);
  const keepsCharge = charge !== undefined && acceptsCharge(sde, type, charge);
  const { charge: _, ...module } = item;
  return update(fit, ref, () => ({
    ...module,
    ...(keepsCharge && { charge: item.charge }),
    type_id: type.id,
    mutation: { base: roll.base, attributes },
  }));
}

/**
 * Mutate an item in the cargo, or with `undefined` turn it back. A mutaplasmid mutates one
 * item, so mutating takes one off a stack of the unmutated type; turned back, it goes onto
 * the stack of its type. Gives where the item is then. The drone bay has its own, per row.
 */
export function setBayItemMutation(sde: Sde, fit: Fit, ref: ItemRef, roll: MutationRoll | undefined): Placed {
  const nowhere = { fit, ref: undefined };
  const item = fit.items[ref];
  if (item === undefined || !bays.includes(item.slot.type) || item.slot.type === "drone_bay") return nowhere;
  if (roll === undefined) {
    if (item.mutation === undefined) return nowhere;
    return addToStack(remove(fit, ref), setMutation(sde, fit, ref, undefined).items[ref]!);
  }

  const quantity = item.quantity ?? 1;
  if (item.mutation !== undefined || quantity === 1) {
    const next = setMutation(sde, fit, ref, roll);
    return next.items[ref]!.mutation === undefined ? nowhere : { fit: next, ref };
  }
  const one = setMutation(sde, { ...fit, items: [{ ...item, quantity: 1 }] }, 0, roll).items[0]!;
  if (one.mutation === undefined) return nowhere;
  return append(setQuantity(fit, ref, quantity - 1), one);
}

/** Mutate stacks of drones with one roll, or with `undefined` turn them back. */
export function setDronesMutation(sde: Sde, fit: Fit, refs: readonly ItemRef[], roll: MutationRoll | undefined): Fit {
  return refs.reduce((next, ref) => setMutation(sde, next, ref, roll), fit);
}

/** One more mutated drone, launched while there is room. */
export function addMutatedDrone(sde: Sde, fit: Fit, stats: Stats, roll: MutationRoll): Placed {
  const base = sde.type(roll.base);
  const typeId = mutatedTypeOf(sde, roll.base, roll.mutaplasmid);
  if (base === undefined || typeId === undefined || !canMutate(sde, base) || stats.droneBay.total === 0) {
    return { fit, ref: undefined };
  }
  return append(fit, {
    type_id: typeId,
    slot: { type: "drone_bay" },
    quantity: 1,
    state: droneRoom(sde, stats, base) > 0 ? "active" : "offline",
    mutation: { base: roll.base, attributes: completeRoll(sde, roll).attributes },
  });
}

/** The roll of each drone mutated from `base`, in the order of `mutatedDronesOf`. */
export function setMutatedDrones(sde: Sde, fit: Fit, base: number, rolls: readonly MutationRoll[]): Fit {
  const drones = mutatedDronesOf(sde, fit, base);
  return drones ? writeDrones(sde, fit, drones, rolls, drones.active) : fit;
}

/** Of the drones mutated from `base`, launch the first `count`. */
export function setActiveMutatedDrones(sde: Sde, fit: Fit, base: number, count: number): Fit {
  const drones = mutatedDronesOf(sde, fit, base);
  return drones ? writeDrones(sde, fit, drones, drones.rolls, count) : fit;
}

/** How many drones are mutated from `base`; new ones copy the last roll and are launched while there is room. */
export function setMutatedDroneQuantity(sde: Sde, fit: Fit, stats: Stats, base: number, quantity: number): Fit {
  const type = sde.type(base);
  const drones = mutatedDronesOf(sde, fit, base);
  if (type === undefined || drones === undefined || !Number.isSafeInteger(quantity)) return fit;
  const { rolls, active } = drones;
  if (quantity <= rolls.length) return writeDrones(sde, fit, drones, rolls.slice(0, Math.max(0, quantity)), active);

  const added = quantity - rolls.length;
  const launched = Math.min(added, droneRoom(sde, stats, type));
  const copies = (count: number) => Array.from({ length: count }, () => rolls.at(-1)!);
  const grown = [...rolls.slice(0, active), ...copies(launched), ...rolls.slice(active), ...copies(added - launched)];
  return writeDrones(sde, fit, drones, grown, active + launched);
}

/** The drones become stacks of the same roll and state, where the first one was. */
function writeDrones(sde: Sde, fit: Fit, drones: MutatedDrones, rolls: readonly MutationRoll[], count: number): Fit {
  const active = Math.max(0, Math.min(count, rolls.length));
  const stacks: FitItem[] = [];
  for (const [index, roll] of rolls.entries()) {
    const typeId = mutatedTypeOf(sde, roll.base, roll.mutaplasmid);
    if (typeId === undefined) return fit;
    const drone: FitItem = {
      type_id: typeId,
      slot: { type: "drone_bay" },
      quantity: 1,
      state: index < active ? "active" : "offline",
      mutation: { base: roll.base, attributes: completeRoll(sde, roll).attributes },
    };
    const last = stacks.at(-1);
    if (last !== undefined && sameDrone(last, drone))
      stacks[stacks.length - 1] = { ...last, quantity: last.quantity! + 1 };
    else stacks.push(drone);
  }

  const typeId = fit.items[drones.refs[0]!]!.type_id;
  const unchanged =
    active === drones.active &&
    rolls.length === drones.rolls.length &&
    stacks.every(({ type_id }) => type_id === typeId) &&
    rolls.every(
      (roll, index) =>
        JSON.stringify(completeRoll(sde, roll).attributes) === JSON.stringify(drones.rolls[index]!.attributes),
    );
  if (unchanged) return fit;

  const items = fit.items.flatMap((item, ref) => {
    if (ref === drones.refs[0]) return stacks;
    return drones.refs.includes(ref) ? [] : [item];
  });
  return { ...fit, items };
}

function sameDrone(a: FitItem, b: FitItem): boolean {
  return a.type_id === b.type_id && a.state === b.state && rollKey(a) === rollKey(b);
}

function rollKey(item: FitItem): string {
  return JSON.stringify(Object.fromEntries(rolledValues(item.mutation?.attributes)));
}

export function remove(fit: Fit, ...refs: ItemRef[]): Fit {
  const items = fit.items.filter((_, ref) => !refs.includes(ref));
  return items.length === fit.items.length ? fit : { ...fit, items };
}

export function setState(fit: Fit, ref: ItemRef, state: State): Fit {
  return update(fit, ref, (item) => (item.state === state ? item : { ...item, state }));
}

export function setCharge(fit: Fit, ref: ItemRef, chargeTypeId: number | undefined): Fit {
  return update(fit, ref, (item) => {
    if (item.charge?.type_id === chargeTypeId) return item;
    if (chargeTypeId !== undefined) return { ...item, charge: { type_id: chargeTypeId } };
    const { charge: _, ...unloaded } = item;
    return unloaded;
  });
}

/** A quantity of zero removes the item. */
export function setQuantity(fit: Fit, ref: ItemRef, quantity: number): Fit {
  if (quantity <= 0) return remove(fit, ref);
  return update(fit, ref, (item) => ((item.quantity ?? 1) === quantity ? item : { ...item, quantity }));
}

/** Of the drones of a type in the drone bay, make `count` active and the rest offline. */
export function setActiveDrones(fit: Fit, typeId: number, count: number): Fit {
  const { total } = dronesOf(fit, typeId);
  return splitDrones(fit, typeId, total, count);
}

/** How many drones of a type are in the drone bay; new ones are active while there is room, offline ones go first. */
export function setDroneQuantity(sde: Sde, fit: Fit, stats: Stats, typeId: number, quantity: number): Fit {
  const type = sde.type(typeId);
  const { total, active } = dronesOf(fit, typeId);
  if (type === undefined || !Number.isSafeInteger(quantity)) return fit;
  if (quantity <= total) return splitDrones(fit, typeId, quantity, Math.min(active, quantity));
  return splitDrones(fit, typeId, quantity, active + Math.min(quantity - total, droneRoom(sde, stats, type)));
}

function dronesOf(fit: Fit, typeId: number): { refs: ItemRef[]; total: number; active: number } {
  const refs = fit.items.flatMap((item, ref) =>
    item.slot.type === "drone_bay" && item.type_id === typeId ? [ref] : [],
  );
  let total = 0;
  let active = 0;
  for (const ref of refs) {
    const { quantity = 1, state } = fit.items[ref]!;
    total += quantity;
    if (state === "active") active += quantity;
  }
  return { refs, total, active };
}

/** The stacks of a type become one active and one offline stack, where the first one was. */
function splitDrones(fit: Fit, typeId: number, quantity: number, count: number): Fit {
  const before = dronesOf(fit, typeId);
  const total = Math.max(0, quantity);
  const active = Math.max(0, Math.min(count, total));
  if (before.refs.length === 0 || (total === before.total && active === before.active)) return fit;

  const split: FitItem[] = [];
  if (active > 0) split.push({ type_id: typeId, slot: { type: "drone_bay" }, quantity: active, state: "active" });
  if (active < total) {
    split.push({ type_id: typeId, slot: { type: "drone_bay" }, quantity: total - active, state: "offline" });
  }
  const items = fit.items.flatMap((item, ref) => {
    if (ref === before.refs[0]) return split;
    return before.refs.includes(ref) ? [] : [item];
  });
  return { ...fit, items };
}

/** The cargo stacks of a type become one stack of `quantity`, where the first one was. */
export function setCargoQuantity(fit: Fit, typeId: number, quantity: number): Fit {
  return setStackQuantity(fit, "cargo", typeId, quantity);
}

/** The fighter bay stacks of a type become one stack of `quantity`, where the first one was. */
export function setFighterBayQuantity(fit: Fit, typeId: number, quantity: number): Fit {
  return setStackQuantity(fit, "fighter_bay", typeId, quantity);
}

/** How many fighters a squadron in a tube has, up to a full squadron; none removes it. */
export function setSquadronSize(sde: Sde, fit: Fit, ref: ItemRef, size: number): Fit {
  const item = fit.items[ref];
  const type = item && sde.type(item.type_id);
  if (item?.slot.type !== "fighter_tube" || type === undefined || !Number.isSafeInteger(size)) return fit;
  return setQuantity(fit, ref, Math.min(size, squadronSize(sde, type)));
}

function setStackQuantity(fit: Fit, slot: SlotType, typeId: number, quantity: number): Fit {
  const refs = fit.items.flatMap((item, ref) => (item.slot.type === slot && item.type_id === typeId ? [ref] : []));
  const [first, ...rest] = refs;
  if (first === undefined || !Number.isSafeInteger(quantity)) return fit;
  return setQuantity(remove(fit, ...rest), first, quantity);
}

export function setName(fit: Fit, name: string): Fit {
  return fit.name === name ? fit : { ...fit, name };
}

/** Only to a mode of the fit's ship. */
export function setMode(sde: Sde, fit: Fit, modeTypeId: number): Fit {
  if (fit.ship.mode === modeTypeId || !shipModes(sde, fit).some(({ id }) => id === modeTypeId)) return fit;
  return { ...fit, ship: { ...fit.ship, mode: modeTypeId } };
}

/** The fit in a mode of its ship: the one it is in, else the one EVE starts in; in none for a ship without modes. */
export function withMode(sde: Sde, fit: Fit): Fit {
  const modes = shipModes(sde, fit);
  if (modes.some(({ id }) => id === fit.ship.mode)) return fit;
  if (modes[0] !== undefined) return { ...fit, ship: { ...fit.ship, mode: modes[0].id } };
  if (fit.ship.mode === undefined) return fit;
  const { mode: _, ...ship } = fit.ship;
  return { ...fit, ship };
}

function shipModes(sde: Sde, fit: Fit): readonly SdeType[] {
  const ship = sde.type(fit.ship.type_id);
  return ship === undefined ? [] : modesOf(sde, ship);
}

function update(fit: Fit, ref: ItemRef, change: (item: FitItem) => FitItem): Fit {
  const item = fit.items[ref];
  if (item === undefined) return fit;
  const changed = change(item);
  return changed === item ? fit : { ...fit, items: fit.items.with(ref, changed) };
}

function append(fit: Fit, item: FitItem): Placed {
  return { fit: { ...fit, items: [...fit.items, item] }, ref: fit.items.length };
}

function putInSlot(fit: Fit, item: FitItem): Placed {
  const ref = fit.items.findIndex((existing) => sameSlot(existing.slot, item.slot));
  if (ref === -1) return append(fit, item);
  return { fit: { ...fit, items: fit.items.with(ref, item) }, ref };
}

/** Like `putInSlot`, but the same type already there stays as it is. */
function refit(fit: Fit, item: FitItem): Placed {
  const ref = fit.items.findIndex((existing) => sameSlot(existing.slot, item.slot));
  const existing = fit.items[ref];
  if (existing?.type_id === item.type_id && (existing.quantity ?? 1) === (item.quantity ?? 1)) return { fit, ref };
  return putInSlot(fit, item);
}

/** Drones, fighters and cargo of the same type and state share a stack. */
function addToStack(fit: Fit, item: FitItem): Placed {
  const ref = fit.items.findIndex(
    (existing) =>
      existing.slot.type === item.slot.type && existing.type_id === item.type_id && existing.state === item.state,
  );
  if (ref === -1) return append(fit, item);
  return { fit: setQuantity(fit, ref, (fit.items[ref]!.quantity ?? 1) + (item.quantity ?? 1)), ref };
}

function slotIndex(slot: Slot): number | undefined {
  return "index" in slot ? slot.index : undefined;
}

function sameSlot(a: Slot, b: Slot): boolean {
  return a.type === b.type && slotIndex(a) === slotIndex(b);
}
