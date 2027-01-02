import {
  useRef,
  type CSSProperties,
  type DragEventHandler,
  type HTMLAttributes,
  type MouseEvent,
  type MouseEventHandler,
  type ReactNode,
} from "react";

import { dragSourceProps, type DragSourceSpec, type DropZoneProps } from "../DragDrop/DragDrop";
import { pointerEventsProps } from "../PointerEvents/PointerEvents";
import { SlotAction, SlotInfo, SlotPress } from "../SlotAction/SlotAction";
import { Tooltip } from "../Tooltip/Tooltip";
import { TypeIcon } from "../TypeIcon/TypeIcon";
import { placeAt, polar } from "./geometry";
import { augmentationAngle, type Augmentation } from "./layout";
import { augmentationRadius } from "./WheelAugmentationTrack";
import styles from "./WheelAugmentation.module.css";

const slotSize = 32;
const slotGap = 3;

const half = slotSize / 2;

const actionSize = 12.97;
const actionGap = 2;
/** From the slot's centre, inward: where the actions start. */
const actionsStart = 20;
const actionsLength = 2 * actionSize + 3 * actionGap;
const unfitOffset = -(actionsStart + actionGap + actionSize / 2);
const infoOffset = unfitOffset - actionSize - actionGap;

export interface WheelAugmentationSlotProps extends HTMLAttributes<HTMLDivElement> {
  kind: Augmentation;
  /** Its place on the track, from the top. */
  position: number;
  /** Shown while the slot is empty. */
  number?: number;
  typeId?: number;
  typeName?: string;
  /** Shown, but not fitted yet. */
  preview?: boolean;
  /** Shown when hovering the slot. */
  tooltip?: ReactNode;
  /** Makes the slot draggable via the DragDrop adapter. */
  drag?: DragSourceSpec;
  /** Makes the slot a drop target via the DragDrop adapter. */
  drop?: DropZoneProps;
  /** Makes the slot draggable. */
  onDragStart?: DragEventHandler<HTMLDivElement>;
  onDragEnd?: DragEventHandler<HTMLDivElement>;
  onUnfit?: () => void;
  onShowInfo?: (anchor: unknown) => void;
  /** Called on right-click directly from the slot body, with the slot's anchor element. */
  onSlotContextMenu?: (event: MouseEvent<HTMLElement>, anchor: unknown) => void;
  /** Makes the whole slot a button, named `label`. */
  onPress?: MouseEventHandler<HTMLElement>;
  /** The slot's name for screen readers. */
  label?: string;
  /** False leaves out the actions shown on hover. */
  actions?: boolean;
}

/** A small slot for an implant or a booster, on its `WheelAugmentationTrack`. */
export function WheelAugmentationSlot({
  kind,
  position,
  number,
  typeId,
  typeName,
  preview = false,
  tooltip,
  drag,
  drop,
  onDragStart,
  onDragEnd,
  onUnfit,
  onShowInfo,
  onSlotContextMenu,
  onContextMenu,
  onPress,
  label,
  actions = true,
  className,
  style,
  ...props
}: WheelAugmentationSlotProps) {
  const angle = augmentationAngle(kind, position);
  const unfit = polar(angle, unfitOffset);
  const info = polar(angle, infoOffset);
  const bodyRef = useRef<HTMLDivElement>(null);

  const hasContextMenu = onSlotContextMenu !== undefined || onContextMenu !== undefined;
  const handleContextMenu: MouseEventHandler<HTMLDivElement> = (event) => {
    onSlotContextMenu?.(event, bodyRef.current ?? event.currentTarget);
    onContextMenu?.(event);
  };

  const dragProps =
    drag !== undefined
      ? dragSourceProps(drag)
      : { draggable: onDragStart !== undefined || undefined, onDragStart, onDragEnd };

  return (
    <div
      {...props}
      {...drop}
      className={[styles.slot, className].filter(Boolean).join(" ")}
      style={{ ...placeAt(angle, augmentationRadius), ...style }}
      data-kind={kind}
      data-filled={typeId !== undefined || undefined}
      data-preview={preview || undefined}
      onContextMenu={
        hasContextMenu
          ? (event) => {
              if (event.target === event.currentTarget) handleContextMenu(event);
            }
          : undefined
      }
    >
      <Tooltip label={tooltip}>
        <div
          ref={bodyRef}
          {...pointerEventsProps(onPress ? "auto" : "box-only", styles.body)}
          role={onPress || !label ? undefined : "img"}
          aria-label={onPress ? undefined : label}
          {...dragProps}
          onContextMenu={hasContextMenu ? handleContextMenu : undefined}
        >
          <svg className={styles.frame} viewBox={`${-half} ${-half} ${2 * half} ${2 * half}`} aria-hidden>
            <path d={framePath(kind, position)} />
          </svg>
          {typeId !== undefined ? (
            <span className={styles.icon}>
              <TypeIcon typeId={typeId} size={64} marker={false} />
            </span>
          ) : (
            number !== undefined && <span className={styles.number}>{number}</span>
          )}
          {onPress && <SlotPress className={styles.press} label={label} onPress={onPress} />}
        </div>
      </Tooltip>
      {typeId !== undefined && actions && (
        <fieldset
          className={styles.actions}
          aria-label={typeName}
          inert={preview}
          style={
            {
              "--angle": `${angle}deg`,
              "--slot-size": slotSize,
              "--action-size": actionSize,
              "--actions-start": actionsStart,
              "--actions-length": actionsLength,
            } as CSSProperties
          }
        >
          <span className={styles.bridge} />
          {onUnfit && (
            <span className={styles.action} style={{ "--x": unfit.x, "--y": unfit.y } as CSSProperties}>
              <SlotAction
                icon="module-unfit"
                label={kind === "implant" ? "Unfit Implant" : "Unfit Booster"}
                onPress={onUnfit}
              />
            </span>
          )}
          <span className={styles.action} style={{ "--x": info.x, "--y": info.y } as CSSProperties}>
            <SlotInfo onPress={onShowInfo} />
          </span>
        </fieldset>
      )}
    </div>
  );
}

/** The slot as a piece of its track, around its centre; the gaps to its neighbours as wide inside as out. */
function framePath(kind: Augmentation, position: number): string {
  const centre = polar(augmentationAngle(kind, position), augmentationRadius);
  const corner = (side: -0.5 | 0.5, radius: number) => {
    const edge = (augmentationAngle(kind, position + side) * Math.PI) / 180;
    const along = Math.sqrt(radius * radius - (slotGap / 2) ** 2);
    // Pushed off the edge between two slots, towards this one.
    const off = (slotGap / 2) * Math.sign(augmentationAngle(kind, position) - augmentationAngle(kind, position + side));
    const x = along * Math.sin(edge) + off * Math.cos(edge);
    const y = -along * Math.cos(edge) + off * Math.sin(edge);
    return `${round(x - centre.x)} ${round(y - centre.y)}`;
  };
  const inner = augmentationRadius - half;
  const outer = augmentationRadius + half;
  const sweep = augmentationAngle(kind, position + 0.5) > augmentationAngle(kind, position) ? 1 : 0;
  return [
    `M ${corner(-0.5, inner)}`,
    `L ${corner(-0.5, outer)}`,
    `A ${outer} ${outer} 0 0 ${sweep} ${corner(0.5, outer)}`,
    `L ${corner(0.5, inner)}`,
    `A ${inner} ${inner} 0 0 ${1 - sweep} ${corner(-0.5, inner)}`,
    "Z",
  ].join(" ");
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
