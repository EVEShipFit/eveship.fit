import type { InfoAnchor } from "@eveshipfit/react";
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";

import styles from "./Popover.module.css";

/** Spread onto a container (such as the item browser) whose clicks leave manual popovers open. */
export const keepPopoverOpenProps = { "data-keeps-popover-open": "" } as const;

export interface PopoverController {
  /** Whether the popover is currently open. */
  readonly isOpen: boolean;
  /** Opens the popover if closed. */
  readonly open: () => void;
  /** Closes the popover if open. */
  readonly close: () => void;
  /** Spread onto the button that toggles the popover. */
  readonly triggerProps: { readonly popoverTarget: string };
  /** Sets anchor identity on the element the popover positions against. */
  readonly anchorProps: {
    readonly ref: (element: HTMLElement | null) => void;
    readonly style: CSSProperties;
  };
  /** Returns the popover panel element for anchoring nested overlays. */
  readonly getPanelAnchor: () => unknown;
  /** Returns the popover's anchor element for anchoring nested overlays. */
  readonly getAnchor: () => unknown;
  /** @internal */
  readonly _id: string;
  /** @internal */
  readonly _anchorName: string;
  /** @internal */
  readonly _panelRef: RefObject<HTMLDivElement | null>;
  /** @internal */
  readonly _setOpen: (open: boolean) => void;
}

/** Creates a controller linking a trigger, an anchor, and a `<Popover>` surface. */
export function usePopover(): PopoverController {
  const id = useId();
  const anchorName = `--popover-${id.replace(/[^\w-]/g, "")}`;
  const panelRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  return {
    isOpen,
    open: () => {
      const element = panelRef.current;
      if (element !== null && !element.matches(":popover-open")) element.showPopover();
    },
    close: () => {
      const element = panelRef.current;
      if (element !== null && element.matches(":popover-open")) element.hidePopover();
    },
    triggerProps: { popoverTarget: id },
    anchorProps: {
      ref: (element) => {
        anchorRef.current = element;
      },
      style: { anchorName },
    },
    getPanelAnchor: () => panelRef.current,
    getAnchor: () => anchorRef.current,
    _id: id,
    _anchorName: anchorName,
    _panelRef: panelRef,
    _setOpen: setIsOpen,
  };
}

export interface PopoverProps extends Omit<HTMLAttributes<HTMLDivElement>, "popover" | "onToggle"> {
  controller: PopoverController;
  /**
   * Manual popovers stay open on clicks inside `keepPopoverOpenProps` containers or other popovers,
   * and still close on outside click or Escape.
   */
  manual?: boolean;
  /** Exclusive group name for manual popovers: opening one closes others in the same group. */
  group?: string;
  /** Called whenever the popover opens or closes. */
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

/** A trigger-anchored floating panel or dropdown menu, backed by HTML `popover` + CSS anchor positioning on web. */
export function Popover({
  controller,
  manual = false,
  group,
  onOpenChange,
  className,
  style,
  children,
  ...props
}: PopoverProps) {
  const { _id: id, _anchorName: anchorName, _panelRef: panelRef, _setOpen: setOpen } = controller;
  const clickedAway = useRef(false);

  useEffect(() => {
    if (!manual) return;
    const isOpen = () => panelRef.current?.matches(":popover-open") === true;

    const onPointerDown = (event: PointerEvent) => {
      const element = panelRef.current;
      if (element === null || !isOpen()) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target === null || element.contains(target)) return;
      if (target.closest(`[popovertarget="${CSS.escape(id)}"], [data-keeps-popover-open]`) !== null) return;
      const groupSelector = group === undefined ? "" : `:not([data-popover-group="${CSS.escape(group)}"])`;
      if (target.closest(`:popover-open${groupSelector}`) !== null) return;
      clickedAway.current = true;
      element.hidePopover();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // An auto popover open on top, such as a menu, is what Escape closes first.
      if (event.key !== "Escape" || event.defaultPrevented || !isOpen()) return;
      if (document.querySelector('[popover="auto"]:popover-open') !== null) return;
      panelRef.current?.hidePopover();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [manual, group, id, panelRef]);

  return (
    <div
      {...props}
      ref={panelRef}
      id={id}
      className={[styles.popover, className].filter(Boolean).join(" ")}
      style={{ positionAnchor: anchorName, ...style }}
      popover={manual ? "manual" : "auto"}
      data-popover-group={group}
      onToggle={(event) => {
        if (event.target !== event.currentTarget) return;
        const nowOpen = event.newState === "open";
        setOpen(nowOpen);
        if (manual) {
          const element = event.currentTarget;
          if (nowOpen) {
            if (group !== undefined) {
              const selector = `[data-popover-group="${CSS.escape(group)}"]:popover-open`;
              for (const other of document.querySelectorAll<HTMLElement>(selector)) {
                if (other !== element) other.hidePopover();
              }
            }
          } else {
            const away = clickedAway.current;
            clickedAway.current = false;
            const focused = document.activeElement;
            if (!away && (focused === null || focused === document.body || element.contains(focused))) {
              document.querySelector<HTMLElement>(`[popovertarget="${CSS.escape(id)}"]`)?.focus();
            }
          }
        }
        onOpenChange?.(nowOpen);
      }}
    >
      {children}
    </div>
  );
}

export interface AnchoredPopoverProps {
  /** Element and side to anchor against; centered in the viewport when omitted. */
  anchor: InfoAnchor | undefined;
  /** Accessible region label. */
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}

/**
 * Opens an anchored card next to `anchor` on mount; closes it on Escape, outside click,
 * when the anchor disappears or collapses, or when the page scrolls underneath.
 */
export function AnchoredPopover({ anchor, label, onClose, className, children }: AnchoredPopoverProps) {
  const card = useRef<HTMLElement>(null);
  const anchorName = `--anchored-popover-${useId().replace(/[^\w-]/g, "")}`;
  const close = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const element = anchor?.element;
    if (!(element instanceof HTMLElement)) return;
    const inline = element.style.getPropertyValue("anchor-name");
    const own = getComputedStyle(element).getPropertyValue("anchor-name");
    element.style.setProperty("anchor-name", own && own !== "none" ? `${own}, ${anchorName}` : anchorName);
    return () => element.style.setProperty("anchor-name", inline);
  }, [anchor, anchorName]);

  useEffect(() => {
    card.current?.showPopover();
    const element = anchor?.element;
    if (!(element instanceof Element)) return;

    const gone = new MutationObserver(() => {
      if (!element.isConnected) close();
    });
    gone.observe(document.body, { childList: true, subtree: true });
    const hidden = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width === 0 && entry.contentRect.height === 0) close();
    });
    hidden.observe(element);
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Node && card.current?.contains(event.target))) close();
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      gone.disconnect();
      hidden.disconnect();
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [anchor]);

  return (
    <section
      ref={card}
      className={[styles.popover, className].filter(Boolean).join(" ")}
      popover="auto"
      aria-label={label}
      data-side={anchor?.side}
      style={anchor === undefined ? undefined : { positionAnchor: anchorName }}
      onToggle={(event) => {
        if (event.target === event.currentTarget && event.newState === "closed") onClose();
      }}
    >
      {children}
    </section>
  );
}

/** Calls `onDismiss` when the user presses outside `container` while `open` is true. */
export function useDismissOnOutsidePress(
  open: boolean,
  container: RefObject<HTMLElement | null>,
  onDismiss: () => void,
): void {
  const dismiss = useEffectEvent(onDismiss);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node && container.current?.contains(event.target))) dismiss();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, container]);
}
