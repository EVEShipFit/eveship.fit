import {
  useBeaconEffects,
  useBeaconTree,
  useDrag,
  useFitStore,
  useHasFit,
  useImages,
  usePreview,
  useShowInfo,
} from "@eveshipfit/react";
import type { BeaconCategory, BeaconEntry, BeaconGroupNode } from "@eveshipfit/sde-loader";
import { useMemo, useRef, useState, type MouseEvent } from "react";

import { useContextMenu } from "../../primitives/ContextMenu/ContextMenu";
import type { DragSourceSpec } from "../../primitives/DragDrop/DragDrop";
import { FilterToggle } from "../../primitives/FilterToggle/FilterToggle";
import { Icon, useIconUrl, type IconName } from "../../primitives/Icon/Icon";
import { Tooltip, TooltipText } from "../../primitives/Tooltip/Tooltip";
import { TreeGroup, TreeLeaf, TreeList } from "../../primitives/TreeList/TreeList";
import { TypeIcon } from "../../primitives/TypeIcon/TypeIcon";
import styles from "./ItemBrowser.module.css";
import { Search } from "./Search";

/** Published Effect Beacon type whose icon serves as fallback for unpublished celestial beacons (e.g. Abyssal weather). */
export const FALLBACK_BEACON_ICON_TYPE_ID = 30844;

interface CategoryFilter {
  readonly category: BeaconCategory;
  readonly icon: IconName;
  readonly label: string;
}

const categoryFilters: readonly CategoryFilter[] = [
  { category: "wormhole", icon: "effect-wormhole", label: "Wormholes" },
  { category: "abyssal-weather", icon: "effect-abyssal", label: "Abyssal Weather" },
  { category: "abyssal-hazard", icon: "effect-hazard", label: "Abyssal Hazards & Pylons" },
  { category: "storm", icon: "effect-storm", label: "Metaliminal & Volatile Storms" },
  { category: "incursion", icon: "effect-incursion", label: "Incursions & System Events" },
];

interface BeaconActions {
  apply: (typeId: number) => void;
  hover: (typeId: number, hovering: boolean) => void;
  info: (typeId: number, anchor: unknown) => void;
  drag: (beacon: BeaconEntry) => DragSourceSpec;
  menu: (event: MouseEvent<HTMLElement>, beacon: BeaconEntry) => void;
}

