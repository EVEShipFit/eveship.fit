/** Reads BC6H, the HDR texture format of DirectX: learn.microsoft.com/windows/win32/direct3d11/bc6h-format. */

/** Per mode, where its bits go: the channel and number of an endpoint, and which of its bits. */
const modes: Record<number, string> = {
  0: "g2.4 b2.4 b3.4 r0.0-9 g0.0-9 b0.0-9 r1.0-4 g3.4 g2.0-3 g1.0-4 b3.0 g3.0-3 b1.0-4 b3.1 b2.0-3 r2.0-4 b3.2 r3.0-4 b3.3",
  1: "g2.5 g3.4 g3.5 r0.0-6 b3.0 b3.1 b2.4 g0.0-6 b2.5 b3.2 g2.4 b0.0-6 b3.3 b3.5 b3.4 r1.0-5 g2.0-3 g1.0-5 g3.0-3 b1.0-5 b2.0-3 r2.0-5 r3.0-5",
  2: "r0.0-9 g0.0-9 b0.0-9 r1.0-4 r0.10 g2.0-3 g1.0-3 g0.10 b3.0 g3.0-3 b1.0-3 b0.10 b3.1 b2.0-3 r2.0-4 b3.2 r3.0-4 b3.3",
  6: "r0.0-9 g0.0-9 b0.0-9 r1.0-3 r0.10 g3.4 g2.0-3 g1.0-4 g0.10 g3.0-3 b1.0-3 b0.10 b3.1 b2.0-3 r2.0-3 b3.0 b3.2 r3.0-3 g2.4 b3.3",
  10: "r0.0-9 g0.0-9 b0.0-9 r1.0-3 r0.10 b2.4 g2.0-3 g1.0-3 g0.10 b3.0 g3.0-3 b1.0-4 b0.10 b2.0-3 r2.0-3 b3.1 b3.2 r3.0-3 b3.4 b3.3",
  14: "r0.0-8 b2.4 g0.0-8 g2.4 b0.0-8 b3.4 r1.0-4 g3.4 g2.0-3 g1.0-4 b3.0 g3.0-3 b1.0-4 b3.1 b2.0-3 r2.0-4 b3.2 r3.0-4 b3.3",
  18: "r0.0-7 g3.4 b2.4 g0.0-7 b3.2 g2.4 b0.0-7 b3.3 b3.4 r1.0-5 g2.0-3 g1.0-4 b3.0 g3.0-3 b1.0-4 b3.1 b2.0-3 r2.0-5 r3.0-5",
  22: "r0.0-7 b3.0 b2.4 g0.0-7 g2.5 g2.4 b0.0-7 g3.5 b3.4 r1.0-4 g3.4 g2.0-3 g1.0-5 g3.0-3 b1.0-4 b3.1 b2.0-3 r2.0-4 b3.2 r3.0-4 b3.3",
  26: "r0.0-7 b3.1 b2.4 g0.0-7 b2.5 g2.4 b0.0-7 b3.5 b3.4 r1.0-4 g3.4 g2.0-3 g1.0-4 b3.0 g3.0-3 b1.0-5 b2.0-3 r2.0-4 b3.2 r3.0-4 b3.3",
  30: "r0.0-5 g3.4 b3.0 b3.1 b2.4 g0.0-5 g2.5 b2.5 b3.2 g2.4 b0.0-5 g3.5 b3.3 b3.5 b3.4 r1.0-5 g2.0-3 g1.0-5 g3.0-3 b1.0-5 b2.0-3 r2.0-5 r3.0-5",
  3: "r0.0-9 g0.0-9 b0.0-9 r1.0-9 g1.0-9 b1.0-9",
  7: "r0.0-9 g0.0-9 b0.0-9 r1.0-8 r0.10 g1.0-8 g0.10 b1.0-8 b0.10",
  11: "r0.0-9 g0.0-9 b0.0-9 r1.0-7 r0.11 r0.10 g1.0-7 g0.11 g0.10 b1.0-7 b0.11 b0.10",
  15: "r0.0-9 g0.0-9 b0.0-9 r1.0-3 r0.15 r0.14 r0.13 r0.12 r0.11 r0.10 g1.0-3 g0.15 g0.14 g0.13 g0.12 g0.11 g0.10 b1.0-3 b0.15 b0.14 b0.13 b0.12 b0.11 b0.10",
};

