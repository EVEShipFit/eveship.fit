import type { Hologram } from "@eveshipfit/hologram";
import { useContext } from "react";

import { HologramContext } from "../context.js";

/** Undefined outside a `<HologramProvider>`; the hologram is optional. */
export function useHologram(): Hologram | undefined {
  return useContext(HologramContext);
}
