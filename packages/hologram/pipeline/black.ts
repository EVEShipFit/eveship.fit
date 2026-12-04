/** Reads CCP's `.black` files, which hold objects without the types of their members. */

type Read = (data: Data) => unknown;

/** The members of the classes below, as `EveSOFData.h` of github.com/carbonengine/trinity declares them. */
const members: Record<string, Read> = {
  name: string,
  description: string,
  category: string,
  geometryResFilePath: string,
  modelRotationCurvePath: string,
  modelTranslationCurvePath: string,
  shader: string,
  resFilePath: string,
  buildClass: uint,
  impactEffectType: uint,
  index: uint,
  count: uint,
  blockedMaterials: uint,
  areaType: uint,
  isSkinned: bool,
  enableDynamicBoundingSphere: bool,
  castShadow: bool,
  sof6: bool,
  boundingSphere: floats(4),
  shapeEllipsoidCenter: floats(3),
  shapeEllipsoidRadius: floats(3),
  audioPosition: floats(3),
  defaultPattern: object,
  booster: object,
  position: floats(3),
  rotation: floats(4),
  scaling: floats(3),
  boneIndex: uint,
};

const classes = new Set([
  "EveSOFDataHull",
  "EveSOFDataHullArea",
  "EveSOFDataTexture",
  "EveSOFDataHullLocatorSet",
  "EveSOFDataTransform",
]);

class Data {
  readonly bytes: Buffer;
  readonly strings: string[];
  offset = 8;

  constructor(bytes: Buffer) {
    this.bytes = bytes;
    this.strings = this.#table("latin1");
    this.#table("utf16le");
  }

  #table(encoding: BufferEncoding): string[] {
    const end = this.offset + 4 + this.bytes.readUInt32LE(this.offset);
    const strings = this.bytes.toString(encoding, this.offset + 6, end).split("\0");
    this.offset = end;
    return strings;
  }
}

function string(data: Data) {
  data.offset += 2;
  return data.strings[data.bytes.readUInt16LE(data.offset - 2)]!;
}

function uint(data: Data) {
  data.offset += 4;
  return data.bytes.readUInt32LE(data.offset - 4);
}

function bool(data: Data) {
  return data.bytes[data.offset++] !== 0;
}

function floats(count: number): Read {
  return (data) =>
    Array.from({ length: count }, () => {
      data.offset += 4;
      return data.bytes.readFloatLE(data.offset - 4);
    });
}

function list(data: Data) {
  return Array.from({ length: uint(data) }, () => object(data));
}

function object(data: Data): Record<string, unknown> | undefined {
  if (uint(data) === 0) return undefined;
  const size = uint(data);
  const end = data.offset + size;
  const result: Record<string, unknown> = {};
  if (classes.has(string(data))) {
    while (data.offset < end) {
      const name = string(data);
      result[name] = (members[name] ?? list)(data);
    }
    if (data.offset !== end) throw new Error("A member has another type than expected");
  }
  data.offset = end;
  return result;
}

export interface HullArea {
  /** Which triangle groups of the mesh it covers; from 0 by default. */
  index?: number;
  /** 1 by default. */
  count?: number;
  textures?: { name: string; resFilePath: string }[];
}

export interface HullData {
  geometryResFilePath: string;
  /** The centre, and the radius. */
  boundingSphere: [number, number, number, number];
  opaqueAreas?: HullArea[];
  transparentAreas?: HullArea[];
  locatorSets?: { name: string; locators?: { position?: [number, number, number] }[] }[];
}

/** Reads a file of `res:/dx9/model/spaceobjectfactory/hulls/`. */
export function readHull(bytes: Buffer): HullData {
  return object(new Data(bytes)) as unknown as HullData;
}
