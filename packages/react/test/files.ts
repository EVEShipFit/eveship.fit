import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import type { Engine } from "@eveshipfit/fitting";
import { createEngine } from "@eveshipfit/fitting/wasm";
import { loadSde, loadTexts, type Texts } from "@eveshipfit/sde-loader";

const require = createRequire(import.meta.url);

function readDependencyFile(path: string): Uint8Array {
  return readFileSync(require.resolve(path));
}

let loading: Promise<Engine> | undefined;

/** The real SDE and engine, loaded once per test file. */
export function testEngine(): Promise<Engine> {
  loading ??= loadSde({ bytes: readDependencyFile("@eveshipfit/sde/dist/sde.dat") }).then((sde) =>
    createEngine(sde, { wasm: readDependencyFile("@eveshipfit/dogma-engine/esf_dogma_engine_bg.wasm") }),
  );
  return loading;
}

export function testTexts(): Promise<Texts> {
  return loadTexts({ bytes: readDependencyFile("@eveshipfit/sde/dist/texts.dat") });
}
