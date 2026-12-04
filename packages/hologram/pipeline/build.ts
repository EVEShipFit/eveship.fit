/** Converts the hull of every ship to `dist/`, from the game files of the live EVE client. */

import { mkdir, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

import { convertGrid, convertNebula } from "./backdrop.ts";
import { readHull } from "./black.ts";
import { readGr2 } from "./gr2.ts";
import { readMesh } from "./mesh.ts";
import { convertNormalMap } from "./normalMap.ts";
import { packHull } from "./pack.ts";
import { openResources } from "./resources.ts";
import { readShipHulls } from "./sde.ts";

const dist = join(import.meta.dirname, "../dist");
await rm(dist, { recursive: true, force: true });
await mkdir(dist);
let total = 0;
async function save(name: string, data: Buffer | string) {
  total += data.length;
  await writeFile(join(dist, name), data);
}

const resource = await openResources();
const hulls = await readShipHulls();
await save("types.json", JSON.stringify(hulls));
await save("nebula.webp", await convertNebula(await resource("res:/dx9/scene/fitting/fitting_cube.dds")));
await save("grid.webp", await convertGrid(await resource("res:/texture/sprite/grid.dds")));

/** The name of each converted normal map, by its path; hulls share some. */
const normalMaps = new Map<string, string>();
async function normalMap(path: string) {
  const name = `${basename(path, ".dds")}.webp`;
  await save(name, await convertNormalMap(await resource(path)));
  return name;
}

const names = new Set(Object.values(hulls));
for (const name of names) {
  try {
    const hull = readHull(await resource(`res:/dx9/model/spaceobjectfactory/hulls/${name}.black`));
    const mesh = readMesh(readGr2(await resource(hull.geometryResFilePath)), hull);
    for (const path of mesh.parts.keys()) {
      if (path !== undefined && !normalMaps.has(path)) normalMaps.set(path, await normalMap(path));
    }
    await save(`${name}.bin`, packHull(mesh, hull, normalMaps));
  } catch (error) {
    console.error(name, error);
    process.exitCode = 1;
  }
}
console.log(`${names.size} hulls, ${(total / 1e6).toFixed(1)} MB`);
