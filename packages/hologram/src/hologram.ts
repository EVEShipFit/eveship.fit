import { Camera } from "./camera.ts";
import { addControls } from "./controls.ts";
import { unpackHull } from "./hull.ts";
import { createRenderer } from "./renderer.ts";

/**
 * Shows the hull of a ship in `parent` until `signal` aborts, from the files that `pipeline/build.ts` wrote to
 * `baseUrl`. The pointer rotates and zooms it in the part of `surface` that is over it. `onLost` is called when the
 * browser drops it, for example because the GPU was reset.
 */
export async function showHologram(
  parent: HTMLElement,
  surface: HTMLElement,
  typeId: number,
  baseUrl: string,
  onLost: () => void,
  signal: AbortSignal,
): Promise<void> {
  const get = async (name: string) => {
    const response = await fetch(baseUrl + name, { signal });
    if (!response.ok) throw new Error(`${response.url}: ${response.status}`);
    return response;
  };
  const getImage = async (name: string) => createImageBitmap(await (await get(name)).blob());
  const getNebula = async () => {
    const sides = await getImage("nebula.webp");
    const size = sides.width;
    return Promise.all(Array.from({ length: 6 }, (_, i) => createImageBitmap(sides, 0, i * size, size, size)));
  };
  const getHull = async () => {
    const hulls = (await (await get("types.json")).json()) as Record<string, string>;
    if (hulls[typeId] === undefined) throw new Error(`No hull for type ${typeId}`);
    const { body } = await get(`${hulls[typeId]}.bin`);
    return unpackHull(await new Response(body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  };

  const [hull, nebula, grid] = await Promise.all([getHull(), getNebula(), getImage("grid.webp")]);
  const names = new Set(hull.parts.flatMap(({ normalMap }) => normalMap ?? []));
  const normalMaps = new Map(await Promise.all([...names].map(async (name) => [name, await getImage(name)] as const)));
  signal.throwIfAborted();

  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display: block; height: 100%; width: 100%";
  const renderer = createRenderer(canvas, { nebula, grid }, hull, normalMaps);
  const camera = new Camera(hull.reach);
  canvas.addEventListener("webglcontextlost", onLost, { signal });
  parent.append(canvas);

  let frame = 0;
  let last: number | undefined;
  const draw = (now: number) => {
    const moving = camera.move(last === undefined ? 0 : (now - last) / 1000);
    renderer.draw(camera.view);
    last = moving ? now : undefined;
    frame = moving ? requestAnimationFrame(draw) : 0;
  };
  const redraw = () => {
    if (frame === 0) frame = requestAnimationFrame(draw);
  };
  // Also draws it for the first time.
  const resizes = new ResizeObserver(redraw);
  resizes.observe(canvas);
  addControls(surface, canvas, camera, redraw, signal);

  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    resizes.disconnect();
    renderer.destroy();
    canvas.remove();
  });
}
