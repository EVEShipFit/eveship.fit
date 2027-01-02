import {
  canMutate,
  mutaplasmidsOf,
  mutatedDronesOf,
  mutationRollOf,
  rollMutation,
  type BaySlotType,
} from "@eveshipfit/fitting";
import {
  useBayContents,
  useDrag,
  useDroneRoom,
  useFitRefuses,
  useFitStore,
  useMutate,
  usePlacement,
  usePreview,
  useRefusal,
  useSde,
  useSnapshot,
  type BayContent,
} from "@eveshipfit/react";
import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

import { useContextMenu } from "../../primitives/ContextMenu/ContextMenu";
import { Draggable, type DragSourceSpec, type DropZoneProps } from "../../primitives/DragDrop/DragDrop";
import { Icon } from "../../primitives/Icon/Icon";
import { Popover, type PopoverController } from "../../primitives/Popover/Popover";
import { Tooltip } from "../../primitives/Tooltip/Tooltip";
import { TypeIcon } from "../../primitives/TypeIcon/TypeIcon";
import styles from "./BayContents.module.css";
import { DroneTooltip } from "./DroneTooltip";
import { FighterTubes } from "./FighterTubes";

export type Bay = "cargo" | "droneBay" | "fighterBay";

/** What a drop on the open list does: the same as on the bay's button. */
export type BayDrop = DropZoneProps;

const baySlotTypes: Record<Bay, BaySlotType> = { cargo: "cargo", droneBay: "drone_bay", fighterBay: "fighter_bay" };

const emptyText: Record<Bay, string> = {
  cargo: "No Cargo Items Simulated",
  droneBay: "No Drones Simulated",
  fighterBay: "No Fighters Simulated in Fighter Bay",
};

/**
 * EVE's list of what is in a bay, anchored to its bay button; the fighter bay's has its tubes above.
 * A double click on what is in the cargo fits it, as do Enter and its menu; hovering it previews that.
 * A drop on it is a drop on the bay.
 */
