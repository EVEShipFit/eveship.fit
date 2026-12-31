import type { FitStore, Rack } from "@eveshipfit/fitting";
import { useDrag, usePreview, useSlotActions, type DragItem, type SlotContent } from "@eveshipfit/react";
import { useRef, type DragEvent, type ReactNode } from "react";

import { useContextMenu } from "../../primitives/ContextMenu/ContextMenu";
import { slotAngle } from "../../primitives/Wheel/layout";
import type { WheelSlotProps } from "../../primitives/Wheel/WheelSlot";
import { ModuleTooltip } from "./ModuleTooltip";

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

export type SlotBehaviour = Omit<WheelSlotProps, "rack" | "angle"> & { menu?: ReactNode };

/** What a slot of the fit shows, and what clicking, dragging and dropping on it does. */
export function useFittingSlot(
  rack: Rack,
  index: number,
  content: SlotContent | undefined,
  available: boolean,
  readOnly = false,
): SlotBehaviour {
  const actions = useSlotActions(rack, index, content, available);
  const { dragging, start, end } = useDrag();
  const shownCopy = useRef(false);
  const { open, menu } = useContextMenu();
  const item = content?.item;
  const stats = content?.stats;
  const ref = content?.ref;
  const side = rack !== "service" && slotAngle(rack, index) % 360 < 180 ? "left" : "right";

  const shown: SlotBehaviour = {
    available,
    preview: content?.preview,
    typeId: item?.type_id,
    typeName: actions.type?.name,
    mutated: actions.mutated,
    chargeTypeId: actions.chargeTypeId,
    chargeable: actions.chargeable,
    state: stats?.state,
    activatable: actions.activatable,
    label: actions.label,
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

  const showModuleInfo = actions.showInfo ? (element: HTMLElement) => actions.showInfo!({ element, side }) : undefined;
  const showChargeInfo = actions.showChargeInfo
    ? (element: HTMLElement) => actions.showChargeInfo!({ element, side })
    : undefined;
  const mutate = actions.mutate ? (element: HTMLElement) => actions.mutate!({ element, side }) : undefined;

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
        actions.removeCharge && { label: "Remove Charge", icon: "module-unfit", onSelect: actions.removeCharge },
        "separator",
        mutate && { label: actions.mutated ? "Edit Mutation" : "Mutate", onSelect: () => mutate(anchor) },
        actions.removeMutation && { label: "Remove Mutation", onSelect: actions.removeMutation },
        "separator",
        { label: "Set Filter for Slot", onSelect: actions.browse },
        actions.unfit && { label: "Unfit", icon: "module-unfit", onSelect: actions.unfit },
        actions.moveToCargo && { label: "Move to Cargo", onSelect: actions.moveToCargo },
        actions.togglePower && {
          label: stats?.state === "offline" ? "Put Online" : "Put Offline",
          icon: "module-power",
          onSelect: actions.togglePower,
        },
      ]);
    },
    actions: dragging === undefined,
    onPress: actions.cycleState
      ? (event) => actions.cycleState!(event.shiftKey)
      : actions.empty
        ? actions.browse
        : undefined,
    onDragStart:
      ref === undefined
        ? undefined
        : (event) => {
            event.dataTransfer.effectAllowed = "copyMove";
            event.dataTransfer.setData("text/plain", actions.type?.name ?? "");
            start({ type: "item", ref });
          },
    onDragEnd: end,
    onDragEnter: (event) => {
      if (!actions.canAccept(dragging)) return;
      const copy = copies(event);
      shownCopy.current = copy;
      actions.previewDrop(dragging, copy);
    },
    onDragLeave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      shownCopy.current = false;
      actions.clearPreview();
    },
    onDragOver: (event) => {
      if (!actions.canAccept(dragging)) return;
      allowDrop(event, dragging);
      const copy = copies(event);
      if (dragging.type !== "item") {
        actions.previewDrop(dragging, copy);
        return;
      }
      if (copy) event.dataTransfer.dropEffect = "copy";
      if (copy !== shownCopy.current) {
        shownCopy.current = copy;
        actions.previewDrop(dragging, copy);
      }
    },
    onDrop: (event) => {
      if (!actions.canAccept(dragging)) return;
      event.preventDefault();
      shownCopy.current = false;
      actions.drop(dragging, copies(event));
    },
    onUnfit: actions.unfit,
    onShowInfo: showModuleInfo,
    onShowChargeInfo: showChargeInfo,
    onRemoveCharge: actions.removeCharge,
    onTogglePower: actions.togglePower,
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
