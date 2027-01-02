import type { MouseEventHandler } from "react";

import { Icon, type IconName } from "../Icon/Icon";
import { Tooltip } from "../Tooltip/Tooltip";
import styles from "./SlotAction.module.css";

/** One of the buttons EVE shows over a hovered slot. */
export function SlotAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Tooltip label={label}>
      <button type="button" className={styles.button} aria-label={label} onClick={onPress}>
        <Icon name={icon} />
      </button>
    </Tooltip>
  );
}

export function SlotInfo({ onPress }: { onPress?: (anchor: unknown) => void }) {
  return (
    <Tooltip label={onPress ? "Show Info" : "Show Info (not implemented yet)"}>
      <button
        type="button"
        className={styles.button}
        aria-label="Show Info"
        aria-disabled={onPress === undefined || undefined}
        onClick={onPress && ((event) => onPress(event.currentTarget))}
      >
        <Icon name="module-info" />
      </button>
    </Tooltip>
  );
}

/** Makes the whole slot a button, named `label`. */
export function SlotPress({
  className,
  label,
  onPress,
  onContextMenu,
}: {
  className?: string;
  label?: string;
  onPress: MouseEventHandler<HTMLElement>;
  onContextMenu?: MouseEventHandler<HTMLDivElement>;
}) {
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Firefox does not start a drag from a <button>.
      role="button"
      tabIndex={0}
      className={className}
      aria-label={label}
      onClick={onPress}
      onContextMenu={onContextMenu}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: event.shiftKey }));
      }}
    />
  );
}
