import { useEffect, useRef, type RefObject } from "react";

/** On what, such as the item browser, a click leaves an open bay open. */
export const keepsBaysOpen = { "data-keeps-bays-open": "" };

/**
 * A bay's list is a manual popover that closes as an auto one would, on a click outside it or Escape,
 * but stays open on a click in what `keepsBaysOpen`, as the item browser to add more by double click,
 * or in another popover, as a menu or tooltip; one bay open closes the others. The panel needs `data-bay`.
 */
export function useBayPanel(panel: RefObject<HTMLElement | null>, id: string) {
  const clickedAway = useRef(false);

  useEffect(() => {
    const isOpen = () => panel.current?.matches(":popover-open") === true;

    const onPointerDown = (event: PointerEvent) => {
      const element = panel.current;
      if (element === null || !isOpen()) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target === null || element.contains(target)) return;
      if (target.closest(`[popovertarget="${CSS.escape(id)}"], [data-keeps-bays-open]`) !== null) return;
      if (target.closest(":popover-open:not([data-bay])") !== null) return;
      clickedAway.current = true;
      element.hidePopover();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // An auto popover open on top, as a menu, is what Escape closes.
      if (event.key !== "Escape" || event.defaultPrevented || !isOpen()) return;
      if (document.querySelector('[popover="auto"]:popover-open') !== null) return;
      panel.current?.hidePopover();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [panel, id]);

  /**
   * For `onToggle`: when this bay opened, the others close; when it closed with the focus in it,
   * other than by a click away, the focus goes back to its button, as an auto popover's does.
   */
  return () => {
    const element = panel.current;
    if (element === null) return;
    if (element.matches(":popover-open")) {
      for (const other of document.querySelectorAll<HTMLElement>("[data-bay]:popover-open")) {
        if (other !== element) other.hidePopover();
      }
      return;
    }
    const away = clickedAway.current;
    clickedAway.current = false;
    const focused = document.activeElement;
    if (away) return;
    if (focused !== null && focused !== document.body && !element.contains(focused)) return;
    document.querySelector<HTMLElement>(`[popovertarget="${CSS.escape(id)}"]`)?.focus();
  };
}
