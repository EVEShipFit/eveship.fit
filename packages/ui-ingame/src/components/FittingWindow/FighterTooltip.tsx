import type { ItemRef } from "@eveshipfit/fitting";
import { useFighterLines } from "@eveshipfit/react";

import { ModuleLineList } from "../FittingWheel/ModuleLines";
import { TypeRow } from "../FittingWheel/ModuleTooltip";
import styles from "../FittingWheel/ModuleTooltip.module.css";

/** What EVE shows when hovering a squadron; the abilities of the first and third slot. */
export function FighterTooltip({ itemRef, typeId, quantity }: { itemRef: ItemRef; typeId: number; quantity: number }) {
  const lines = useFighterLines(itemRef, typeId, quantity);

  return (
    <span className={styles.tooltip}>
      <TypeRow typeId={typeId} count={quantity > 1 ? `${quantity}x` : undefined} />
      <ModuleLineList lines={lines} />
    </span>
  );
}
