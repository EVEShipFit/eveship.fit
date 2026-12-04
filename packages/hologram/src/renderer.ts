import type { Hull } from "./hull.ts";
import * as shaders from "./shaders.ts";

export interface Backdrop {
  /** The six sides of the cube. */
  nebula: ImageBitmap[];
  grid: ImageBitmap;
}

export interface View {
  yaw: number;
  /** From straight above. */
  pitch: number;
  /** From the camera to the hull's centre, in metres. */
  distance: number;
}

export interface Renderer {
  draw(view: View): void;
  destroy(): void;
}

const SAMPLES = 4;
/** The scene's brightness is measured on a copy of at most this size. */
const MEASURED_SIZE = 64;

/** Draws a hull the way EVE does while simulating a fit. The normal maps are by their name in the hull's parts. */
export function createRenderer(
  canvas: HTMLCanvasElement,
  backdrop: Backdrop,
  hull: Hull,
  normalMaps: Map<string, ImageBitmap>,
): Renderer {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (gl === null) throw new Error("The browser has no WebGL 2");
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) {
    throw new Error("The browser cannot draw in HDR");
  }
  const anisotropy = gl.getExtension("EXT_texture_filter_anisotropic");

  const compile = ({ vertex, fragment }: { vertex: string; fragment: string }) => {
    const result = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(result, shader);
    }
    gl.linkProgram(result);
    if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result) ?? "");
    return result;
  };
  const programs = {
    nebula: compile(shaders.nebula),
    hull: compile(shaders.hull),
    grid: compile(shaders.grid),
    tonemap: compile(shaders.tonemap),
  };

  /** Draws with a program from here on. */
  const select = (program: WebGLProgram, uniforms: Record<string, number | number[]>) => {
    gl.useProgram(program);
    for (const [name, value] of Object.entries(uniforms)) {
      const location = gl.getUniformLocation(program, name);
      if (typeof value === "number") gl.uniform1f(location, value);
      else if (value.length === 3) gl.uniform3fv(location, value);
      else gl.uniformMatrix3fv(location, false, value);
    }
  };

  const repeatingTexture = (image: ImageBitmap) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return texture;
  };

  const grid = repeatingTexture(backdrop.grid);
  const nebula = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, nebula);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  backdrop.nebula.forEach((side, i) => {
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, side);
  });

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, hull.vertexData, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, hull.indices, gl.STATIC_DRAW);
  [3, 3, 2].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, i * 12);
  });

  const textures = new Map([...normalMaps].map(([name, image]) => [name, repeatingTexture(image)]));

  const samples = gl.createFramebuffer();
  const resolved = gl.createFramebuffer();
  const measured = gl.createFramebuffer();
  let scene: WebGLTexture | null = null;
  let color: WebGLRenderbuffer | null = null;
  let depth: WebGLRenderbuffer | null = null;
  let size = 0;
  let measuredSize = 0;

  const resize = () => {
    const wanted = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    if (wanted === size) return;
    size = wanted;
    canvas.width = size;
    canvas.height = size;

    gl.deleteTexture(scene);
    gl.deleteRenderbuffer(color);
    gl.deleteRenderbuffer(depth);
    const buffer = (format: number, attachment: number) => {
      const created = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, created);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, format, size, size);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, created);
      return created;
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, samples);
    color = buffer(gl.RGBA16F, gl.COLOR_ATTACHMENT0);
    depth = buffer(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);

    const levels = Math.floor(Math.log2(size)) + 1;
    const level = Math.max(0, Math.ceil(Math.log2(size / MEASURED_SIZE)));
    measuredSize = size >> level;
    scene = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, scene);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, resolved);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, measured);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene, level);
  };

  const exposure = () => {
    const pixels = new Float32Array(measuredSize * measuredSize * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, measured);
    gl.readPixels(0, 0, measuredSize, measuredSize, gl.RGBA, gl.FLOAT, pixels);
    return exposureOf(pixels);
  };

  return {
    draw({ yaw, pitch, distance }) {
      resize();
      const [sinYaw, cosYaw, sinPitch, cosPitch] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
      const back = [sinPitch * sinYaw, cosPitch, sinPitch * cosYaw];
      const camera = {
        // To the right, up and back.
        axes: [cosYaw, 0, -sinYaw, -cosPitch * sinYaw, sinPitch, -cosPitch * cosYaw, ...back],
        eye: back.map((value) => value * distance),
        near: Math.max(1, (distance - hull.reach) / 10),
      };

      gl.bindFramebuffer(gl.FRAMEBUFFER, samples);
      gl.viewport(0, 0, size, size);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, nebula);
      select(programs.nebula, camera);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Everything else adds light.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      select(programs.hull, { ...camera, centre: hull.centre, glow: 0 });
      gl.drawElements(gl.TRIANGLES, hull.indices.length, gl.UNSIGNED_INT, 0);

      // The glow is only on what is nearest.
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.colorMask(false, false, false, false);
      gl.drawElements(gl.TRIANGLES, hull.indices.length, gl.UNSIGNED_INT, 0);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
      select(programs.hull, { glow: 1 });
      let start = 0;
      for (const { triangles, normalMap } of hull.parts) {
        if (normalMap !== undefined) {
          gl.bindTexture(gl.TEXTURE_2D, textures.get(normalMap)!);
          gl.drawElements(gl.TRIANGLES, triangles * 3, gl.UNSIGNED_INT, start * 4);
        }
        start += triangles * 3;
      }

      gl.bindTexture(gl.TEXTURE_2D, grid);
      select(programs.grid, { ...camera, height: -hull.radius / 2 });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, samples);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved);
      gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindTexture(gl.TEXTURE_2D, scene);
      gl.generateMipmap(gl.TEXTURE_2D);

      select(programs.tonemap, { exposure: exposure() });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    destroy() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

function linear(value: number) {
  return value < 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** How much EVE brightens a scene, going by its brightest parts. The 0.75 is measured on a screenshot. */
function exposureOf(pixels: Float32Array): number {
  const brightness = new Float32Array(pixels.length / 4);
  for (let i = 0; i < brightness.length; i++) {
    const [red, green, blue] = [linear(pixels[i * 4]!), linear(pixels[i * 4 + 1]!), linear(pixels[i * 4 + 2]!)];
    brightness[i] = Math.min(10, Math.max(0.4649, 0.2125 * red + 0.7154 * green + 0.0721 * blue));
  }
  brightness.sort();
  const at = (part: number) => brightness[Math.floor(brightness.length * part)]!;
  return 0.75 / ((at(0.9) + at(0.98)) / 2);
}
