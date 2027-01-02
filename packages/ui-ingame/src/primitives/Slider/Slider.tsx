import { useEffect, useEffectEvent, useRef, type CSSProperties } from "react";

import styles from "./Slider.module.css";

export interface SliderProps {
  label: string;
  min: number;
  max: number;
  value: number;
  /** Neutral point along the track, marked with a tick and used as the gradient midpoint. */
  base?: number;
  /** Whether higher values are better; flips the low-to-high track gradient when `false`. */
  highIsGood?: boolean;
  /** Formatted value announced to assistive technology. */
  valueText?: string;
  onChange: (value: number) => void;
  /** Called when the user finishes adjusting the slider (pointer release, blur, or keyboard commit). */
  onFinish?: () => void;
}

/** A continuous range slider with an optional neutral-point marker and good/bad gradient track. */
export function Slider({
  label,
  min,
  max,
  value,
  base,
  highIsGood = true,
  valueText,
  onChange,
  onFinish,
}: SliderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const released = useEffectEvent(() => onFinish?.());

  useEffect(() => {
    const input = inputRef.current;
    const listener = () => released();
    input?.addEventListener("change", listener);
    return () => input?.removeEventListener("change", listener);
  }, []);

  const span = max - min;
  const basePosition = base === undefined ? undefined : `${span === 0 ? 50 : ((base - min) / span) * 100}%`;

  return (
    <span
      className={styles.slider}
      style={basePosition === undefined ? undefined : ({ "--base": basePosition } as CSSProperties)}
      data-base={basePosition !== undefined || undefined}
      data-high-is-good={highIsGood || undefined}
    >
      <input
        ref={inputRef}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step="any"
        value={value}
        aria-valuetext={valueText}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        onPointerUp={onFinish}
        onBlur={onFinish}
      />
    </span>
  );
}
