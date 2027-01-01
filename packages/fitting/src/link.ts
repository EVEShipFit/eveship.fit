import type { Esi, Killmail } from "@eveshipfit/esi";

import type { DogmaBackend } from "./backend.js";
import { postLoad } from "./post-load.js";
import { loadText } from "./text.js";
import type { Character, Fit } from "./types.js";

export async function loadLink(
  backend: DogmaBackend,
  link: string,
  esi: Esi | undefined,
  character: Character,
): Promise<Fit> {
  const separator = link.indexOf(":");
  if (separator === -1) throw new Error("A fit link is <version>:<payload>");
  const version = link.slice(0, separator);
  const payload = link.slice(separator + 1);

  if (version === "esf1") return loadText(backend, link, character);
  if (version === "dna") return postLoad(backend, backend.loadDna(payload), character);
  if (version === "killmail") {
    return postLoad(backend, backend.loadEsiKillmail(await fetchKillmail(payload, esi)), character);
  }
  const fit = backend.loadLink(version, await gunzip(payload));
  return version === "eft" ? postLoad(backend, fit, character) : fit;
}

export function saveLink(backend: DogmaBackend, fit: Fit): string {
  return `esf1:${backend.saveEsfLink(fit)}`;
}

async function fetchKillmail(idAndHash: string, esi: Esi | undefined): Promise<Killmail> {
  const match = /^(\d+)\/([0-9a-f]+)$/.exec(idAndHash);
  if (match === null) throw new Error("A killmail link is killmail:<id>/<hash>");
  if (esi === undefined) throw new Error("A killmail link needs the engine to have `esi`");
  return esi.killmail(Number(match[1]), match[2]!);
}

async function gunzip(base64: string): Promise<string> {
  // A `+` in a query string reads back as a space.
  const bytes = Uint8Array.from(atob(base64.replaceAll(" ", "+")), (char) => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}
