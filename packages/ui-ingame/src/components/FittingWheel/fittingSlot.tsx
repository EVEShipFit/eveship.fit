import {
  canMutate,
  goesInBay,
  mutaplasmidsOf,
  mutationRollOf,
  rollMutation,
  type Fit,
  type FitStore,
  type ItemRef,
  type Rack,
  type Slot,
} from "@eveshipfit/fitting";
import {
  useBrowse,
  useCanFit,
  useCharges,
  useDrag,
  useFit,
  useFitStore,
  useMutate,
  usePlacement,
  usePreview,
  useSde,
  useShowInfo,
  useType,
  type DragItem,
  type SlotContent,
} from "@eveshipfit/react-hooks";
import { useRef, type DragEvent, type ReactNode } from "react";

import { useContextMenu } from "../../primitives/ContextMenu/ContextMenu";
import { slotAngle } from "../../primitives/Wheel/layout";
import type { WheelSlotProps } from "../../primitives/Wheel/WheelSlot";
import { ModuleTooltip } from "./ModuleTooltip";
import { nextState } from "./states";

const switchedRacks: Rack[] = ["high", "medium", "low", "rig", "service"];

const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
/** The key that makes dragging a module copy it. */
export const copyKey = mac ? "⌥" : "Ctrl";

function holdsCopyKey(event: { altKey: boolean; ctrlKey: boolean }): boolean {
  return mac ? event.altKey : event.ctrlKey;
}

/**
 * Chrome on Wayland reports the keys held only on `dragstart`; every event after it says none are. So a drag
 * remembers whether the copy key was held as it started, and whether its later events report that key.
 */
const drag: { copyAtStart: boolean; reportsKeys?: boolean } = { copyAtStart: false };
if (typeof document !== "undefined") {
  document.addEventListener(
    "dragstart",
    (event) => {
      drag.copyAtStart = holdsCopyKey(event);
      drag.reportsKeys = undefined;
    },
    true,
  );
}

/** Whether a dragged module, or a type dragged out of a bay, is copied. */
export function copies(event: DragEvent): boolean {
  const held = holdsCopyKey(event);
  // Started with the key held but the first event after it says it is not: the browser does not report keys.
  drag.reportsKeys ??= held || !drag.copyAtStart;
  return drag.reportsKeys ? held : drag.copyAtStart;
}

const rackNames: Record<Rack, string> = {
  high: "High Slot",
  medium: "Mid Slot",
  low: "Low Slot",
  rig: "Rig Slot",
  subsystem: "Subsystem Slot",
  service: "Service Slot",
};

export type SlotBehaviour = Omit<WheelSlotProps, "rack" | "angle"> & { menu?: ReactNode };

