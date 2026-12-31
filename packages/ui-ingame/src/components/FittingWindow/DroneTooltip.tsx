import type { ItemRef } from "@eveshipfit/fitting";
import { useDroneLines } from "@eveshipfit/react";

import { ModuleLineList } from "../FittingWheel/ModuleLines";
import { MutatedFrom, TypeRow } from "../FittingWheel/ModuleTooltip";
import styles from "../FittingWheel/ModuleTooltip.module.css";

/** What EVE shows when hovering a drone in the drone bay. */
export function DroneTooltip({
  itemRef,
  typeId,
  mutatedFrom,
}: {
  itemRef: ItemRef;
  typeId: number;
  mutatedFrom?: number;
}) {
  const lines = useDroneLines(itemRef, typeId);

  return (
    <span className={styles.tooltip}>
      <TypeRow typeId={typeId} />
      {mutatedFrom !== undefined && <MutatedFrom typeId={mutatedFrom} />}
      <ModuleLineList lines={lines} />
    </span>
  );
}
