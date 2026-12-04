import { gzipSync } from "node:zlib";

import { NORMAL_STEPS, POSITION_STEPS, UV_STEPS, VERTEX_COLUMNS, type HullHeader } from "../src/hull.ts";
import type { HullData } from "./black.ts";
import type { Mesh } from "./mesh.ts";

/** A few hulls have some far beyond this, on parts too small to see. */
const MAX_UV = 15;

/** Packs a hull so that it compresses well; `src/hull.ts` unpacks it. The normal maps are by their path. */
export function packHull(
  { vertices, parts }: Mesh,
  { boundingSphere, locatorSets }: Pick<HullData, "boundingSphere" | "locatorSets">,
  normalMaps: Map<string, string | undefined>,
): Buffer {
  const axes = [0, 1, 2].map((axis) => vertices.map(({ position }) => position[axis]!));
  const origin = axes.map((values) => values.reduce((a, b) => Math.min(a, b)));
  const end = axes.map((values) => values.reduce((a, b) => Math.max(a, b)));
  const step = Math.max(...end.map((value, i) => value - origin[i]!)) / POSITION_STEPS;

  const rounded = vertices.map(({ position, normal, uv }) => ({
    position: position.map((value, i) => Math.round((value - origin[i]!) / step)),
    rest: [...fold(normal), ...uv.map((value) => Math.round(Math.max(-MAX_UV, Math.min(MAX_UV, value)) * UV_STEPS))],
  }));
  const positionKeys = rounded.map(({ position }) => position.join());
  const vertexKeys = rounded.map(({ rest }, i) => `${positionKeys[i]} ${rest.join()}`);

  const corners: number[] = [];
  const packedParts: HullHeader["parts"] = [];
  for (const [normalMap, all] of parts) {
    const triangles = all.filter((corner) => new Set(corner.map((i) => positionKeys[i])).size === 3);
    if (triangles.length === 0) continue;
    corners.push(...alongSurface(triangles, vertexKeys).flat());
    packedParts.push({ triangles: triangles.length, normalMap: normalMap && normalMaps.get(normalMap) });
  }

  const vertex = number(corners.map((i) => vertexKeys[i]!));
  const newVertices = vertex.first.map((i) => corners[i]!);
  const position = number(newVertices.map((i) => positionKeys[i]!));
  const newPositions = position.first.map((i) => newVertices[i]!);

  const [x, y, z, radius] = boundingSphere;
  const lookAt = locatorSets?.find(({ name }) => name === "camera_look_at")?.locators?.[0];
  const header: HullHeader = {
    radius,
    reach: radius + Math.hypot(x, y, z),
    centre: lookAt ? (lookAt.position ?? [0, 0, 0]) : origin.map((value, i) => (value + end[i]!) / 2),
    origin,
    step,
    positions: newPositions.length,
    vertices: newVertices.length,
    parts: packedParts,
  };
  const values = [
    ...vertex.back,
    ...position.back,
    ...origin.flatMap((_, axis) => differences(newPositions.map((i) => rounded[i]!.position[axis]!))),
    ...Array.from({ length: VERTEX_COLUMNS }, (_, column) =>
      differences(newVertices.map((i) => rounded[i]!.rest[column]!)),
    ).flat(),
  ];
  if (values.some((value) => value > 0xffff)) throw new Error("A value needs more than two bytes");

  const json = Buffer.from(JSON.stringify(header));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const low = Buffer.from(values.map((value) => value & 255));
  const high = Buffer.from(values.map((value) => value >> 8));
  return gzipSync(Buffer.concat([length, json, low, high]), { level: 9 });
}

/** Orders triangles so that most share an edge with the one before. */
function alongSurface(triangles: number[][], keys: string[]): number[][] {
  const edges = (triangle: number[]) =>
    [0, 1, 2].map((i) => [keys[triangle[i]!]!, keys[triangle[(i + 1) % 3]!]!].toSorted().join(";"));
  const byEdge = Map.groupBy(
    triangles.flatMap((triangle) => edges(triangle).map((edge) => ({ edge, triangle }))),
    ({ edge }) => edge,
  );

  const ordered = new Set<number[]>();
  for (const start of triangles) {
    const stack = [start];
    while (stack.length > 0) {
      const triangle = stack.pop()!;
      if (ordered.has(triangle)) continue;
      ordered.add(triangle);
      for (const edge of edges(triangle)) stack.push(...byEdge.get(edge)!.map((other) => other.triangle));
    }
  }
  return [...ordered];
}

/** Numbers the keys as they appear: how many numbers back each is, or 0 when it is new, and where the new ones are. */
function number(keys: string[]): { back: number[]; first: number[] } {
  const numbers = new Map<string, number>();
  const first: number[] = [];
  const back = keys.map((key, i) => {
    const known = numbers.get(key);
    if (known !== undefined) return numbers.size - known;
    numbers.set(key, numbers.size);
    first.push(i);
    return 0;
  });
  return { back, first };
}

/** The difference of each value with the one before, with its sign in the lowest bit. */
function differences(values: number[]): number[] {
  return values.map((value, i) => {
    const difference = value - (values[i - 1] ?? 0);
    return difference < 0 ? -2 * difference - 1 : 2 * difference;
  });
}

/** Where a direction is on an unfolded octahedron. */
function fold(normal: number[]): number[] {
  const length = normal.reduce((sum, value) => sum + Math.abs(value), 0) || 1;
  const [x, y, z] = normal.map((value) => value / length) as [number, number, number];
  const [column, row] = z >= 0 ? [x, y] : [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  return [column, row].map((value) => Math.round(((value + 1) / 2) * NORMAL_STEPS));
}
