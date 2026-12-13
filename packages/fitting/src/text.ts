import { import_fit, save_eft, save_esf } from "@eveshipfit/dogma-engine";

import type { Character, Fit } from "./types.js";

export type TextFormat = "eft" | "esf";

/** The fit in any format a user pastes; each but esf/1 gets the states EVE gives an imported fit. */
export function loadText(text: string, character: Character): Fit {
  const { character: _, ...fit } = import_fit(text, character).fit;
  return fit;
}

export function saveText(fit: Fit, format: TextFormat): string {
  return format === "esf" ? save_esf(fit) : save_eft(fit);
}