/** What a slot of the fit shows, and what clicking, dragging and dropping on it does. */
export function useFittingSlot(
  rack: Rack,
  index: number,
  content: SlotContent | undefined,
  available: boolean,
  readOnly = false,
): SlotBehaviour {
  const store = useFitStore();
  const sde = useSde();
  const fit = useFit();
  const placement = usePlacement();
  const canFit = useCanFit();
  const { show, clear } = usePreview();
  const { dragging, start, end } = useDrag();
  const shownCopy = useRef(false);
  const dropPreview = useDropPreview(`${rack}-${index}`);
  const { browse } = useBrowse();
  const { show: showInfo } = useShowInfo();
  const { show: showMutate } = useMutate();
  const { open, menu } = useContextMenu();
  const item = content?.item;
  const stats = content?.stats;
  const type = useType(item?.type_id);
  const charges = useCharges(item?.type_id);
  const ref = content?.ref;
  const chargeTypeId = item?.charge?.type_id;

  const empty = available && item === undefined;
  const switchable = ref !== undefined && stats !== undefined && switchedRacks.includes(rack);

  const target = `${rack}-${index}`;
  const side = rack !== "service" && slotAngle(rack, index) % 360 < 180 ? "left" : "right";
  const takes = (drop: DragItem | undefined): drop is Exclude<DragItem, { type: "hull" }> => {
    if (!available || drop === undefined || drop.type === "hull") return false;
    if (drop.type === "item") return movesTo(fit, drop.ref, rack, index);
    const dropped = sde.type(drop.typeId);
    if (dropped === undefined) return false;
    const place = placement(dropped);
    if (place?.type === "charge") return fitted(fit, rack, index) && charges.includes(dropped);
    return place?.type === rack && (place.type !== "subsystem" || place.index === index) && canFit(dropped);
  };

  const showItem = (moved: ItemRef, copy: boolean) => {
    const slot = { type: rack, index };
    shownCopy.current = copy;
    show((draft) => (copy ? draft.copy(moved, slot) : draft.move(moved, slot)), target);
  };

  const shown: SlotBehaviour = {
    available,
    preview: content?.preview,
    typeId: item?.type_id,
    typeName: type?.name,
    mutated: item?.mutation !== undefined,
    chargeTypeId,
    chargeable: charges.length > 0,
    state: stats?.state,
    activatable: stats?.maxState === "active" || stats?.maxState === "overload",
    label: empty ? `Empty ${rackNames[rack]}` : type && stats && `${type.name}, ${stats.state}`,
    tooltip:
      item && stats && ref !== undefined && !content.preview ? (
        <ModuleTooltip
          rack={rack}
          itemRef={ref}
          typeId={item.type_id}
          mutatedFrom={item.mutation?.base}
          chargeTypeId={item.charge?.type_id}
          state={stats.state}
          maxState={stats.maxState}
        />
      ) : undefined,
  };
  if (readOnly) return { ...shown, actions: false };

  const unfit = ref === undefined ? undefined : () => store.remove(ref);
  const moveToCargo =
    ref !== undefined && item !== undefined && goesInBay(item, "cargo")
      ? () => store.moveToBay("cargo", ref)
      : undefined;
  const showModuleInfo =
    item && ref !== undefined
      ? (element: HTMLElement) => showInfo({ typeId: item.type_id, ref }, { element, side })
      : undefined;
  const showChargeInfo =
    chargeTypeId !== undefined && ref !== undefined
      ? (element: HTMLElement) => showInfo({ typeId: chargeTypeId, ref }, { element, side })
      : undefined;
  const removeCharge = ref === undefined ? undefined : () => store.setCharge(ref, undefined);
  const unmutated = sde.type(item?.mutation?.base ?? item?.type_id ?? -1);
  const mutable =
    item !== undefined &&
    unmutated !== undefined &&
    canMutate(sde, unmutated) &&
    (item.mutation === undefined || mutationRollOf(sde, item) !== undefined);
  const mutate =
    mutable && ref !== undefined
      ? (element: HTMLElement) => {
          const slot = { type: rack, index };
          if (item.mutation === undefined) {
            store.setMutation(ref, rollMutation(sde, unmutated.id, mutaplasmidsOf(sde, unmutated.id)[0]!.id, "base"));
          }
          showMutate(slot, { element, side });
        }
      : undefined;
  const togglePower =
    switchable && stats.maxState !== "offline"
      ? () => store.setState(ref, stats.state === "offline" ? "online" : "offline")
      : undefined;

  return {
    ...shown,
    menu,
    onContextMenu: (event) => {
      if (!available || content?.preview) return;
      const anchor = event.currentTarget.querySelector<HTMLElement>("[data-slot-anchor]") ?? event.currentTarget;
      open(event, [
        showModuleInfo && { label: "Show Info", icon: "module-info", onSelect: () => showModuleInfo(anchor) },
        "separator",
        showChargeInfo && { label: "Show Charge Info", icon: "module-info", onSelect: () => showChargeInfo(anchor) },
        chargeTypeId !== undefined &&
          removeCharge && { label: "Remove Charge", icon: "module-unfit", onSelect: removeCharge },
        "separator",
        mutate && { label: item?.mutation ? "Edit Mutation" : "Mutate", onSelect: () => mutate(anchor) },
        item?.mutation &&
          ref !== undefined && { label: "Remove Mutation", onSelect: () => store.setMutation(ref, undefined) },
        "separator",
        { label: "Set Filter for Slot", onSelect: () => browse(rack) },
        unfit && { label: "Unfit", icon: "module-unfit", onSelect: unfit },
        moveToCargo && { label: "Move to Cargo", onSelect: moveToCargo },
        togglePower && {
          label: stats?.state === "offline" ? "Put Online" : "Put Offline",
          icon: "module-power",
          onSelect: togglePower,
        },
      ]);
    },
    actions: dragging === undefined,
    onPress: switchable
      ? (event) => store.setState(ref, nextState(stats.state, stats.maxState, event.shiftKey))
      : empty
        ? () => browse(rack)
        : undefined,
    onDragStart:
      ref === undefined
        ? undefined
        : (event) => {
            event.dataTransfer.effectAllowed = "copyMove";
            event.dataTransfer.setData("text/plain", type?.name ?? "");
            start({ type: "item", ref });
          },
    onDragEnd: end,
    onDragEnter: (event) => {
      if (!takes(dragging)) return;
      if (dragging.type === "item") {
        showItem(dragging.ref, copies(event));
        return;
      }
      const dragged = dragging;
      dropPreview.show(event, (draft, copy) => void fitDragged(draft, dragged, { type: rack, index }, copy));
    },
    onDragLeave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      dropPreview.clear();
      clear(target);
    },
    onDragOver: (event) => {
      if (!takes(dragging)) return;
      allowDrop(event, dragging);
      if (dragging.type !== "item") {
        const dragged = dragging;
        dropPreview.show(event, (draft, copy) => void fitDragged(draft, dragged, { type: rack, index }, copy));
        return;
      }
      const copy = copies(event);
      if (copy) event.dataTransfer.dropEffect = "copy";
      if (copy !== shownCopy.current) showItem(dragging.ref, copy);
    },
    onDrop: (event) => {
      if (!takes(dragging)) return;
      event.preventDefault();
      dropPreview.clear();
      clear(target);
      if (dragging.type === "type") fitDragged(store, dragging, { type: rack, index }, copies(event));
      else if (copies(event)) store.copy(dragging.ref, { type: rack, index });
      else store.move(dragging.ref, { type: rack, index });
      end();
    },
    onUnfit: unfit,
    onShowInfo: showModuleInfo,
    onShowChargeInfo: showChargeInfo,
    onRemoveCharge: removeCharge,
    onTogglePower: togglePower,
  };
}

