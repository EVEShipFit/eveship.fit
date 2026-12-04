/*
 * Unpacks RAD's BitKnit2, after the description of the format in
 * github.com/carbonenginejs/runtime (docs/resource/formats/bitknit2.md, MIT).
 */

const FREQUENCY_BITS = 15;
const TOTAL = 2 ** FREQUENCY_BITS;
const LOOKUP = 1024;

/** How likely each symbol is, adapted to the symbols seen. */
class Model {
  readonly #cumulative: Uint16Array;
  readonly #seen: Uint16Array;
  readonly #lookup = new Uint16Array(LOOKUP);
  readonly #increment: number;
  readonly #lastIncrement: number;
  #count = 0;

  constructor(symbols: number, rare: number) {
    const common = symbols - rare;
    this.#cumulative = Uint16Array.from({ length: symbols + 1 }, (_, i) =>
      i < common ? Math.floor(((TOTAL - rare) * i) / common) : TOTAL - symbols + i,
    );
    this.#seen = new Uint16Array(symbols).fill(1);
    this.#increment = Math.floor((TOTAL - symbols) / LOOKUP);
    this.#lastIncrement = 1 + TOTAL - symbols - this.#increment * LOOKUP;
    this.#index();
  }

  #index() {
    let symbol = 0;
    for (let i = 0; i < LOOKUP; i++) {
      while (i * (TOTAL / LOOKUP) >= this.#cumulative[symbol + 1]!) symbol++;
      this.#lookup[i] = symbol;
    }
  }

  find(code: number): [symbol: number, start: number, size: number] {
    let symbol = this.#lookup[code >>> 5]!;
    while (code >= this.#cumulative[symbol + 1]!) symbol++;
    const start = this.#cumulative[symbol]!;
    return [symbol, start, this.#cumulative[symbol + 1]! - start];
  }

  see(symbol: number) {
    this.#seen[symbol]! += this.#increment;
    this.#count = (this.#count + 1) % LOOKUP;
    if (this.#count !== 0) return;
    this.#seen[symbol]! += this.#lastIncrement;
    let sum = 0;
    for (let i = 1; i < this.#cumulative.length; i++) {
      sum += this.#seen[i - 1]!;
      this.#cumulative[i]! += (sum - this.#cumulative[i]!) >> 1;
    }
    this.#seen.fill(1);
    this.#index();
  }
}

export function unpackBitKnit2(packed: Buffer, size: number): Buffer {
  const output = Buffer.alloc(size);
  if (size === 0) return output;

  let read = 0;
  const next = () => {
    read += 2;
    return packed.readUInt16LE(read - 2);
  };
  if (next() !== 0x75b1) throw new Error("Not BitKnit2");

  const commands = Array.from({ length: 4 }, () => new Model(300, 36));
  const references = Array.from({ length: 4 }, () => new Model(40, 0));
  const exponents = new Model(21, 0);
  const recent = Array<number>(8).fill(1);
  let literalDistance = 1;
  let written = 0;

  // Two interleaved rANS states take turns.
  let state = 0;
  let other = 0;
  const refill = (value: number) => (value < 0x10000 ? value * 0x10000 + next() : value);
  const take = (value: number) => {
    state = other;
    other = refill(value);
  };
  const bits = (count: number) => {
    const value = state % 2 ** count;
    take(Math.floor(state / 2 ** count));
    return value;
  };
  const decode = (model: Model) => {
    const code = state % TOTAL;
    const [symbol, start, range] = model.find(code);
    take(Math.floor(state / TOTAL) * range + code - start);
    model.see(symbol);
    return symbol;
  };

  while (written < size) {
    const end = Math.min(size, (Math.floor(written / 0x10000) + 1) * 0x10000);
    if (packed.readUInt16LE(read) === 0) {
      read += 2;
      const length = Math.min(packed.length - read, end - written);
      packed.copy(output, written, read, read + length);
      written += length;
      read += length;
      continue;
    }

    const first = next() * 0x10000 + next();
    const split = first % 16;
    const merged = refill(Math.floor(first / 16));
    state = refill(Math.floor(merged / 2 ** split));
    other = (((merged % 0x10000) * 0x10000 + next()) % 2 ** (16 + split)) + 2 ** (16 + split);
    if (written === 0) output[written++] = bits(8);

    while (written < end) {
      const phase = written % 4;
      const command = decode(commands[phase]!);
      if (command < 256) {
        output[written] = command + output[written - literalDistance]!;
        written++;
        continue;
      }

      let length = command - 254;
      if (command >= 288) {
        const extra = command - 287;
        length = 2 ** extra + bits(extra) + 32;
      }

      const reference = decode(references[phase]!);
      let distance: number;
      if (reference < 8) {
        distance = recent.splice(reference, 1)[0]!;
        recent.unshift(distance);
      } else {
        const exponent = decode(exponents);
        let high = bits(exponent % 16);
        if (exponent >= 16) high = high * 0x10000 + next();
        distance = 32 * 2 ** exponent + high * 32 + reference - 39;
        recent[7] = recent[6]!;
        recent[6] = distance;
      }
      literalDistance = distance;
      for (let i = 0; i < length; i++, written++) output[written] = output[written - distance]!;
    }
  }
  return output;
}
