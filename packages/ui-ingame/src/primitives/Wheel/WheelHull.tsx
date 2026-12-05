import { useHologram } from "@eveshipfit/react-hooks";

import styles from "./WheelHull.module.css";

export interface WheelHullProps {
  typeId: number;
}

/** The ship in the hologram's look when there is a screenshot of it, else EVE's render. */
export function WheelHull({ typeId }: WheelHullProps) {
  const screenshot = useHologram()?.ship(typeId)?.screenshot;

  return (
    <img
      className={screenshot === undefined ? styles.render : styles.screenshot}
      src={screenshot ?? `https://images.evetech.net/types/${typeId}/render?size=1024`}
      alt=""
      draggable={false}
    />
  );
}
