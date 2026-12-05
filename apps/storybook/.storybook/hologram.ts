import { loadHologram, type Hologram } from "@eveshipfit/hologram";
import hologramUrl from "@eveshipfit/hologram/dist/hologram.dat?url";

let hologram: Promise<Hologram> | undefined;

export function loadAllHologram(): Promise<Hologram> {
  // main.ts serves its files at /hologram/.
  hologram ??= loadHologram({ url: hologramUrl }, { baseUrl: "/hologram/" });
  return hologram;
}
