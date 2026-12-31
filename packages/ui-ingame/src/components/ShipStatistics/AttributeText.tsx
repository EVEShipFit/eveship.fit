import type { AttributeValue } from "@eveshipfit/react";

import styles from "./ShipStatistics.module.css";

export function AttributeText({ value }: { value: AttributeValue }) {
  return (
    <span className={styles.attribute} data-change={value.change}>
      {value.text}
    </span>
  );
}
