export type SensorRace = "amarr" | "caldari" | "gallente" | "minmatar";

export const sensorAttributes = {
  amarr: "scanRadarStrength",
  caldari: "scanGravimetricStrength",
  gallente: "scanMagnetometricStrength",
  minmatar: "scanLadarStrength",
} as const satisfies Record<SensorRace, string>;

const races = Object.keys(sensorAttributes) as SensorRace[];

type SensorValue = number | undefined | { readonly value: number | undefined };

function strengthOf(sensor: SensorValue): number {
  return (typeof sensor === "object" ? sensor.value : sensor) ?? 0;
}

/** EVE shows the strongest; the first of a tie. */
export function strongestSensor(strengths: Record<SensorRace, SensorValue>): SensorRace {
  return races.reduce((best, race) => (strengthOf(strengths[race]) > strengthOf(strengths[best]) ? race : best));
}
