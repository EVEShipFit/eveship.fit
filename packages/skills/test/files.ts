import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { loadSde, type Sde } from "@eveshipfit/sde-loader";

const require = createRequire(import.meta.url);

let loading: Promise<Sde> | undefined;

/** The real SDE, loaded once per test file. */
export function testSde(): Promise<Sde> {
  loading ??= loadSde({ bytes: readFileSync(require.resolve("@eveshipfit/sde/dist/sde.dat")) });
  return loading;
}

/** Type ID by exact English name. */
export function typeIdOf(sde: Sde, name: string): number {
  const type = sde.typeByName(name);
  if (type === undefined) throw new Error(`No type named ${name}`);
  return type.id;
}
