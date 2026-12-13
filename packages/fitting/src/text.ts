import { import_fit, save_eft, save_esf, type DogmaError } from "@eveshipfit/dogma-engine";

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

/** Whether `error` is the engine refusing its input, rather than being called the wrong way. */
export function isDogmaError(error: unknown): error is DogmaError {
  return error instanceof Error && error.name === "DogmaError";
}

/** The line of `text`, from 1, that made loading it fail, when the failure tells. */
export function failedLine(text: string, error: unknown): number | undefined {
  if (!isDogmaError(error)) return undefined;
  const lines = text.split("\n");
  if (error.code === "MALFORMED_FIT" && error.line !== undefined) {
    // The engine counts from the first line that is not blank.
    const blank = lines.findIndex((line) => line.trim() !== "");
    return error.line + Math.max(blank, 0);
  }
  if (error.code === "UNKNOWN_TYPE" && error.type_name !== undefined) {
    const { type_name } = error;
    const index = lines.findIndex((line) => typesOn(line).includes(type_name));
    return index === -1 ? undefined : index + 1;
  }
  return undefined;
}

/** The type names an EFT line holds: the ship of a `[Ship, Name]` header, or a module and its charge. */
function typesOn(line: string): string[] {
  const trimmed = line.trim();
  if (trimmed.startsWith("[")) return [trimmed.slice(1).split(",")[0]!.trim()];
  return trimmed
    .replace(/ \/\w+$/, "")
    .split(",")
    .map((part) => part.trim().replace(/ x\d+$/, ""));
}
