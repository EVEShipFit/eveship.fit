import styles from "./PointerEvents.module.css";

/**
 * React Native-compatible hit-testing modes.
 *
 * Never place `"none"` on a node along an interactive hit path (e.g. between a hit target and an
 * `onContextMenu` handler), because GPUI's `context_menu_owner` bails out on `pointerEvents="none"`.
 * Use `"box-none"` for transparent layout overlays and `"box-only"` for leaf interactive surfaces.
 */
export type PointerEvents = "auto" | "none" | "box-none" | "box-only";

export const pointerEventsClass: Record<PointerEvents, string> = {
  auto: styles.auto!,
  none: styles.none!,
  "box-none": styles.boxNone!,
  "box-only": styles.boxOnly!,
};

/** Returns the CSS class and `data-pointer-events` attribute for a hit-testing boundary. */
export function pointerEventsProps(mode: PointerEvents, className?: string) {
  return {
    className: className ? `${className} ${pointerEventsClass[mode]}` : pointerEventsClass[mode],
    "data-pointer-events": mode,
  };
}
