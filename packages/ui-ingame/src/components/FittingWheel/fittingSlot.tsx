import type { Rack } from "@eveshipfit/fitting";
import { useDrag, useSlotActions, type SlotContent } from "@eveshipfit/react";
import { useRef, type ReactNode } from "react";

import { useContextMenu } from "../../primitives/ContextMenu/ContextMenu";
import { movesOut, useDropZone } from "../../primitives/DragDrop/DragDrop";
import { slotAngle } from "../../primitives/Wheel/layout";
import type { WheelSlotProps } from "../../primitives/Wheel/WheelSlot";
import { ModuleTooltip } from "./ModuleTooltip";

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

  const drop = useDropZone({
    canDrop: () => !readOnly && actions.canAccept(dragging),
    dropEffect: ({ copy }) => {
      if (dragging === undefined) return "copy";
      if (dragging.type === "item") return copy ? "copy" : "move";
      return movesOut(dragging, copy) ? "move" : "copy";
    },
    onEnter: ({ copy }) => {
      if (!actions.canAccept(dragging)) return;
      shownCopy.current = copy;
      actions.previewDrop(dragging, copy);
    },
    onOver: ({ copy }) => {
      if (!actions.canAccept(dragging)) return;
      if (dragging.type !== "item") {
        actions.previewDrop(dragging, copy);
        return;
      }
      if (copy !== shownCopy.current) {
        shownCopy.current = copy;
        actions.previewDrop(dragging, copy);
      }
    },
    onLeave: () => {
      shownCopy.current = false;
      actions.clearPreview();
    },
    onDrop: ({ copy }) => {
      if (!actions.canAccept(dragging)) return;
      shownCopy.current = false;
      actions.drop(dragging, copy);
    },
  });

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
    drag:
      ref === undefined
        ? undefined
        : {
            label: actions.type?.name ?? "",
            effect: "copyMove",
            onStart: () => start({ type: "item", ref }),
            onEnd: end,
          },
    drop,
    onUnfit: actions.unfit,
    onShowInfo: showModuleInfo,
    onShowChargeInfo: showChargeInfo,
    onRemoveCharge: actions.removeCharge,
    onTogglePower: actions.togglePower,
  };
}
