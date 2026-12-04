import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const cache = join(import.meta.dirname, "../.cache");

export async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
}

/** Opens the game files of the live EVE client. */
export async function openResources() {
  const binaries = "https://binaries.eveonline.com";
  const { build } = JSON.parse((await download(`${binaries}/eveclient_TQ.json`)).toString()) as { build: string };
  const files = (await download(`${binaries}/eveonline_${build}.txt`)).toString();
  const indexFile = /^app:\/resfileindex\.txt,([^,]+)/m.exec(files)![1]!;
  const index = (await download(`${binaries}/${indexFile}`)).toString();
  const paths = new Map(index.split("\n").map((line) => line.split(",", 2) as [string, string]));

  /** The file at a `res:/` path; it is kept in the cache, under a name that changes with its content. */
  return async (path: string): Promise<Buffer> => {
    const name = paths.get(path.toLowerCase());
    if (name === undefined) throw new Error(`The client has no ${path}`);
    const file = join(cache, name);
    try {
      return await readFile(file);
    } catch {
      const bytes = await download(`https://resources.eveonline.com/${name}`);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(`${file}.part`, bytes);
      await rename(`${file}.part`, file);
      return bytes;
    }
  };
}
