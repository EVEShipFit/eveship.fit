import { useImages } from "@eveshipfit/react";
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
import { Icon } from "../Icon/Icon";
import { pointerEventsProps } from "../PointerEvents/PointerEvents";
import { SlotAction, SlotInfo, SlotPress } from "../SlotAction/SlotAction";
import { Tooltip } from "../Tooltip/Tooltip";
import { TypeIcon } from "../TypeIcon/TypeIcon";
import type { SlotState } from "../Wheel/WheelSlot";
import styles from "./ServiceSlot.module.css";

export interface ServiceSlotProps extends HTMLAttributes<HTMLDivElement> {
  typeId?: number;
  typeName?: string;
  state?: SlotState;
  /** False for a slot the structure does not have. */
  available?: boolean;
  /** Shown, but not fitted yet. */
  preview?: boolean;
  tooltip?: ReactNode;
  /** Makes the slot a button, named `label`. */
  onPress?: MouseEventHandler<HTMLElement>;
  /** Makes the slot draggable via the DragDrop adapter. */
  drag?: DragSourceSpec;
  /** Makes the slot a drop target via the DragDrop adapter. */
  drop?: DropZoneProps;
  /** Makes the slot draggable. */
  onDragStart?: DragEventHandler<HTMLDivElement>;
  onDragEnd?: DragEventHandler<HTMLDivElement>;
  label?: string;
  onUnfit?: () => void;
  onTogglePower?: () => void;
  onShowInfo?: (anchor: unknown) => void;
  /** Called on right-click directly from the slot body, with the slot's anchor element. */
  onSlotContextMenu?: (event: MouseEvent<HTMLElement>, anchor: unknown) => void;
  /** False leaves out the actions shown on hover. */
  actions?: boolean;
}

/** EVE's square slot of a structure service module, below the wheel. */
export function ServiceSlot({
  typeId,
  typeName,
  state = "online",
  available = true,
  preview = false,
  tooltip,
  onPress,
  drag,
  drop,
  onDragStart,
  onDragEnd,
  label,
  onUnfit,
  onTogglePower,
  onShowInfo,
  onSlotContextMenu,
  onContextMenu,
  actions: showActions = true,
  className,
  ...props
}: ServiceSlotProps) {
  const images = useImages();
  const bodyRef = useRef<HTMLDivElement>(null);
  const fitted = typeId !== undefined;
  const frame =
    fitted && !preview ? "classes/fitting/slotpassive_structure" : "classes/fitting/stationserviceslotframe";
  const actions = showActions && fitted;

  const dragProps =
    drag !== undefined
      ? dragSourceProps(drag)
      : { draggable: onDragStart !== undefined || undefined, onDragStart, onDragEnd };

  const hasContextMenu = onSlotContextMenu !== undefined || onContextMenu !== undefined;
  const handleContextMenu: MouseEventHandler<HTMLDivElement> = (event) => {
    onSlotContextMenu?.(event, bodyRef.current ?? event.currentTarget);
    onContextMenu?.(event);
  };

  return (
    <div
      {...props}
      {...drop}
      className={[styles.slot, className].filter(Boolean).join(" ")}
      data-state={fitted ? state : available ? "empty" : "unavailable"}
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
          style={{ "--texture": `url(${images.uiTexture(frame)})` } as CSSProperties}
          {...dragProps}
          onContextMenu={hasContextMenu ? handleContextMenu : undefined}
        >
          <span className={styles.frame} aria-hidden />
          {fitted ? (
            <span className={styles.icon}>
              <TypeIcon typeId={typeId} size={64} marker={false} />
            </span>
          ) : (
            available && (
              <span className={styles.empty}>
                <Icon name="slot-service" />
              </span>
            )
          )}
          {onPress && <SlotPress className={styles.press} label={label} onPress={onPress} />}
        </div>
      </Tooltip>
      {actions && (
        <fieldset className={styles.actions} aria-label={typeName} inert={preview}>
          <span className={styles.action}>
            {onUnfit && <SlotAction icon="module-unfit" label="Unfit Module" onPress={onUnfit} />}
          </span>
          <span className={styles.action}>
            <SlotInfo onPress={onShowInfo} />
          </span>
          {onTogglePower && (
            <span className={styles.action}>
              <SlotAction
                icon="module-power"
                label={state === "offline" ? "Put Online" : "Put Offline"}
                onPress={onTogglePower}
              />
            </span>
          )}
        </fieldset>
      )}
    </div>
  );
}
