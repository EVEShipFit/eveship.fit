import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { download } from "./resources.ts";

const SDE = "https://developers.eveonline.com/static-data/eve-online-static-data-latest-jsonl.zip";
const SHIPS = 6;

/** The hull of every published ship, by type ID. */
export async function readShipHulls(): Promise<Record<string, string>> {
  const folder = await mkdtemp(join(tmpdir(), "sde-"));
  try {
    const zip = join(folder, "sde.zip");
    await writeFile(zip, await download(SDE));

    const read = async <Row>(name: string) => {
      const { stdout } = await promisify(execFile)("unzip", ["-p", zip, name], { maxBuffer: 2 ** 30 });
      const rows = stdout
        .trimEnd()
        .split("\n")
        .map((line) => JSON.parse(line) as Row & Record<"_key", number>);
      return new Map(rows.map((row) => [row["_key"], row]));
    };
    const types = await read<{ groupID: number; graphicID?: number; published: boolean }>("types.jsonl");
    const groups = await read<{ categoryID: number }>("groups.jsonl");
    const graphics = await read<{ sofHullName?: string }>("graphics.jsonl");

    return Object.fromEntries(
      [...types].flatMap(([id, { groupID, graphicID, published }]) => {
        const hull = graphics.get(graphicID ?? 0)?.sofHullName;
        return published && groups.get(groupID)?.categoryID === SHIPS && hull !== undefined ? [[id, hull]] : [];
      }),
    );
  } finally {
    await rm(folder, { recursive: true });
  }
}
