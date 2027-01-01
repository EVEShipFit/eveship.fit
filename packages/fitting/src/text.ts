import type { DogmaBackend } from "./backend.js";
import type { Character, DogmaError, Fit } from "./types.js";

export type TextFormat = "eft" | "esf";

/** The fit in any format a user pastes; each but esf/1 gets the states EVE gives an imported fit. */
export function loadText(backend: DogmaBackend, text: string, character: Character): Fit {
  const { character: _, ...fit } = backend.importFit(text, character).fit;
  return fit;
}

export function saveText(backend: DogmaBackend, fit: Fit, format: TextFormat): string {
  return format === "esf" ? backend.saveEsf(fit) : backend.saveEft(fit);
}

/** Whether `error` is the engine refusing its input, rather than being called the wrong way. */
export function isDogmaError(error: unknown): error is DogmaError {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { name?: unknown; message?: unknown; code?: unknown };
  return candidate.name === "DogmaError" && typeof candidate.message === "string" && typeof candidate.code === "string";
}

/** The line of `text`, from 1, that made loading it fail, when the failure tells. */
export function failedLine(text: string, error: unknown): number | undefined {
  if (!isDogmaError(error)) return undefined;
  const lines = text.split("\n");
  if (error.code === "MALFORMED_FIT" && typeof error.line === "number") {
    // The engine counts from the first line that is not blank.
    const blank = lines.findIndex((line) => line.trim() !== "");
    return error.line + Math.max(blank, 0);
  }
  if (error.code === "UNKNOWN_TYPE" && typeof error.type_name === "string") {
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
