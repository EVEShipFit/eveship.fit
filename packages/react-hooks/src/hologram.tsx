import type { Hologram } from "@eveshipfit/hologram";
import type { ReactNode } from "react";

import { HologramContext } from "./context.js";

export interface HologramProviderProps {
  /** From `loadHologram` of `@eveshipfit/hologram`; undefined is as without a provider. */
  hologram: Hologram | undefined;
  children?: ReactNode;
}

export function HologramProvider({ hologram, children }: HologramProviderProps) {
  return <HologramContext value={hologram}>{children}</HologramContext>;
}
