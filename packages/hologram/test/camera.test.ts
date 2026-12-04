import { expect, test } from "vitest";

import { Camera } from "../src/camera.ts";

function settle(camera: Camera) {
  for (let i = 0; i < 1000 && camera.move(1 / 60); i++);
  return camera.view;
}

test("it starts at twice the distance it can get to", () => {
  expect(settle(new Camera(99)).distance).toBeCloseTo(200, 0);
});

test("it stays outside the hull, and does not go over the top", () => {
  const camera = new Camera(99);
  camera.zoom(-1e6);
  camera.rotate(0, 1e6);
  const { distance, pitch } = settle(camera);
  expect(distance).toBeGreaterThan(99);
  expect(distance).toBeLessThan(102);
  expect(pitch).toBeCloseTo(0.05);
});
