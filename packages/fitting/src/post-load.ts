import type { DogmaBackend } from "./backend.js";
import type { Character, Fit } from "./types.js";

/** The fit with the states EVE gives an imported EFT, DNA or ESI fit. */
export function postLoad(backend: DogmaBackend, fit: Fit, character: Character): Fit {
  const { character: _, ...settled } = backend.postLoad({ ...fit, character });
  return settled;
}
