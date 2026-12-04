import { HologramHull } from "@eveshipfit/hologram";
import { useShownSnapshot } from "@eveshipfit/react-hooks";
import { WheelHull } from "@eveshipfit/ui-ingame";

const HOLOGRAM_KEY = "eveshipfit.hologram";

/** Whether the ship was last picked to show in 3D. */
export function keptHologram(): boolean {
  try {
    return localStorage.getItem(HOLOGRAM_KEY) === "true";
  } catch (error) {
    console.error(error);
    return false;
  }
}

export function keepHologram(hologram: boolean) {
  try {
    localStorage.setItem(HOLOGRAM_KEY, String(hologram));
  } catch (error) {
    console.error(error);
  }
}

/** The ship of the fit in 3D. */
export function Hologram() {
  const typeId = useShownSnapshot().fit.ship.type_id;
  return (
    <HologramHull typeId={typeId} baseUrl="/hulls/">
      <WheelHull typeId={typeId} />
    </HologramHull>
  );
}
