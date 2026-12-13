import type { Slot } from "@eveshipfit/fitting";
import {
  useBoosters,
  useBrowse,
  useDrag,
  useFitStore,
  useImplants,
  usePlacement,
  useSde,
  useShowInfo,
  useType,
  type DragItem,
  type SlotContent,
} from "@eveshipfit/react-hooks";

import { useContextMenu } from "../../primitives/ContextMenu/ContextMenu";
import type { Augmentation } from "../../primitives/Wheel/layout";
import { WheelAugmentationSlot } from "../../primitives/Wheel/WheelAugmentationSlot";
import { WheelAugmentationTrack } from "../../primitives/Wheel/WheelAugmentationTrack";
import { allowDrop, copies, fitDragged, useDropPreview } from "./fittingSlot";
import { TypeRow } from "./ModuleTooltip";
import styles from "./ModuleTooltip.module.css";

/**
 * The implants and boosters of the fit, on tracks outside the wheel. With `fittedOnly`, as when read-only,
 * there is no empty booster slot, and no implants when there are none.
 */
export function FittingAugmentations({ readOnly, fittedOnly = readOnly }: { readOnly: boolean; fittedOnly?: boolean }) {
  const implants = useImplants();
  const boosters = useBoosters();
  const showImplants = !fittedOnly || implants.some((slot) => slot.item !== undefined);
  const boosterSlots: (SlotContent | undefined)[] = fittedOnly ? [...boosters] : [...boosters, undefined];

  return (
    <>
      {showImplants && (
        <>
          <WheelAugmentationTrack kind="implant" length={implants.length} />
          {implants.map((content, position) => (
            <FittingAugmentation
              key={content.index}
              kind="implant"
              position={position}
              number={content.index}
              content={content}
              readOnly={readOnly}
            />
          ))}
        </>
      )}
      {boosterSlots.length > 0 && (
        <>
          <WheelAugmentationTrack kind="booster" length={boosterSlots.length} />
          {boosterSlots.map((content, position) => (
            <FittingAugmentation
              key={content?.index ?? "empty"}
              kind="booster"
              position={position}
              content={content}
              readOnly={readOnly}
            />
          ))}
        </>
      )}
    </>
  );
}

interface FittingAugmentationProps {
  kind: Augmentation;
  position: number;
  /** The implant slot number. */
  number?: number;
  content: SlotContent | undefined;
  readOnly: boolean;
}

function FittingAugmentation({ kind, position, number, content, readOnly }: FittingAugmentationProps) {
  const store = useFitStore();
  const sde = useSde();
  const placement = usePlacement();
  const { dragging, start, end } = useDrag();
  const { browse } = useBrowse();
  const { show: showInfo } = useShowInfo();
  const { open, menu } = useContextMenu();
  const item = content?.item;
  const type = useType(item?.type_id);
  const ref = content?.ref;

  const preview = useDropPreview(`${kind}-${content?.index ?? "empty"}`);
  const slot: Slot | undefined = number === undefined ? undefined : { type: kind, index: number };
  const takes = (drop: DragItem | undefined): drop is Extract<DragItem, { type: "type" }> => {
    if (drop?.type !== "type") return false;
    const dropped = sde.type(drop.typeId);
    const place = dropped && placement(dropped);
    return place?.type === kind && (number === undefined || place.index === number);
  };

  const slotName = `${kind === "implant" ? "Implant" : "Booster"} Slot`;
  const tooltip = item && type && !content.preview && (
    <span className={styles.tooltip}>
      <TypeRow typeId={item.type_id} />
      <span className={styles.status}>{`${slotName} ${content.index}`}</span>
    </span>
  );
  const shown = {
    kind,
    position,
    number,
    typeId: item?.type_id,
    typeName: type?.name,
    preview: content?.preview,
    tooltip,
    label: type?.name ?? (number === undefined ? `Empty ${slotName}` : `Empty ${slotName} ${number}`),
    "data-slot": slot === undefined ? undefined : `${kind}-${number}`,
  };
  if (readOnly) return <WheelAugmentationSlot {...shown} actions={false} />;

  const side = kind === "implant" ? "right" : "left";
  const unfit = ref === undefined ? undefined : () => store.remove(ref);
  const moveToCargo = ref === undefined ? undefined : () => store.moveToBay("cargo", ref);
  const showItemInfo =
    item && ref !== undefined
      ? (element: HTMLElement) => showInfo({ typeId: item.type_id, ref }, { element, side })
      : undefined;
  const filter = () => browse({ type: kind, index: number ?? content?.index });

  return (
    <>
      <WheelAugmentationSlot
        {...shown}
        onDragStart={
          ref === undefined
            ? undefined
            : (event) => {
                event.dataTransfer.effectAllowed = "copyMove";
                event.dataTransfer.setData("text/plain", type?.name ?? "");
                start({ type: "item", ref });
              }
        }
        onDragEnd={end}
        onDragEnter={(event) => {
          if (!takes(dragging)) return;
          const dragged = dragging;
          preview.show(event, (draft, copy) => void fitDragged(draft, dragged, slot, copy));
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          preview.clear();
        }}
        onDragOver={(event) => {
          if (!takes(dragging)) return;
          allowDrop(event, dragging);
          const dragged = dragging;
          preview.show(event, (draft, copy) => void fitDragged(draft, dragged, slot, copy));
        }}
        onDrop={(event) => {
          if (!takes(dragging)) return;
          event.preventDefault();
          preview.clear();
          fitDragged(store, dragging, slot, copies(event));
          end();
        }}
        onUnfit={unfit}
        onShowInfo={showItemInfo}
        onPress={filter}
        onContextMenu={(event) => {
          if (content?.preview) return;
          const anchor = event.currentTarget;
          open(event, [
            showItemInfo && { label: "Show Info", icon: "module-info", onSelect: () => showItemInfo(anchor) },
            "separator",
            { label: "Set Filter for Slot", onSelect: filter },
            unfit && { label: "Unfit", icon: "module-unfit", onSelect: unfit },
            moveToCargo && { label: "Move to Cargo", onSelect: moveToCargo },
          ]);
        }}
      />
      {menu}
    </>
  );
}
