import {
  canMutate,
  goesInBay,
  movesTo,
  mutaplasmidsOf,
  mutationRollOf,
  nextState,
  rollMutation,
  slotTakes,
  switchedRacks,
  type FitStore,
  type ItemRef,
  type Rack,
  type RackSlot,
  type Slot,
} from "@eveshipfit/fitting";
import type { SdeType } from "@eveshipfit/sde-loader";
import { useRef } from "react";

import type { DragItem, InfoAnchor } from "../context.js";
import { useBrowse } from "./browse.js";
import { useDrag } from "./drag.js";
import { useFit, useFitStore, usePreview } from "./fit.js";
import { useShowInfo } from "./info.js";
import { useMutate } from "./mutate.js";
import { useCharges, useSde, useType } from "./sde.js";
import type { SlotContent } from "./slots.js";

export type TypeDrag = Extract<DragItem, { type: "type" }>;

/**
 * Fits a dragged type where `slot` says, else where EVE would; one taken from a bay leaves it, unless copied.
 * An item of a bay goes as it is, so a mutated one keeps its roll.
 */
export function fitDragged(
  store: FitStore,
  { typeId, from, ref }: TypeDrag,
  slot?: Slot,
  copy = false,
): ItemRef | undefined {
  if (ref !== undefined) return store.fitBayItem(ref, slot, copy);
  return from === undefined || copy ? store.fit(typeId, slot) : store.fitFrom(from, typeId, slot);
}

const rackNames: Record<Rack, string> = {
  high: "High Slot",
  medium: "Mid Slot",
  low: "Low Slot",
  rig: "Rig Slot",
  subsystem: "Subsystem Slot",
  service: "Service Slot",
};

export interface SlotActions {
  readonly slot: RackSlot;
  readonly type: SdeType | undefined;
  readonly empty: boolean;
  readonly mutated: boolean;
  readonly mutable: boolean;
  readonly chargeable: boolean;
  readonly chargeTypeId: number | undefined;
  readonly switchable: boolean;
  readonly activatable: boolean;
  /** Accessible label for the slot, like "Empty High Slot" or "200mm AutoCannon II, active". */
  readonly label: string | undefined;
  /** Cycles the module state; pass `true` to toggle overheating. Undefined if the slot cannot switch states. */
  readonly cycleState: ((overheat?: boolean) => void) | undefined;
  /** Toggles between online and offline; undefined if not switchable or offline-only. */
  readonly togglePower: (() => void) | undefined;
  /** Loads a charge into the module; undefined if empty or the module takes no charges. */
  readonly loadCharge: ((chargeTypeId: number) => void) | undefined;
  /** Unloads the loaded charge; undefined if no charge is loaded. */
  readonly removeCharge: (() => void) | undefined;
  /** Removes the fitted item from the slot; undefined if empty. */
  readonly unfit: (() => void) | undefined;
  /** Moves the fitted item into cargo; undefined if empty or the item cannot go in cargo. */
  readonly moveToCargo: (() => void) | undefined;
  /** Opens the item browser filtered to this slot's rack. */
  readonly browse: () => void;
  /** Opens item info for the fitted module; undefined if empty. */
  readonly showInfo: ((anchor?: InfoAnchor) => void) | undefined;
  /** Opens item info for the loaded charge; undefined if no charge is loaded. */
  readonly showChargeInfo: ((anchor?: InfoAnchor) => void) | undefined;
  /** Opens mutation for the fitted item (rolling a base mutation first if unmutated); undefined if not mutable. */
  readonly mutate: ((anchor?: InfoAnchor) => void) | undefined;
  /** Removes the mutation from the fitted item; undefined if not mutated. */
  readonly removeMutation: (() => void) | undefined;
  /** Whether a dragged item can be dropped onto this slot. */
  readonly canAccept: (drop: DragItem | undefined) => drop is Exclude<DragItem, { type: "hull" | "beacon" }>;
  /** Shows a live preview of dropping `drop` onto this slot (deduplicated while `drop` and `copy` are unchanged). */
  readonly previewDrop: (drop: DragItem | undefined, copy?: boolean) => void;
  /** Clears any drop preview shown by this slot. */
  readonly clearPreview: () => void;
  /** Applies a drop onto this slot and ends the drag; returns true if accepted. */
  readonly drop: (drop: DragItem | undefined, copy?: boolean) => boolean;
}