/** The Effects tab of the `ItemBrowser`: browse, preview, and apply environment beacons. */
export function Effects() {
  const store = useFitStore();
  const noHullSelected = !useHasFit();
  const images = useImages();
  const { show, clear } = usePreview();
  const { start, end } = useDrag();
  const { show: showInfo } = useShowInfo();
  const { open, menu } = useContextMenu();
  const [search, setSearch] = useState("");
  const [categories, setCategories] = useState<ReadonlySet<BeaconCategory>>(() => new Set());
  const [collapses, setCollapses] = useState(0);
  const [hovered, setHovered] = useState<number>();
  const dragImage = useRef<HTMLSpanElement>(null);

  const query = search.trim().toLowerCase();
  const keep = useMemo(() => {
    if (query === "" && categories.size === 0) return undefined;
    return (beacon: BeaconEntry) => {
      if (categories.size > 0 && !categories.has(beacon.category)) return false;
      if (query === "") return true;
      return beacon.label.toLowerCase().includes(query) || beacon.type.name.toLowerCase().includes(query);
    };
  }, [query, categories]);
  const tree = useBeaconTree(keep);

  const toggleCategory = (category: BeaconCategory, pressed: boolean) => {
    const next = new Set(categories);
    if (pressed) next.add(category);
    else next.delete(category);
    setCategories(next);
  };

  const iconTypeId = (typeId: number) =>
    images.typeIcon(typeId) !== undefined ? typeId : FALLBACK_BEACON_ICON_TYPE_ID;

  const actions: BeaconActions = {
    apply: (typeId) => {
      if (noHullSelected) return;
      clear();
      store.addBeacon(typeId);
    },
    hover: (typeId, hovering) => {
      if (noHullSelected) return;
      if (hovering) {
        setHovered(typeId);
        show((draft) => void draft.addBeacon(typeId));
      } else {
        clear();
      }
    },
    info: (typeId, element) => showInfo({ typeId }, { element, side: "right" }),
    drag: (beacon) => ({
      label: beacon.label,
      effect: "copy",
      dragImage: () => {
        const image = dragImage.current;
        return image?.dataset.typeId === String(beacon.type.id)
          ? { element: image, offsetX: 32, offsetY: 32 }
          : undefined;
      },
      onStart: () => {
        if (noHullSelected) return false;
        clear();
        start({ type: "beacon", typeId: beacon.type.id });
      },
      onEnd: () => {
        end();
        clear();
      },
    }),
    menu: (event, beacon) => {
      const anchor = event.currentTarget;
      open(event, [
        { label: "Show Info", icon: "module-info", onSelect: () => actions.info(beacon.type.id, anchor) },
        "separator",
        !noHullSelected && { label: "Apply Effect", onSelect: () => actions.apply(beacon.type.id) },
      ]);
    },
  };

  const searching = query !== "";

  return (
    <>
      <Search
        value={search}
        onChange={(value) => {
          clear();
          setSearch(value);
        }}
        onCollapse={() => setCollapses(collapses + 1)}
      />
      <fieldset className={styles.filters} aria-label="Filters">
        {categoryFilters.map(({ category, icon, label }) => (
          <FilterToggle
            key={category}
            icon={icon}
            label={label}
            pressed={categories.has(category)}
            onPressedChange={(pressed) => toggleCategory(category, pressed)}
          />
        ))}
      </fieldset>
      <div className={styles.tree}>
        {tree.length === 0 ? (
          <p className={styles.empty}>No effects found</p>
        ) : (
          <TreeList key={`${collapses}-${searching ? query : ""}`} label="Effects">
            {tree.map((node) => (
              <BeaconGroup key={node.id} node={node} defaultOpen={searching} actions={actions} />
            ))}
          </TreeList>
        )}
      </div>
      {hovered !== undefined && (
        <span ref={dragImage} className={styles.dragImage} data-type-id={hovered} aria-hidden>
          <TypeIcon typeId={iconTypeId(hovered)} size={64} marker={false} loading="eager" />
        </span>
      )}
      {menu}
    </>
  );
}

function BeaconGroup({
  node,
  defaultOpen,
  actions,
}: {
  node: BeaconGroupNode;
  defaultOpen: boolean;
  actions: BeaconActions;
}) {
  const folder = useIconUrl("folder");

  return (
    <TreeGroup label={node.name} icon={folder} defaultOpen={defaultOpen}>
      {() => (
        <>
          {node.children.map((child) => (
            <BeaconGroup key={child.id} node={child} defaultOpen={defaultOpen} actions={actions} />
          ))}
          {node.beacons.map((beacon) => (
            <BeaconLeaf key={beacon.type.id} beacon={beacon} actions={actions} />
          ))}
        </>
      )}
    </TreeGroup>
  );
}

function BeaconLeaf({ beacon, actions }: { beacon: BeaconEntry; actions: BeaconActions }) {
  return (
    <TreeLeaf
      label={beacon.label}
      renderTooltip={() => <BeaconTooltip beacon={beacon} />}
      onActivate={() => actions.apply(beacon.type.id)}
      onHover={(hovering) => actions.hover(beacon.type.id, hovering)}
      drag={actions.drag(beacon)}
      onContextMenu={(event) => actions.menu(event, beacon)}
      after={
        <Tooltip label="Show Info">
          <button
            type="button"
            className={styles.info}
            aria-label={`Show Info on ${beacon.label}`}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation();
              actions.info(beacon.type.id, event.currentTarget);
            }}
          >
            <Icon name="module-info" />
          </button>
        </Tooltip>
      }
    />
  );
}

function BeaconTooltip({ beacon }: { beacon: BeaconEntry }) {
  const rows = useBeaconEffects(beacon.type.id);
  return (
    <TooltipText
      title={beacon.label}
      description={
        rows.length > 0 && (
          <span className={styles.effectSummary}>
            {rows.map((row) => (
              <span key={row.key}>
                {row.label}: {row.valueText}
              </span>
            ))}
          </span>
        )
      }
    />
  );
}
