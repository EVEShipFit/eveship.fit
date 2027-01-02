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
      {views.map((option) => {
        const checked = view === option.view;
        return (
          <label key={option.view} className={styles.view} data-checked={checked || undefined}>
            {checked && <span className={styles.activeBg} aria-hidden />}
            <input type="radio" name={group} checked={checked} onChange={() => onChange(option.view)} />
            <span className={styles.label}>{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}
