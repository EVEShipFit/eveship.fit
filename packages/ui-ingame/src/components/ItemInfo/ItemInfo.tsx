import type { FitStore } from "@eveshipfit/fitting";
import {
  formatNumber,
  slotName,
  useCharges,
  useFitStore,
  useHullRefuses,
  useImages,
  useInfo,
  usePreview,
  useRefusal,
  useSde,
  useShowInfo,
  useSnapshotIfAny,
  useTypePrice,
  type Info,
  type InfoAttribute,
  type ShownInfo,
} from "@eveshipfit/react";
import type { SdeType } from "@eveshipfit/sde-loader";
import { useEffect, useEffectEvent, useId, useState } from "react";

import { Icon } from "../../primitives/Icon/Icon";
import { AnchoredPopover } from "../../primitives/Popover/Popover";
import { TypeIcon } from "../../primitives/TypeIcon/TypeIcon";
import { FALLBACK_BEACON_ICON_TYPE_ID } from "../ItemBrowser/Effects";
import styles from "./ItemInfo.module.css";

/** EVE's Show Info of what `useShowInfo` shows, next to what asked for it. */
export function ItemInfo() {
  const { shown, close } = useShowInfo();
  if (shown === undefined) return null;
  const { typeId, ref } = shown.target;
  return <InfoCard key={ref === undefined ? `type ${typeId}` : `item ${ref}`} shown={shown} onClose={close} />;
}

type Tab = "attributes" | "variations";

function InfoCard({ shown: { target, anchor }, onClose }: { shown: ShownInfo; onClose: () => void }) {
  const sde = useSde();
  const images = useImages();
  const info = useInfo(target);
  const { type, fitted, ship, variations } = info;
  const price = useTypePrice(target.typeId);
  const tabId = useId();
  const [picked, setPicked] = useState<Tab>("attributes");
  const tabs: Tab[] = variations.length > 1 ? ["attributes", "variations"] : ["attributes"];
  const tab = tabs.includes(picked) ? picked : "attributes";
  const displayName = type?.categoryId === 2 ? (sde.beaconLabel(target.typeId) ?? type.name) : type?.name;
  const iconTypeId =
    type?.categoryId === 2 && images.typeIcon(target.typeId) === undefined
      ? FALLBACK_BEACON_ICON_TYPE_ID
      : target.typeId;

  return (
    <AnchoredPopover anchor={anchor} label={`Info on ${displayName ?? ""}`} onClose={onClose} className={styles.card}>
      <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
        <Icon name="close" />
      </button>
      <header className={styles.header}>
        <span className={styles.typeIcon}>
          <TypeIcon typeId={iconTypeId} size={64} />
        </span>
        <div className={styles.title}>
          <h2 className={styles.name}>{displayName}</h2>
          {info.mutatedFrom !== undefined && <span className={styles.muted}>Mutated {info.mutatedFrom.name}</span>}
          {price !== undefined && (
            <span className={styles.muted}>{formatNumber(price, { decimals: 0 })} ISK Est. price</span>
          )}
          <span>
            {ship
              ? "Hull"
              : fitted === undefined
                ? "Not fitted"
                : `${fitted.charge ? "Loaded" : "Fitted"} · ${slotName(fitted.slot)}`}
          </span>
        </div>
      </header>
      <div className={styles.tabs} role="tablist">
        {tabs.map((name) => (
          <button
            key={name}
            type="button"
            id={`${tabId}-${name}`}
            className={styles.tab}
            role="tab"
            aria-selected={name === tab}
            onClick={() => setPicked(name)}
          >
            {tabLabels[name]}
          </button>
        ))}
      </div>
      <div className={styles.panel} role="tabpanel" aria-labelledby={`${tabId}-${tab}`}>
        {tab === "attributes" ? (
          <Attributes attributes={info.attributes} />
        ) : (
          <Variations shown={{ target, anchor }} info={info} />
        )}
      </div>
    </AnchoredPopover>
  );
}

const tabLabels: Record<Tab, string> = { attributes: "Attributes", variations: "Variations" };

