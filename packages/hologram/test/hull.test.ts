import { gunzipSync } from "node:zlib";
import { expect, test } from "vitest";

import { packHull } from "../pipeline/pack.ts";
import { unpackHull } from "../src/hull.ts";

test("a hull unpacks to what was packed", () => {
  const vertices = [
    { position: [0, 0, 0], normal: [0, 1, 0], uv: [0, 0] },
    { position: [100, 0, 0], normal: [0, 1, 0], uv: [1, 0] },
    { position: [0, 50, 0], normal: [0, 0, -1], uv: [-2, 0.5] },
    { position: [100, 50, 20], normal: [1, 0, 0], uv: [1, 1] },
  ];
  const parts = new Map([
    ["res:/a_n.dds", [[0, 1, 2]]],
    [undefined, [[2, 1, 3]]],
  ]);
  const packed = gunzipSync(
    packHull({ vertices, parts }, { boundingSphere: [0, 3, 4, 60] }, new Map([["res:/a_n.dds", "a_n.webp"]])),
  );
  const hull = unpackHull(new Uint8Array(packed).buffer);

  expect(hull.radius).toBe(60);
  expect(hull.reach).toBe(65);
  expect(hull.centre).toEqual([50, 25, 10]);
  expect(hull.parts).toEqual([{ triangles: 1, normalMap: "a_n.webp" }, { triangles: 1 }]);

  const unpacked = Array.from(hull.indices, (index) => Array.from(hull.vertexData.subarray(index * 8, index * 8 + 8)));
  const expected = [0, 1, 2, 2, 1, 3].map((i) => {
    const { position, normal, uv } = vertices[i]!;
    return [...position, ...normal, ...uv];
  });
  unpacked.forEach((corner, i) => {
    corner.forEach((value, j) => expect(Math.abs(value - expected[i]![j]!)).toBeLessThan(0.05));
  });
});
