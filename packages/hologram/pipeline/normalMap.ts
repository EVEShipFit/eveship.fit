import sharp from "sharp";

const MAX_SIZE = 512;
const DX10_BC5 = 83;

/** Converts a normal map to WebP, with x in red and y in green. */
export async function convertNormalMap(dds: Buffer): Promise<Buffer> {
  let height = dds.readUInt32LE(12);
  let width = dds.readUInt32LE(16);
  let smaller = dds.readUInt32LE(28) - 1;
  const format = dds.toString("latin1", 84, 88);
  const dx10 = format === "DX10";
  if (format !== "ATI2" && !(dx10 && dds.readUInt32LE(128) === DX10_BC5)) {
    // Only the one for flat surfaces has another format.
    return sharp({ create: { width: 1, height: 1, channels: 3, background: "#7f7fff" } })
      .webp()
      .toBuffer();
  }

  // The file also has the map at half the size, at a quarter, and so on.
  let offset = dx10 ? 148 : 128;
  for (; Math.max(width, height) > MAX_SIZE && smaller > 0; smaller--) {
    offset += width * height;
    width /= 2;
    height /= 2;
  }

  const pixels = Buffer.alloc(width * height * 3, 255);
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      for (let channel = 0; channel < 2; channel++, offset += 8) {
        const values = blockValues(dds.subarray(offset, offset + 8));
        values.forEach((value, i) => {
          pixels[((y + (i >> 2)) * width + x + (i % 4)) * 3 + channel] = value;
        });
      }
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .webp({ quality: 75, effort: 6 })
    .toBuffer();
}

/** The 4 by 4 pixels of a channel: two values, and for each pixel 3 bits of which mix of them it is. */
function blockValues(block: Buffer): number[] {
  const [a, b] = block as unknown as [number, number];
  const mix = (steps: number) =>
    Array.from({ length: steps - 1 }, (_, i) => ((steps - 1 - i) * a + (i + 1) * b) / steps);
  const palette = a > b ? [a, b, ...mix(7)] : [a, b, ...mix(5), 0, 255];
  const bits = block.readUIntLE(2, 6);
  return Array.from({ length: 16 }, (_, i) => palette[Math.floor(bits / 8 ** i) % 8]!);
}
