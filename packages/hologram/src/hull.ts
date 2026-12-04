/** Positions are stored in this many steps along the hull's longest side, and normals and uvs in as many per unit. */
export const POSITION_STEPS = 4095;
export const NORMAL_STEPS = 63;
export const UV_STEPS = 1024;

/** The columns of a vertex: the two of its normal on an octahedron, and its uv. */
export const VERTEX_COLUMNS = 4;

export interface HullHeader {
  /** Of the sphere around the hull, in metres. */
  radius: number;
  /** From the origin to the far side of that sphere. */
  reach: number;
  /** What the camera looks at. */
  centre: number[];
  origin: number[];
  /** In metres, of a step of a position. */
  step: number;
  positions: number;
  vertices: number;
  /** Runs of triangles with the same normal map. Those without one do not glow. */
  parts: { triangles: number; normalMap?: string }[];
}

export interface Hull extends HullHeader {
  /** The position, normal and uv of each vertex. */
  vertexData: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
}

/** Unpacks a hull that `pipeline/pack.ts` packed. */
export function unpackHull(data: ArrayBuffer): Hull {
  const bytes = new Uint8Array(data);
  const headerEnd = 4 + new DataView(data).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, headerEnd))) as HullHeader;

  // The low bytes of all values come first, and then the high ones.
  const high = (bytes.length - headerEnd) / 2;
  let read = headerEnd;
  const next = () => bytes[read]! | (bytes[read++ + high]! << 8);

  // How far back an earlier value is, or 0 for the next new one.
  const references = (length: number) => {
    let seen = 0;
    return Uint32Array.from({ length }, () => {
      const back = next();
      return back === 0 ? seen++ : seen - back;
    });
  };
  // The difference with the value before, with its sign in the lowest bit.
  const column = (length: number) => {
    let value = 0;
    return Int32Array.from({ length }, () => {
      const difference = next();
      value += difference & 1 ? -(difference + 1) / 2 : difference / 2;
      return value;
    });
  };

  const indices = references(header.parts.reduce((sum, { triangles }) => sum + triangles * 3, 0));
  const positionOf = references(header.vertices);
  const positions = header.origin.map(() => column(header.positions));
  const [normalX, normalY, u, v] = Array.from({ length: VERTEX_COLUMNS }, () => column(header.vertices)) as [
    Int32Array,
    Int32Array,
    Int32Array,
    Int32Array,
  ];

  const vertexData = new Float32Array(header.vertices * 8);
  positionOf.forEach((position, i) => {
    vertexData.set(
      [
        ...positions.map((axis, j) => header.origin[j]! + axis[position]! * header.step),
        ...unfold(normalX[i]!, normalY[i]!),
        u[i]! / UV_STEPS,
        v[i]! / UV_STEPS,
      ],
      i * 8,
    );
  });
  return { ...header, vertexData, indices };
}

/** A direction from where it is on an unfolded octahedron. */
function unfold(column: number, row: number): number[] {
  const x = (column / NORMAL_STEPS) * 2 - 1;
  const y = (row / NORMAL_STEPS) * 2 - 1;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z >= 0) return [x, y, z];
  return [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1), z];
}
