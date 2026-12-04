import type { HullData } from "./black.ts";
import type { Struct } from "./gr2.ts";

export interface Vertex {
  position: number[];
  normal: number[];
  uv: number[];
}

export interface Mesh {
  vertices: Vertex[];
  /** The triangles, as the indices of their vertices, by their normal map; those without one do not glow. */
  parts: Map<string | undefined, number[][]>;
}

const MAX_TRIANGLES = 40_000;

/** The hull's mesh; a large one as the game draws it from further away. */
export function readMesh(gr2: Struct, hull: HullData): Mesh {
  const meshes = gr2.get("Meshes") as Struct[];
  const name = meshes[0]!.get("Name") as string;
  const lods = meshes.filter((lod, i) => i === 0 || (lod.get("Name") as string).startsWith(`${name} LOD `));
  const mesh = lods.find((lod) => indexStructs(lod).length <= MAX_TRIANGLES * 3) ?? lods.at(-1)!;

  const indices = indexStructs(mesh).map((index) => {
    const value = (index.get(index.names[0]!) as [number])[0];
    return value < 0 ? value + 0x10000 : value; // 16 bit indices are stored as signed.
  });
  const parts: Mesh["parts"] = new Map();
  const groups = (mesh.get("PrimaryTopology") as Struct).get("Groups") as Struct[];
  groups.forEach((group, i) => {
    const [first] = group.get("TriFirst") as [number];
    const [count] = group.get("TriCount") as [number];
    const normalMap = normalMapOf(hull, i);
    const triangles = parts.get(normalMap) ?? [];
    parts.set(normalMap, triangles);
    for (let t = first; t < first + count; t++) triangles.push(indices.slice(t * 3, t * 3 + 3));
  });

  const vertices = (mesh.get("PrimaryVertexData") as Struct).get("Vertices") as Struct[];
  return {
    vertices: vertices.map((vertex) => ({
      position: vertex.get("Position") as number[],
      normal: normalOf(vertex),
      uv: vertex.get("TextureCoordinates0") as number[],
    })),
    parts,
  };
}

function indexStructs(mesh: Struct): Struct[] {
  const topology = mesh.get("PrimaryTopology") as Struct;
  const small = topology.get("Indices16") as Struct[] | undefined;
  return small?.length ? small : (topology.get("Indices") as Struct[]);
}

function normalMapOf(hull: HullData, group: number): string | undefined {
  const areas = [...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? [])];
  const area = areas.find(({ index = 0, count = 1 }) => group >= index && group < index + count);
  return area?.textures?.find(({ name }) => name === "NormalMap" || name === "NoMap")?.resFilePath.toLowerCase();
}

function normalOf(vertex: Struct): number[] {
  const normal = vertex.get("Normal") as number[] | undefined;
  if (normal !== undefined) return normal.slice(0, 3);

  // Packed as the angles of the tangent and the binormal.
  const [a, b, c, d] = (vertex.get("Tangent") as number[]).map((angle) => (angle * 2 - 1) * Math.PI) as [
    number,
    number,
    number,
    number,
  ];
  const [tx, ty, tz] = direction(a, b);
  const [bx, by, bz] = direction(c, d);
  const sign = b > 0 && d > 0 ? 1 : -1;
  return [sign * (ty * bz - tz * by), sign * (tz * bx - tx * bz), sign * (tx * by - ty * bx)];
}

function direction(around: number, down: number) {
  const flat = Math.abs(Math.sin(down));
  return [flat * Math.cos(around), flat * Math.sin(around), Math.cos(down)] as const;
}