function Attributes({ attributes }: { attributes: readonly InfoAttribute[] }) {
  const images = useImages();
  return (
    <dl className={styles.list}>
      {attributes.map((attribute) => {
        const icon = images.attributeIcon(attribute.id);
        return (
          <div key={attribute.id} className={styles.row}>
            <dt>
              {icon === undefined ? (
                <span className={styles.icon} />
              ) : (
                <img className={styles.icon} src={icon} alt="" />
              )}
              <span>{attribute.name}</span>
            </dt>
            <dd data-change={attribute.change}>{attribute.text}</dd>
          </div>
        );
      })}
    </dl>
  );
}

const PREVIEW_TARGET = "item-info";

/** By meta group; when fitted, hovering one previews it in place of the fitted one, and double clicking fits it there. */
function Variations({ shown: { target, anchor }, info: { fitted, variations } }: { shown: ShownInfo; info: Info }) {
  const sde = useSde();
  const store = useFitStore();
  const preview = usePreview();
  const { show } = useShowInfo();
  const refuses = useHullRefuses();
  const { refuse, hold, release } = useRefusal();
  const { ref } = target;

  const clearPreview = useEffectEvent(() => {
    preview.clear(PREVIEW_TARGET);
    release();
  });
  useEffect(() => () => clearPreview(), []);

  const fit = useSnapshotIfAny()?.fit;
  const module = typeof ref === "number" ? fit?.items[ref] : undefined;
  const charges = useCharges(fitted?.charge ? module?.type_id : undefined);
  const swapper = (type: SdeType) => {
    if (fitted === undefined || typeof ref !== "number") return undefined;
    if (fitted.charge && !charges.includes(type)) return undefined;
    if (!fitted.charge && refuses(type)) {
      return {
        hover: (hovering: boolean) => (hovering ? hold(type.id) : release()),
        activate: () => refuse(type.id),
      };
    }
    const swap = (draft: FitStore) => (fitted.charge ? draft.setCharge(ref, type.id) : draft.setType(ref, type.id));
    return {
      hover: (hovering: boolean) => {
        if (hovering) preview.show(swap, PREVIEW_TARGET);
        else preview.clear(PREVIEW_TARGET);
      },
      activate: () => {
        swap(store);
        const item = store.getSnapshot().fit.items[ref];
        if ((fitted.charge ? item?.charge?.type_id : item?.type_id) === type.id) show({ typeId: type.id, ref }, anchor);
      },
    };
  };

  const groups = Map.groupBy(variations, (type) => type.metaGroupId);

  return (
    <ul className={styles.list}>
      {[...groups].map(([metaGroupId, types]) => (
        <li key={metaGroupId ?? 0}>
          <h3 className={styles.metaGroup}>{sde.metaGroup(metaGroupId ?? 0)?.name ?? "Other"}</h3>
          <ul className={styles.variations}>
            {types.map((type) => {
              const swap = swapper(type);
              return (
                <Variation
                  key={type.id}
                  type={type}
                  current={type.id === target.typeId}
                  onHover={swap?.hover}
                  onActivate={swap?.activate}
                  onInfo={() => show({ typeId: type.id }, anchor)}
                />
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}

interface VariationProps {
  type: SdeType;
  current: boolean;
  onHover: ((hovering: boolean) => void) | undefined;
  onActivate: (() => void) | undefined;
  onInfo: () => void;
}

function Variation({ type, current, onHover, onActivate, onInfo }: VariationProps) {
  const label = (
    <>
      <span className={styles.variationIcon}>
        <TypeIcon typeId={type.id} />
      </span>
      <span>{type.name}</span>
    </>
  );
  return (
    <li className={styles.row} aria-current={current || undefined}>
      {current || onActivate === undefined ? (
        <div className={styles.variation}>{label}</div>
      ) : (
        <button
          type="button"
          className={styles.variation}
          title="Double click to fit this instead"
          onDoubleClick={onActivate}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            onActivate();
          }}
          onMouseEnter={() => onHover?.(true)}
          onMouseLeave={() => onHover?.(false)}
          onFocus={() => onHover?.(true)}
          onBlur={() => onHover?.(false)}
        >
          {label}
        </button>
      )}
      <button type="button" className={styles.info} aria-label={`Show Info on ${type.name}`} onClick={onInfo}>
        <Icon name="module-info" />
      </button>
    </li>
  );
}
