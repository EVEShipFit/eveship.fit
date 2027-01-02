import type {
  CalculateOptions,
  Calculation,
  Character,
  EsiFitting,
  EsiKillmail,
  Fit,
  ImportedFit,
  Projection,
} from "./types.js";

/**
 * Synchronous Dogma engine backend supplying fit calculation and format codecs.
 *
 * Implemented by `@eveshipfit/fitting/wasm` on web and Node, or by native bindings
 * (such as a Rust TurboModule on React Native) where WebAssembly is unavailable.
 */
export interface DogmaBackend {
  calculate(fit: Fit, options?: CalculateOptions): Calculation;
  beacon(typeId: number): Projection;
  importFit(text: string, character?: Character): ImportedFit;
  saveEft(fit: Fit): string;
  saveEsf(fit: Fit): string;
  loadDna(dna: string): Fit;
  loadEsiFitting(fitting: EsiFitting): Fit;
  saveEsiFitting(fit: Fit): EsiFitting;
  loadEsiKillmail(killmail: EsiKillmail): Fit;
  loadLink(version: string, payload: string): Fit;
  saveEsfLink(fit: Fit): string;
  postLoad(fit: Fit): Fit;
}