/** Headless actions and drop handling for a rack slot of the current fit. */
export function useSlotActions(
  rack: Rack,
  index: number,
  content: SlotContent | undefined,
  available: boolean,
): SlotActions {
  const store = useFitStore();
  const sde = useSde();
  const fit = useFit();
  const { show, clear } = usePreview();
  const { end } = useDrag();
  const { browse } = useBrowse();
  const { show: showInfo } = useShowInfo();
  const { show: showMutate } = useMutate();
  const shownPreview = useRef<{ drop: DragItem; copy: boolean }>(undefined);

  const item = content?.item;
  const stats = content?.stats;
  const ref = content?.ref;
  const type = useType(item?.type_id);
  const charges = useCharges(item?.type_id);
  const chargeTypeId = item?.charge?.type_id;

  const empty = available && item === undefined;
  const switchable = ref !== undefined && stats !== undefined && switchedRacks.includes(rack);
  const activatable = stats?.maxState === "active" || stats?.maxState === "overload";
  const mutated = item?.mutation !== undefined;
  const chargeable = charges.length > 0;
  const slot: RackSlot = { type: rack, index };
  const target = `${rack}-${index}`;

  const unmutated = sde.type(item?.mutation?.base ?? item?.type_id ?? -1);
  const mutable =
    item !== undefined &&
    unmutated !== undefined &&
    canMutate(sde, unmutated) &&
    (item.mutation === undefined || mutationRollOf(sde, item) !== undefined);

  const canAccept = (drop: DragItem | undefined): drop is Exclude<DragItem, { type: "hull" | "beacon" }> => {
    if (!available || drop === undefined || drop.type === "hull" || drop.type === "beacon") return false;
    if (drop.type === "item") return movesTo(fit, drop.ref, slot);
    const dropped = sde.type(drop.typeId);
    return dropped !== undefined && slotTakes(sde, fit, dropped, slot);
  };

  return {
    slot,
    type,
    empty,
    mutated,
    mutable,
    chargeable,
    chargeTypeId,
    switchable,
    activatable,
    label: empty ? `Empty ${rackNames[rack]}` : type && stats && `${type.name}, ${stats.state}`,
    cycleState: switchable
      ? (overheat = false) => store.setState(ref, nextState(stats.state, stats.maxState, overheat))
      : undefined,
    togglePower:
      switchable && stats.maxState !== "offline"
        ? () => store.setState(ref, stats.state === "offline" ? "online" : "offline")
        : undefined,
    loadCharge: ref !== undefined && chargeable ? (chargeId) => store.setCharge(ref, chargeId) : undefined,
    removeCharge: ref !== undefined && chargeTypeId !== undefined ? () => store.setCharge(ref, undefined) : undefined,
    unfit: ref === undefined ? undefined : () => store.remove(ref),
    moveToCargo:
      ref !== undefined && item !== undefined && goesInBay(item, "cargo")
        ? () => store.moveToBay("cargo", ref)
        : undefined,
    browse: () => browse(rack),
    showInfo:
      item !== undefined && ref !== undefined ? (anchor) => showInfo({ typeId: item.type_id, ref }, anchor) : undefined,
    showChargeInfo:
      chargeTypeId !== undefined && ref !== undefined
        ? (anchor) => showInfo({ typeId: chargeTypeId, ref }, anchor)
        : undefined,
    mutate:
      mutable && ref !== undefined
        ? (anchor) => {
            if (item.mutation === undefined) {
              store.setMutation(ref, rollMutation(sde, unmutated.id, mutaplasmidsOf(sde, unmutated.id)[0]!.id, "base"));
            }
            showMutate(slot, anchor);
          }
        : undefined,
    removeMutation:
      item?.mutation !== undefined && ref !== undefined ? () => store.setMutation(ref, undefined) : undefined,
    canAccept,
    previewDrop: (drop, copy = false) => {
      if (!canAccept(drop)) return;
      if (shownPreview.current?.drop === drop && shownPreview.current.copy === copy) return;
      shownPreview.current = { drop, copy };
      if (drop.type === "item") {
        show((draft) => (copy ? draft.copy(drop.ref, slot) : draft.move(drop.ref, slot)), target);
      } else {
        show((draft) => void fitDragged(draft, drop, slot, copy), target);
      }
    },
    clearPreview: () => {
      shownPreview.current = undefined;
      clear(target);
    },
    drop: (drop, copy = false) => {
      if (!canAccept(drop)) return false;
      shownPreview.current = undefined;
      clear(target);
      if (drop.type === "type") fitDragged(store, drop, slot, copy);
      else if (copy) store.copy(drop.ref, slot);
      else store.move(drop.ref, slot);
      end();
      return true;
    },
  };
}
