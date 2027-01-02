import init, {
  beacon,
  calculate,
  import_fit,
  load_dna,
  load_esi_fitting,
  load_esi_killmail,
  load_link,
  load_sde,
  post_load,
  save_eft,
  save_esf,
  save_esf_link,
  save_esi_fitting,
  type InitInput,
} from "@eveshipfit/dogma-engine";
import type { Sde } from "@eveshipfit/sde-loader";

import type { DogmaBackend } from "./backend.js";
import { Engine, type EngineOptions } from "./engine.js";

export interface WasmBackendOptions {
  /** Where to load the WASM from; by default, next to the engine's JavaScript. */
  // oxlint-disable-next-line typescript/no-redundant-type-constituents -- wasm-bindgen's InitInput references DOM types absent from es2024.
  wasm?: InitInput | Promise<InitInput>;
}

export interface WasmEngineOptions extends WasmBackendOptions, EngineOptions {}

const wasmBackend: DogmaBackend = {
  calculate,
  beacon,
  importFit: import_fit,
  saveEft: save_eft,
  saveEsf: save_esf,
  loadDna: load_dna,
  loadEsiFitting: load_esi_fitting,
  saveEsiFitting: save_esi_fitting,
  loadEsiKillmail: load_esi_killmail,
  loadLink: load_link,
  saveEsfLink: save_esf_link,
  postLoad: post_load,
};

// The WASM module holds the SDE for the rest of the page's life; `load_sde` refuses a second one.
let loaded: { sde: Sde; ready: Promise<void> } | undefined;

/** Initialises the WASM Dogma engine with `sde` and returns a synchronous `DogmaBackend`. */
export async function createWasmBackend(sde: Sde, options: WasmBackendOptions = {}): Promise<DogmaBackend> {
  if (loaded === undefined) {
    loaded = { sde, ready: init({ module_or_path: options.wasm }).then(() => void load_sde(sde.bytes)) };
  } else if (loaded.sde !== sde) {
    throw new Error("The engine already holds another SDE; there can only be one per page");
  }

  const { ready } = loaded;
  try {
    await ready;
  } catch (error) {
    // Nothing is held after a failure, so a later call may try again.
    if (loaded?.ready === ready) loaded = undefined;
    throw error;
  }
  return wasmBackend;
}

/** Initialises the WASM Dogma engine with `sde` and returns an `Engine` backed by it. */
export async function createEngine(sde: Sde, options: WasmEngineOptions = {}): Promise<Engine> {
  const backend = await createWasmBackend(sde, options);
  return new Engine(sde, backend, { esi: options.esi });
}