/** The modes that store every endpoint whole, instead of its difference with the first. */
const wholeModes = [30, 3];

/** Which of two regions each pixel is in, a bit each, and the pixel of the second region that has a bit less. */
// oxfmt-ignore
const regions = [
  0xcccc, 0x8888, 0xeeee, 0xecc8, 0xc880, 0xfeec, 0xfec8, 0xec80,
  0xc800, 0xffec, 0xfe80, 0xe800, 0xffe8, 0xff00, 0xfff0, 0xf000,
  0xf710, 0x008e, 0x7100, 0x08ce, 0x008c, 0x7310, 0x3100, 0x8cce,
  0x088c, 0x3110, 0x6666, 0x366c, 0x17e8, 0x0ff0, 0x718e, 0x399c,
];
// oxfmt-ignore
const anchors = [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2];

const weights = {
  3: [0, 9, 18, 27, 37, 46, 55, 64],
  4: [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64],
};

/** The red, green and blue of the 4 by 4 pixels of a signed block. */
export function decodeBlock(block: Buffer): number[][] {
  const data = block.readBigUInt64LE(0) | (block.readBigUInt64LE(8) << 64n);
  let offset = 0n;
  const bits = (count: number) => {
    const value = Number((data >> offset) & ((1n << BigInt(count)) - 1n));
    offset += BigInt(count);
    return value;
  };

  let mode = bits(2);
  if (mode > 1) mode |= bits(3) << 2;
  const layout = modes[mode];
  if (layout === undefined) return Array.from({ length: 16 }, () => [0, 0, 0]);

  const endpoints = [0, 1, 2, 3].map(() => [0, 0, 0]);
  const sizes = [0, 1, 2, 3].map(() => [0, 0, 0]);
  for (const field of layout.split(" ")) {
    const channel = "rgb".indexOf(field[0]!);
    const endpoint = Number(field[1]);
    const [first = 0, last = first] = field.slice(3).split("-").map(Number);
    endpoints[endpoint]![channel]! |= bits(last - first + 1) << first;
    sizes[Math.min(endpoint, 1)]![channel] = Math.max(sizes[Math.min(endpoint, 1)]![channel]!, last + 1);
  }
  const whole = sizes[0]![0]!;
  const ends = endpoints.map((endpoint, i) =>
    endpoint.map((value, channel) => {
      const base = signed(endpoints[0]![channel]!, whole);
      if (i === 0) return scale(base, whole);
      const own = signed(value, sizes[1]![channel]!);
      return scale(wholeModes.includes(mode) ? own : signed(base + own, whole), whole);
    }),
  );

  const split = layout.includes("r2");
  const region = split ? bits(5) : 0;
  const indexBits = split ? 3 : 4;
  return Array.from({ length: 16 }, (_, pixel) => {
    const second = split ? (regions[region]! >> pixel) & 1 : 0;
    const anchor = pixel === 0 || (split && pixel === anchors[region]);
    const weight = weights[indexBits][bits(anchor ? indexBits - 1 : indexBits)]!;
    return ends[second * 2]!.map((from, channel) => {
      const value = (from * (64 - weight) + ends[second * 2 + 1]![channel]! * weight + 32) >> 6;
      return half(value);
    });
  });
}

function signed(value: number, bits: number) {
  return (value << (32 - bits)) >> (32 - bits);
}

/** To 16 bits. */
function scale(value: number, bits: number) {
  const size = Math.abs(value);
  if (bits === 16 || size === 0) return value;
  return Math.sign(value) * (size >= 2 ** (bits - 1) - 1 ? 0x7fff : ((size << 15) + 0x4000) >> (bits - 1));
}

function half(value: number) {
  const bits = (Math.abs(value) * 31) >> 5;
  const exponent = bits >> 10;
  const fraction = (bits % 1024) / 1024;
  return Math.sign(value) * (exponent === 0 ? 2 ** -14 * fraction : 2 ** (exponent - 15) * (1 + fraction));
}
