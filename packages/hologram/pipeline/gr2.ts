/** Reads the meshes of Granny's `.gr2` files. */

import { unpackBitKnit2 } from "./bitknit2.ts";
import { unpackOodle1 } from "./oodle1.ts";

interface Pointer {
  section: number;
  offset: number;
}

interface Section {
  bytes: Buffer;
  pointers: Map<number, Pointer>;
}

interface Member {
  type: number;
  name: string;
  of?: Pointer;
  width: number;
  offset: number;
}

interface Type {
  members: Map<string, Member>;
  size: number;
}

/** What a file holds: the names and types of its members are in the file too. */
export interface Struct {
  get(name: string): unknown;
  names: string[];
}

const INLINE = 1;
const REFERENCE = 2;
const ARRAY = 3;
const ARRAY_OF_REFERENCES = 4;
const VARIANT = 5;
const VARIANT_ARRAY = 7;
const STRING = 8;
const TRANSFORM = 9;

/** The size of each type of number, and how to read it. */
const numbers: Record<number, [size: number, read: (bytes: Buffer, offset: number) => number]> = {
  10: [4, (bytes, offset) => bytes.readFloatLE(offset)],
  11: [1, (bytes, offset) => bytes.readInt8(offset)],
  12: [1, (bytes, offset) => bytes.readUInt8(offset)],
  13: [1, (bytes, offset) => bytes.readInt8(offset) / 127],
  14: [1, (bytes, offset) => bytes.readUInt8(offset) / 255],
  15: [2, (bytes, offset) => bytes.readInt16LE(offset)],
  16: [2, (bytes, offset) => bytes.readUInt16LE(offset)],
  17: [2, (bytes, offset) => bytes.readInt16LE(offset) / 32767],
  18: [2, (bytes, offset) => bytes.readUInt16LE(offset) / 65535],
  19: [4, (bytes, offset) => bytes.readInt32LE(offset)],
  20: [4, (bytes, offset) => bytes.readUInt32LE(offset)],
  21: [2, (bytes, offset) => half(bytes.readUInt16LE(offset))],
};

function half(bits: number) {
  const sign = bits >> 15 ? -1 : 1;
  const exponent = (bits >> 10) & 31;
  const fraction = (bits & 1023) / 1024;
  return sign * (exponent === 0 ? 2 ** -14 * fraction : 2 ** (exponent - 15) * (1 + fraction));
}

export function readGr2(file: Buffer): Struct {
  const pointerSize = file.readUInt32LE(0) === 0x5e499be5 ? 8 : 4;
  const sections = readSections(file);
  const types = new Map<string, Type>();

  const target = ({ section, offset }: Pointer) => sections[section]!.pointers.get(offset);

  const string = ({ section, offset }: Pointer) => {
    const { bytes } = sections[section]!;
    return bytes.toString("latin1", offset, bytes.indexOf(0, offset));
  };

  const sizeOf = (type: number, width: number, of?: Pointer) => {
    if (type === INLINE) return typeAt(of!).size * width;
    if (type === TRANSFORM) return 68;
    if (type === ARRAY || type === ARRAY_OF_REFERENCES) return 4 + pointerSize;
    if (type === VARIANT) return 2 * pointerSize;
    if (type === VARIANT_ARRAY) return 4 + 2 * pointerSize;
    return numbers[type] === undefined ? pointerSize : numbers[type][0] * width;
  };

  const typeAt = (pointer: Pointer): Type => {
    const key = `${pointer.section}:${pointer.offset}`;
    const known = types.get(key);
    if (known !== undefined) return known;

    const result: Type = { members: new Map(), size: 0 };
    types.set(key, result);
    const { bytes } = sections[pointer.section]!;
    for (let { offset } = pointer; bytes.readUInt32LE(offset) !== 0; offset += 20 + 3 * pointerSize) {
      const type = bytes.readUInt32LE(offset);
      const name = string(target({ ...pointer, offset: offset + 4 })!);
      const of = target({ ...pointer, offset: offset + 4 + pointerSize });
      const width = Math.max(1, bytes.readInt32LE(offset + 4 + 2 * pointerSize));
      result.members.set(name, { type, name, of, width, offset: result.size });
      result.size += sizeOf(type, width, of);
    }
    return result;
  };

  const struct = (type: Type, at: Pointer): Struct => ({
    names: [...type.members.keys()],
    get(name) {
      const member = type.members.get(name);
      return member && read(member, { ...at, offset: at.offset + member.offset });
    },
  });

  const array = (type: Type, count: number, first: Pointer | undefined) =>
    Array.from({ length: count }, (_, i) =>
      struct(type, { section: first!.section, offset: first!.offset + i * type.size }),
    );

  const read = ({ type, of, width }: Member, at: Pointer): unknown => {
    const { bytes } = sections[at.section]!;
    const after = (size: number) => ({ ...at, offset: at.offset + size });
    const number = numbers[type];
    if (number !== undefined) {
      return Array.from({ length: width }, (_, i) => number[1](bytes, at.offset + i * number[0]));
    }
    const pointer = target(at);
    switch (type) {
      case INLINE:
        return struct(typeAt(of!), at);
      case REFERENCE:
        return pointer && struct(typeAt(of!), pointer);
      case STRING:
        return pointer && string(pointer);
      case ARRAY:
        return array(typeAt(of!), bytes.readUInt32LE(at.offset), target(after(4)));
      case ARRAY_OF_REFERENCES: {
        const first = target(after(4));
        return Array.from({ length: bytes.readUInt32LE(at.offset) }, (_, i) =>
          struct(typeAt(of!), target({ section: first!.section, offset: first!.offset + i * pointerSize })!),
        );
      }
      case VARIANT_ARRAY:
        return (
          pointer && array(typeAt(pointer), bytes.readUInt32LE(at.offset + pointerSize), target(after(pointerSize + 4)))
        );
      default:
        throw new Error(`Cannot read type ${type}`);
    }
  };

  const root = (offset: number) => ({ section: file.readUInt32LE(offset), offset: file.readUInt32LE(offset + 4) });
  return struct(typeAt(root(52)), root(60));
}

function readSections(file: Buffer): Section[] {
  const first = 32 + file.readUInt32LE(44);
  return Array.from({ length: file.readUInt32LE(48) }, (_, i) => {
    const field = (index: number) => file.readUInt32LE(first + i * 44 + index * 4);
    const compression = field(0);
    const packed = file.subarray(field(1), field(1) + field(2));
    const size = field(3);

    const pointers = new Map<number, Pointer>();
    let fixups = file.subarray(field(7));
    if (compression === 4 && field(8) > 0) {
      fixups = unpackBitKnit2(fixups.subarray(4, 4 + fixups.readUInt32LE(0)), field(8) * 12);
    }
    for (let j = 0; j < field(8); j++) {
      pointers.set(fixups.readUInt32LE(j * 12), {
        section: fixups.readUInt32LE(j * 12 + 4),
        offset: fixups.readUInt32LE(j * 12 + 8),
      });
    }

    if (packed.length === 0 || compression === 0) return { bytes: packed, pointers };
    if (compression === 2) return { bytes: unpackOodle1(packed, size, [field(5), field(6), size]), pointers };
    if (compression === 4) return { bytes: unpackBitKnit2(packed, size), pointers };
    throw new Error(`Unknown compression ${compression}`);
  });
}
