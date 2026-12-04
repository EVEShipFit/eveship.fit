import sharp from "sharp";

import { decodeBlock } from "./bc6h.ts";

const SIDE = 1024;
const HEADER = 148;

/** Converts the cube of the nebula to its six sides below each other. */
export function convertNebula(dds: Buffer): Promise<Buffer> {
  const pixels = Buffer.alloc(SIDE * SIDE * 6 * 3);
  for (let block = 0; block < pixels.length / 48; block++) {
    const x = (block * 4) % SIDE;
    const y = Math.floor((block * 4) / SIDE) * 4;
    decodeBlock(dds.subarray(HEADER + block * 16, HEADER + block * 16 + 16)).forEach((color, i) => {
      pixels.set(color.map(toSrgb), ((y + (i >> 2)) * SIDE + x + (i % 4)) * 3);
    });
  }
  return sharp(pixels, { raw: { width: SIDE, height: SIDE * 6, channels: 3 } })
    .resize(SIDE / 2)
    .webp({ quality: 85, effort: 6 })
    .toBuffer();
}

function toSrgb(linear: number) {
  return Math.min(255, 255 * (linear < 0.0031308 ? Math.max(0, linear) * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055));
}

/** Converts the half size version of the grid, which is what EVE draws at a medium texture quality. */
export function convertGrid(dds: Buffer): Promise<Buffer> {
  // Each pixel is a brightness and an alpha, after a header and the full size version.
  const first = 128 + 64 * 64 * 2;
  const pixels = Buffer.from(Array.from({ length: 32 * 32 }, (_, i) => dds[first + i * 2]!));
  return sharp(pixels, { raw: { width: 32, height: 32, channels: 1 } })
    .webp({ lossless: true })
    .toBuffer();
}
