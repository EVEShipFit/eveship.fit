import { useId } from "react";

import styles from "./WheelHullView.module.css";

export type HullView = "2d" | "3d";

export interface WheelHullViewProps {
  view: HullView;
  onChange: (view: HullView) => void;
}

const views: readonly { view: HullView; label: string }[] = [
  { view: "2d", label: "2D" },
  { view: "3d", label: "3D" },
];

/** Picks between the ship as a picture and in 3D, at the bottom of the middle of the wheel. */
export function WheelHullView({ view, onChange }: WheelHullViewProps) {
  const group = useId();

  return (
    <div className={styles.views} role="radiogroup" aria-label="Ship view">
      {views.map((option) => (
        <label key={option.view} className={styles.view}>
          <input type="radio" name={group} checked={view === option.view} onChange={() => onChange(option.view)} />
          {option.label}
        </label>
      ))}
    </div>
  );
}
