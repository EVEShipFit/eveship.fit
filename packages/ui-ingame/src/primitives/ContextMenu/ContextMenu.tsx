import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { Icon, type IconName } from "../Icon/Icon";
import styles from "./ContextMenu.module.css";

interface ItemBase {
  label: string;
  icon?: IconName;
  disabled?: boolean;
  /** What selecting the item takes first, after its label; the item itself is muted. */
  note?: string;
}

/** Selecting the item does `onSelect`; with a `submenu`, it opens that instead. */
export type ContextMenuItem =
  | (ItemBase & { onSelect: () => void; submenu?: undefined })
  | (ItemBase & { submenu: (ContextMenuEntry | false | undefined)[]; onSelect?: undefined });

/** A separator draws a line between two groups of items. */
export type ContextMenuEntry = ContextMenuItem | "separator";

interface Opened {
  x: number;
  y: number;
  entries: ContextMenuEntry[];
}

export interface ContextMenu {
  /** Call from `onContextMenu`; without entries, the browser's own menu shows. */
  open: (event: MouseEvent, entries: (ContextMenuEntry | false | undefined)[]) => void;
  /** Render this once. */
  menu: ReactNode;
}

/** The menu EVE shows on right click. */
export function useContextMenu(): ContextMenu {
  const [opened, setOpened] = useState<Opened>();

  const open: ContextMenu["open"] = (event, entries) => {
    const shown = tidy(entries);
    if (shown.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    let { clientX: x, clientY: y } = event;
    if (event.button !== 2 && x === 0 && y === 0) {
      const rect = event.currentTarget.getBoundingClientRect();
      x = rect.left;
      y = rect.bottom;
    }
    setOpened({ x, y, entries: shown });
  };

  return {
    open,
    menu: opened && (
      <Menu opened={opened} onClose={() => setOpened((current) => (current === opened ? undefined : current))} />
    ),
  };
}

function tidy(entries: (ContextMenuEntry | false | undefined)[]): ContextMenuEntry[] {
  const shown: ContextMenuEntry[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    if (entry !== "separator" && entry.submenu !== undefined && tidy(entry.submenu).length === 0) continue;
    if (entry === "separator" && (shown.length === 0 || shown.at(-1) === "separator")) continue;
    shown.push(entry);
  }
  if (shown.at(-1) === "separator") shown.pop();
  return shown;
}

const stopped = (event: { stopPropagation: () => void }) => event.stopPropagation();

function Menu({ opened, onClose }: { opened: Opened; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  return (
    <Panel
      panelRef={root}
      entries={opened.entries}
      at={{ x: opened.x, y: opened.y, otherX: opened.x, otherY: opened.y }}
      focusFirst={false}
      onClose={onClose}
      closeAll={() => root.current?.hidePopover()}
    />
  );
}

/**
 * Where a menu goes: its top left at `x` and `y`, or, where that does not fit,
 * its right edge at `otherX` and its bottom at `otherY`.
 */
interface Placement {
  x: number;
  y: number;
  otherX: number;
  otherY: number;
}

interface PanelProps {
  panelRef?: RefObject<HTMLDivElement | null>;
  entries: ContextMenuEntry[];
  at: Placement;
  /** Focuses the first item, as when a submenu opens from the keyboard; else the menu itself. */
  focusFirst: boolean;
  onClose: () => void;
  /** Closes the menu and its submenus, once an item is picked. */
  closeAll: () => void;
  /** Closes this submenu, back to the item it opened from; undefined for the menu itself. */
  back?: () => void;
  label?: string;
}

interface OpenSubmenu {
  label: string;
  entries: ContextMenuEntry[];
  at: Placement;
  focusFirst: boolean;
}

/** One menu, or a submenu; a submenu lives inside the menu it opened from, so closing that closes it too. */
function Panel({ panelRef, entries, at, focusFirst, onClose, closeAll, back, label }: PanelProps) {
  const own = useRef<HTMLDivElement>(null);
  const menu = panelRef ?? own;
  const [submenu, setSubmenu] = useState<OpenSubmenu>();
  const { x, y, otherX, otherY } = at;

  useLayoutEffect(() => {
    const element = menu.current;
    if (element === null) return;
    if (!element.matches(":popover-open")) element.showPopover();
    const { width, height } = element.getBoundingClientRect();
    const left = x + width > innerWidth ? Math.max(0, otherX - width) : x;
    const top = y + height > innerHeight ? Math.max(0, otherY - height) : y;
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
    const first = focusFirst ? items(element)[0] : undefined;
    (first ?? element).focus();
  }, [menu, x, y, otherX, otherY, focusFirst]);

  const openSubmenu = (
    item: Extract<ContextMenuItem, { submenu: unknown }>,
    button: HTMLElement,
    keyboard: boolean,
  ) => {
    if (submenu?.label === item.label && !keyboard) return;
    const box = menu.current!.getBoundingClientRect();
    const row = button.getBoundingClientRect();
    // The submenu's first item goes level with the item, past the submenu's border and padding.
    const style = getComputedStyle(menu.current!);
    const padding = parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth);
    setSubmenu({
      label: item.label,
      entries: tidy(item.submenu),
      at: { x: box.right, y: row.top - padding, otherX: box.left, otherY: row.bottom + padding },
      focusFirst: keyboard,
    });
  };

  const select = (item: ContextMenuItem, button: HTMLElement, keyboard: boolean) => {
    if (item.submenu !== undefined) {
      openSubmenu(item, button, keyboard);
      return;
    }
    closeAll();
    item.onSelect();
  };

  const closeSubmenu = () => {
    const opener = menu.current?.querySelector<HTMLElement>(":scope > [aria-expanded=true]");
    setSubmenu(undefined);
    opener?.focus();
  };

  return (
    <div
      ref={menu}
      className={styles.menu}
      popover="auto"
      role="menu"
      aria-label={label}
      tabIndex={-1}
      onToggle={(event) => {
        if (event.target === event.currentTarget && event.newState === "closed") onClose();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        const focused = document.activeElement as HTMLElement;
        const item = entries.find(
          (entry): entry is ContextMenuItem => entry !== "separator" && entry.label === focused.dataset.label,
        );
        if (event.key === "ArrowRight" && item?.submenu !== undefined && !item.disabled) {
          event.preventDefault();
          openSubmenu(item, focused, true);
          return;
        }
        if (back !== undefined && (event.key === "ArrowLeft" || event.key === "Escape")) {
          event.preventDefault();
          back();
          return;
        }
        walk(event);
      }}
      onClick={stopped}
      onDoubleClick={stopped}
      onPointerDown={stopped}
      onMouseDown={stopped}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {entries.map((entry, index) =>
        entry === "separator" ? (
          // oxlint-disable-next-line react/no-array-index-key -- Separators have nothing else to tell them apart.
          <hr key={index} className={styles.separator} />
        ) : (
          <button
            key={entry.label}
            type="button"
            role="menuitem"
            tabIndex={-1}
            disabled={entry.disabled}
            data-noted={entry.note === undefined ? undefined : true}
            data-label={entry.label}
            aria-haspopup={entry.submenu === undefined ? undefined : "menu"}
            aria-expanded={entry.submenu === undefined ? undefined : submenu?.label === entry.label}
            onClick={(event) => select(entry, event.currentTarget, event.detail === 0)}
            onPointerMove={(event) => {
              const button = event.currentTarget;
              if (document.activeElement !== button && !button.contains(document.activeElement)) button.focus();
              if (entry.submenu !== undefined && !entry.disabled) openSubmenu(entry, button, false);
              else if (submenu !== undefined) setSubmenu(undefined);
            }}
          >
            <span className={styles.icon}>{entry.icon && <Icon name={entry.icon} />}</span>
            {entry.label}
            {entry.note !== undefined && <span className={styles.note}>{entry.note}</span>}
            {entry.submenu !== undefined && (
              <svg className={styles.arrow} viewBox="0 0 12 12" aria-hidden="true">
                <path d="M3 1.5 9.5 6 3 10.5Z" fill="currentColor" />
              </svg>
            )}
          </button>
        ),
      )}
      {submenu !== undefined && (
        <Panel
          key={submenu.label}
          entries={submenu.entries}
          at={submenu.at}
          focusFirst={submenu.focusFirst}
          label={submenu.label}
          onClose={() => setSubmenu(undefined)}
          closeAll={closeAll}
          back={closeSubmenu}
        />
      )}
    </div>
  );
}

function items(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>(":scope > [role=menuitem]:enabled")];
}

function walk(event: KeyboardEvent<HTMLDivElement>) {
  const all = items(event.currentTarget);
  const index = all.indexOf(document.activeElement as HTMLElement);
  let next: HTMLElement | undefined;
  switch (event.key) {
    case "ArrowDown":
      next = all[(index + 1) % all.length];
      break;
    case "ArrowUp":
      next = all.at(index <= 0 ? -1 : index - 1);
      break;
    case "Home":
      next = all[0];
      break;
    case "End":
      next = all.at(-1);
      break;
    case "Escape":
      event.currentTarget.hidePopover();
      break;
    case "Tab":
      event.preventDefault();
      return;
    default:
      return;
  }
  event.preventDefault();
  next?.focus();
}
