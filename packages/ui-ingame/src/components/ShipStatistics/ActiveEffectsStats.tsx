import type { ActiveEffectSource, EffectModifierRow } from "@eveshipfit/fitting";
import { useImages, useIncomingEffects, usePreview, useShowInfo, useSnapshot } from "@eveshipfit/react";
import type { MouseEvent } from "react";

import { useContextMenu } from "../../primitives/ContextMenu/ContextMenu";
import { Icon } from "../../primitives/Icon/Icon";
import { StatsSection } from "../../primitives/StatsSection/StatsSection";
import { Tooltip, TooltipText } from "../../primitives/Tooltip/Tooltip";
import { TypeIcon } from "../../primitives/TypeIcon/TypeIcon";
import { FALLBACK_BEACON_ICON_TYPE_ID } from "../ItemBrowser/Effects";
import styles from "./ShipStatistics.module.css";

const TOGGLE_PREVIEW_TARGET = "active-effect-toggle";

/** Per-source incoming projections (environment beacons, future fleet boosters and projected effects). */
export function ActiveEffectsStats() {
  const { effects, setOnline, remove } = useIncomingEffects();
  const committed = useSnapshot().incoming;
  const images = useImages();
  const preview = usePreview();
  const { show: showInfo } = useShowInfo();
  const { open, menu } = useContextMenu();

  if (effects.length === 0) return null;

  const liveOnlineById = new Map(committed.map((source) => [source.id, source.online]));
  const iconTypeId = (typeId: number) =>
    images.typeIcon(typeId) !== undefined ? typeId : FALLBACK_BEACON_ICON_TYPE_ID;

  const openMenu = (event: MouseEvent<HTMLElement>, entry: ActiveEffectSource, liveOnline: boolean) => {
    const anchor = event.currentTarget;
    const { source } = entry;
    open(event, [
      {
        label: "Show Info",
        icon: "module-info",
        onSelect: () => showInfo({ typeId: source.typeId }, { element: anchor, side: "left" }),
      },
      "separator",
      {
        label: liveOnline ? "Put Offline" : "Put Online",
        onSelect: () => {
          preview.clear(TOGGLE_PREVIEW_TARGET);
          setOnline(source.id, !liveOnline);
        },
      },
      {
        label: "Remove",
        onSelect: () => {
          preview.clear(TOGGLE_PREVIEW_TARGET);
          remove(source.id);
        },
      },
    ]);
  };

  return (
    <StatsSection title="Active Effects">
      <div className={styles.effects}>
        {effects.map((entry) => {
          const { source, name, rows } = entry;
          // Use the committed online state for toggle actions so hovering the toggle to preview offline
          // does not invert what clicking the toggle commits.
          const liveOnline = liveOnlineById.get(source.id) ?? source.online;
          return (
            <div key={source.id} className={styles.effectSource} data-offline={!source.online || undefined}>
              {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Context menu for the active effect source header. */}
              <div className={styles.effectHeader} onContextMenu={(event) => openMenu(event, entry, liveOnline)}>
                <Tooltip label={liveOnline ? "Put Offline" : "Put Online"}>
                  <button
                    type="button"
                    className={styles.effectPower}
                    aria-label={liveOnline ? `Put ${name} offline` : `Put ${name} online`}
                    aria-pressed={liveOnline}
                    onMouseEnter={() =>
                      preview.show((draft) => draft.setIncomingOnline(source.id, !liveOnline), TOGGLE_PREVIEW_TARGET)
                    }
                    onMouseLeave={() => preview.clear(TOGGLE_PREVIEW_TARGET)}
                    onClick={() => {
                      preview.clear(TOGGLE_PREVIEW_TARGET);
                      setOnline(source.id, !liveOnline);
                    }}
                  >
                    <Icon name="module-power" />
                  </button>
                </Tooltip>
                <span className={styles.effectIcon}>
                  <TypeIcon typeId={iconTypeId(source.typeId)} size={20} marker={false} />
                </span>
                <span className={styles.effectName} title={name}>
                  {name}
                </span>
                <Tooltip label="Remove">
                  <button
                    type="button"
                    className={styles.effectRemove}
                    aria-label={`Remove ${name}`}
                    onClick={() => {
                      preview.clear(TOGGLE_PREVIEW_TARGET);
                      remove(source.id);
                    }}
                  >
                    <Icon name="close" />
                  </button>
                </Tooltip>
              </div>
              {rows.length > 0 && (
                <ul className={styles.effectRows} aria-label={`${name} effects`}>
                  {rows.map((row) => (
                    <li key={row.key} className={styles.effectRowItem}>
                      <Tooltip label={() => renderEffectRowTooltip(row, name, source.online)}>
                        <div
                          className={styles.effectRow}
                          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard focus reveals the buff details tooltip.
                          tabIndex={0}
                          data-overridden={row.overridden || undefined}
                          data-polarity={source.online && !row.overridden ? row.polarity : undefined}
                        >
                          <span className={styles.effectRowLabel}>{row.label}</span>
                          {row.valueText !== "" && <span className={styles.effectRowValue}>{row.valueText}</span>}
                        </div>
                      </Tooltip>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      {menu}
    </StatsSection>
  );
}

function renderEffectRowTooltip(row: EffectModifierRow, sourceName: string, online: boolean) {
  const lines: string[] = [];
  if (row.valueText !== "") lines.push(`Modifier: ${row.valueText}`);
  if (row.affectedAttributes.length > 0) lines.push(`Affects: ${row.affectedAttributes.join(", ")}`);
  lines.push(`Source: ${sourceName}${online ? "" : " (Offline)"}`);
  if (row.overridden && row.overriddenBy !== undefined) {
    lines.push(`Overridden by: ${row.overriddenBy}`);
  }
  return (
    <TooltipText
      title={row.label}
      description={
        <span className={styles.effectTooltipLines}>
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      }
    />
  );
}