export function BayContents({
  controller,
  bay,
  label,
  drop,
}: {
  controller: PopoverController;
  bay: Bay;
  label: string;
  drop?: BayDrop;
}) {
  const store = useFitStore();
  const sde = useSde();
  const { start, end } = useDrag();
  const { show: showMutate } = useMutate();
  const { open, menu } = useContextMenu();
  const contents = useBayContents(bay);
  const iconRefs = useRef(new Map<string, HTMLElement>());
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const hovered = useRef(false);
  const placement = usePlacement();
  const refuses = useFitRefuses();
  const { refuse, hold, release } = useRefusal();
  const { show, clear } = usePreview();
  const cargo = bay === "cargo";
  const drones = bay === "droneBay";
  const fighters = bay === "fighterBay";
  const { fit, stats } = useSnapshot();
  const maxActive = stats.character.get("maxActiveDrones") ?? 0;
  const launched = fighters ? fit.items.flatMap((item, ref) => (item.slot.type === "fighter_tube" ? [ref] : [])) : [];
  const all = [...contents.flatMap(({ refs }) => refs), ...launched];

  if (!fighters && contents.length === 0) {
    return (
      <Popover controller={controller} manual group="bay" className={styles.panel} data-empty {...drop}>
        {emptyText[bay]}
      </Popover>
    );
  }

  const setQuantity = ({ type: { id: typeId }, mutatedFrom, refs }: BayContent, quantity: number) => {
    if (mutatedFrom && drones) store.setMutatedDroneQuantity(mutatedFrom.id, quantity);
    else if (mutatedFrom) store.setQuantity(refs[0]!, quantity);
    else if (drones) store.setDroneQuantity(typeId, quantity);
    else if (fighters) store.setFighterBayQuantity(typeId, quantity);
    else store.setCargoQuantity(typeId, quantity);
  };

  /** Fits one of a cargo row where EVE would, out of the cargo; a charge loads and stays as the reload, a mutated item keeps its roll. */
  const fitter = ({ type, refs }: BayContent) => {
    const place = placement(type)?.type;
    if (!cargo || place === undefined || place === "cargo") return undefined;
    return () => {
      if (refuses(type)) refuse(type.id);
      else store.fitBayItem(refs[0]!);
    };
  };

  // Only what this list showed or held goes away when it stops: a hover elsewhere keeps its own.
  const previewed = "cargo-row";
  const unhover = () => {
    if (!hovered.current) return;
    hovered.current = false;
    clear(previewed);
    release();
  };
  const hover = ({ type, refs }: BayContent, hovering: boolean) => {
    if (!hovering) unhover();
    else {
      hovered.current = true;
      if (refuses(type)) hold(type.id);
      else show((draft) => void draft.fitBayItem(refs[0]!), previewed);
    }
  };

  /** Fit to Ship, and mutating one of a row, as EVE does with a mutaplasmid on an item in the cargo. */
  const openCargoMenu = (event: MouseEvent, content: BayContent) => {
    const { type, mutatedFrom, refs } = content;
    const fitOne = fitter(content);
    const unmutated = mutatedFrom ?? type;
    const mutable =
      canMutate(sde, unmutated) &&
      (mutatedFrom === undefined || mutationRollOf(sde, fit.items[refs[0]!]!) !== undefined);
    // Beside the list, not over it, as the list stays open.
    const anchor = { element: controller.getPanelAnchor(), side: "right" } as const;
    const edit = (ref: number | undefined) => {
      if (ref !== undefined) showMutate({ type: "cargo" }, anchor, unmutated.id, ref);
    };
    const mutate = () =>
      edit(
        mutatedFrom
          ? refs[0]
          : store.setBayItemMutation(refs[0]!, rollMutation(sde, type.id, mutaplasmidsOf(sde, type.id)[0]!.id, "base")),
      );
    open(event, [
      fitOne && { label: "Fit to Ship", onSelect: fitOne },
      "separator",
      mutable && { label: mutatedFrom ? "Edit Mutation" : "Mutate", onSelect: mutate },
      mutatedFrom && { label: "Remove Mutation", onSelect: () => store.setBayItemMutation(refs[0]!, undefined) },
    ]);
  };

  const openMenu = (event: MouseEvent, { type, mutatedFrom, refs }: BayContent) => {
    const unmutated = mutatedFrom ?? type;
    if (!canMutate(sde, unmutated) || (mutatedFrom && !mutatedDronesOf(sde, fit, mutatedFrom.id))) return;
    const mutate = () => {
      if (!mutatedFrom)
        store.setDronesMutation(refs, rollMutation(sde, type.id, mutaplasmidsOf(sde, type.id)[0]!.id, "base"));
      showMutate({ type: "drone_bay" }, { element: controller.getAnchor(), side: "right" }, unmutated.id);
    };
    open(event, [
      { label: mutatedFrom ? "Edit Mutation" : "Mutate", onSelect: mutate },
      mutatedFrom && { label: "Remove Mutation", onSelect: () => store.setDronesMutation(refs, undefined) },
    ]);
  };

  return (
    <Popover
      controller={controller}
      manual
      group="bay"
      className={styles.panel}
      data-drones={drones || undefined}
      data-fighters={fighters || undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen) unhover();
      }}
      {...drop}
    >
      {drones && (
        <div className={styles.activeDrones}>
          Active drones: {stats.ship.get("droneActive") ?? 0} / {maxActive}
        </div>
      )}
      {fighters && <FighterTubes />}
      {menu}
      {contents.length === 0 ? (
        <div className={styles.none}>{emptyText[bay]}</div>
      ) : (
        <ul className={styles.list} aria-label={label}>
          {contents.map((content, index) => {
            const { type, quantity, refs, key, mutatedFrom } = content;
            // Mutated drones of a kind share a row, so which one would go is not known.
            const rowDrag: DragSourceSpec | undefined =
              drones && mutatedFrom !== undefined
                ? undefined
                : {
                    label: type.name,
                    effect: "copyMove",
                    dragImage: () => {
                      const icon = iconRefs.current.get(key);
                      return icon === undefined ? undefined : { element: icon, offsetX: 0, offsetY: 0 };
                    },
                    onStart: () => {
                      unhover();
                      start({ type: "type", typeId: type.id, from: baySlotTypes[bay], ref: refs[0] });
                    },
                    onEnd: end,
                  };
            const shown = refs.find((ref) => fit.items[ref]?.state === "active") ?? refs[0]!;
            const name = mutatedFrom ? `Mutated ${mutatedFrom.name}` : type.name;
            const fitOne = fitter(content);
            const activate = fitOne && {
              role: "button",
              tabIndex: 0,
              onKeyDown: (event: KeyboardEvent) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                fitOne();
              },
            };
            return (
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Opens the menu of its row.
              <li
                key={key}
                className={styles.row}
                onMouseEnter={fitOne && (() => hover(content, true))}
                onMouseLeave={fitOne && (() => hover(content, false))}
                onContextMenu={
                  drones
                    ? (event) => openMenu(event, content)
                    : cargo
                      ? (event) => openCargoMenu(event, content)
                      : undefined
                }
              >
                <span className={styles.quantityWrap}>
                  <Quantity name={name} value={quantity} onChange={(value) => setQuantity(content, value)} />
                </span>
                <Tooltip
                  label={
                    drones ? <DroneTooltip itemRef={shown} typeId={type.id} mutatedFrom={mutatedFrom?.id} /> : undefined
                  }
                >
                  <Draggable
                    ref={(element) => {
                      if (element === null) iconRefs.current.delete(key);
                      else iconRefs.current.set(key, element);
                    }}
                    className={styles.icon}
                    spec={rowDrag}
                    onDoubleClick={fitOne}
                  >
                    <TypeIcon typeId={type.id} />
                  </Draggable>
                </Tooltip>
                <Draggable className={styles.middle} spec={rowDrag} onDoubleClick={fitOne} {...activate}>
                  <span className={styles.name} data-mutated={mutatedFrom !== undefined || undefined}>
                    {name}
                  </span>
                  {drones && <DroneSelection content={content} max={maxActive} />}
                </Draggable>
                <button
                  ref={(button) => {
                    if (button === null) removeButtons.current.delete(key);
                    else removeButtons.current.set(key, button);
                  }}
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove ${name}`}
                  onClick={() => {
                    const next = contents[index + 1] ?? contents[index - 1];
                    store.remove(...refs);
                    if (next !== undefined) removeButtons.current.get(next.key)?.focus();
                    else if (!fighters) controller.close();
                  }}
                >
                  <Icon name="close" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {all.length > 0 && (
        <button
          type="button"
          className={styles.removeAll}
          onClick={() => {
            store.remove(...all);
            controller.close();
          }}
        >
          Remove All
        </button>
      )}
    </Popover>
  );
}

/** One box per drone the character can launch. */
function DroneSelection({
  content: { type, quantity, active, mutatedFrom },
  max,
}: {
  content: BayContent;
  max: number;
}) {
  const store = useFitStore();
  const room = useDroneRoom(mutatedFrom ?? type);
  const select = (count: number) => {
    if (mutatedFrom) store.setActiveMutatedDrones(mutatedFrom.id, count);
    else store.setActiveDrones(type.id, count);
  };

  return (
    <span
      className={styles.selection}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A <fieldset> is for form controls.
      role="group"
      aria-label={`Active ${mutatedFrom ? `Mutated ${mutatedFrom.name}` : type.name}`}
    >
      Selected:
      {Array.from({ length: Math.max(max, active) }, (_, index) => {
        const count = index + 1;
        const state = count <= active ? "active" : count > quantity ? "none" : count <= active + room ? "open" : "over";
        return (
          <button
            key={count}
            type="button"
            className={styles.box}
            aria-label={`${count} active`}
            aria-pressed={count === active}
            data-state={state}
            disabled={state === "over" || state === "none"}
            onClick={() => select(count === active ? count - 1 : count)}
          >
            {count <= active && "×"}
          </button>
        );
      })}
    </span>
  );
}

/** EVE's count of a row, which turns into a spinner on hover and focus. */
function Quantity({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string>();
  const cancelled = useRef(false);
  const current = draft !== undefined && /^\d+$/.test(draft) ? Number(draft) : value;
  const shown = draft ?? String(value);

  const set = (next: number) => {
    setDraft(undefined);
    if (Number.isSafeInteger(next) && next >= 1 && next !== value) onChange(next);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") set(current);
    if (event.key === "Escape") {
      // Escape cancels an edit; only without one does it close the bay.
      if (draft !== undefined) event.preventDefault();
      cancelled.current = true;
      setDraft(undefined);
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      set(current + (event.key === "ArrowUp" ? 1 : -1));
    }
  };

  return (
    <span className={styles.quantity}>
      <input
        type="number"
        className={styles.count}
        style={{ width: `${Math.max(1, shown.length)}ch` }}
        aria-label={`Number of ${name}`}
        min={1}
        value={shown}
        onChange={(event) => {
          cancelled.current = false;
          setDraft(event.target.value);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (draft !== undefined && !cancelled.current) set(current);
          else setDraft(undefined);
        }}
      />
      <span className={styles.quantitySuffix}>
        <span className={styles.times}>x</span>
        <span className={styles.steps}>
          <button type="button" tabIndex={-1} aria-label={`One more ${name}`} onClick={() => set(current + 1)}>
            <Icon name="arrow-up" />
          </button>
          <button type="button" tabIndex={-1} aria-label={`One fewer ${name}`} onClick={() => set(current - 1)}>
            <Icon name="arrow-down" />
          </button>
        </span>
      </span>
    </span>
  );
}