export function allowDrop(event: DragEvent, dragging: DragItem) {
  event.preventDefault();
  event.dataTransfer.dropEffect = dragging.type === "item" || movesOut(event, dragging) ? "move" : "copy";
}

/** Whether dropping a dragged type moves it out of the bay it came from. */
export function movesOut(event: DragEvent, dragging: DragItem): boolean {
  return dragging.type === "type" && dragging.from !== undefined && !copies(event);
}

export type TypeDrag = Extract<DragItem, { type: "type" }>;

/** The preview of a drop on `target`, shown again whenever the copy key is pressed or released over it. */
export function useDropPreview(target: string) {
  const { show, clear } = usePreview();
  const shown = useRef<boolean>(undefined);
  return {
    show: (event: DragEvent, edit: (draft: FitStore, copy: boolean) => void) => {
      const copy = copies(event);
      if (shown.current === copy) return;
      shown.current = copy;
      show((draft) => edit(draft, copy), target);
    },
    /** Only when this showed a preview. */
    clear: () => {
      if (shown.current === undefined) return;
      shown.current = undefined;
      clear(target);
    },
  };
}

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

/** Whether a fitted item can move to this slot. */
function movesTo(fit: Fit, ref: ItemRef, rack: Rack, index: number): boolean {
  const item = fit.items[ref];
  if (item === undefined || rack === "subsystem" || item.slot.type !== rack) return false;
  return "index" in item.slot && item.slot.index !== index;
}

/** Whether the fit has an item in this slot. */
function fitted(fit: Fit, rack: Rack, index: number): boolean {
  return fit.items.some((item) => item.slot.type === rack && "index" in item.slot && item.slot.index === index);
}
