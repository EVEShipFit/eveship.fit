import { polar } from "./geometry";
import styles from "./WheelGauge.module.css";

export type WheelResource = "cpu" | "powergrid" | "calibration";

/**
 * Measured from EVE's 640×640 `fittingbase_gauge` texture in wheel-texture coordinates (centred at 0,0).
 * Angles are in degrees clockwise from the top; positive `sweep` runs clockwise, negative counter-clockwise.
 */
const GAUGE_RADIUS = 278.31;
const GAUGE_STROKE_WIDTH = 13.61;

const gauges: Record<WheelResource, { name: string; from: number; sweep: number }> = {
  cpu: { name: "CPU", from: 134.5, sweep: -44.3 },
  powergrid: { name: "Powergrid", from: 135, sweep: 45 },
  calibration: { name: "Calibration", from: 313, sweep: -30.5 },
};

export interface WheelGaugeProps {
  resource: WheelResource;
  used: number;
  total: number;
  valueText?: string;
}

export function WheelGauge({ resource, used, total, valueText }: WheelGaugeProps) {
  const { name, from, sweep } = gauges[resource];
  const share = total > 0 ? Math.min(Math.max(used / total, 0), 1) : 0;

  return (
    <svg
      className={styles.gauge}
      viewBox="-320 -320 640 640"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A <meter> cannot be drawn as EVE's arc.
      role="meter"
      aria-label={name}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={used}
      aria-valuetext={valueText}
      data-resource={resource}
      data-over={used > total || undefined}
    >
      {share > 0 && (
        <path d={gaugeArc(from, from + sweep * share, sweep > 0 ? 1 : 0)} strokeWidth={GAUGE_STROKE_WIDTH} />
      )}
    </svg>
  );
}

function gaugeArc(from: number, to: number, sweepFlag: 0 | 1): string {
  const start = polar(from, GAUGE_RADIUS);
  const end = polar(to, GAUGE_RADIUS);
  return `M ${start.x} ${start.y} A ${GAUGE_RADIUS} ${GAUGE_RADIUS} 0 0 ${sweepFlag} ${end.x} ${end.y}`;
}
