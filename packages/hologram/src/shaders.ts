const header = `#version 300 es
precision highp float;`;

/** The whole canvas as one triangle. */
const screen = `${header}
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(at, 0, 1);
}`;

const camera = `
uniform mat3 axes;
uniform vec3 eye;
uniform float near;
const float far = 400000.0;
vec4 project(vec3 world) {
  vec3 seen = (world - eye) * axes;
  return vec4(seen.xy / tan(0.5), (seen.z * (far + near) + 2.0 * far * near) / (near - far), -seen.z);
}`;

export const nebula = {
  vertex: screen,
  fragment: `${header}
in vec2 at;
uniform mat3 axes;
uniform samplerCube map;
out vec4 color;
void main() {
  color = texture(map, axes * vec3(at * tan(0.5), -1));
}`,
};

export const hull = {
  vertex: `${header}
${camera}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
uniform vec3 centre;
out vec3 world;
out vec3 surface;
out vec2 at;
void main() {
  world = position - centre;
  surface = normal;
  at = uv;
  gl_Position = project(world);
}`,
  // Where the glow is off, every layer of the hull adds a little light, which makes it see-through.
  fragment: `${header}
in vec3 world;
in vec3 surface;
in vec2 at;
uniform vec3 eye;
uniform sampler2D map;
uniform bool glow;
out vec4 color;
const float light = 0.05098;
void main() {
  color = vec4(vec3(light), 0);
  if (!glow) return;
  vec2 bump = (texture(map, at).xy + 0.002) * 2.0 - 1.0;
  vec3 dx = dFdx(world), dy = dFdy(world);
  vec2 du = dFdx(at), dv = dFdy(at);
  float side = sign(du.x * dv.y - dv.x * du.y);
  vec3 tangent = (dx * dv.y - dy * du.y) * side;
  vec3 binormal = (dx * dv.x - dy * du.x) * side;
  vec3 bumped = normalize(
    normalize(surface) +
    bump.x * tangent / max(length(tangent), 1e-9) +
    bump.y * binormal / max(length(binormal), 1e-9));
  float facing = clamp(dot(normalize(eye - world), bumped), 0.0, 1.0);
  color.rgb *= 22.0 * pow(1.0 - facing, 1.25);
}`,
};

export const grid = {
  vertex: `${header}
${camera}
uniform float height;
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = project(vec3(at.x - 0.5, 0, at.y - 0.5) * 15618.4 + vec3(0, height, 0));
}`,
  fragment: `${header}
in vec2 at;
uniform sampler2D map;
out vec4 color;
void main() {
  float fade = clamp(0.97 - 2.32 * distance(at, vec2(0.5)), 0.0, 0.9);
  color = vec4(texture(map, at * 100.0 + 0.5).rgb * fade * 3.5 * vec3(0.298, 0.357, 0.447), 0);
}`,
};

export const tonemap = {
  vertex: screen,
  fragment: `${header}
in vec2 at;
uniform sampler2D map;
uniform float exposure;
out vec4 color;
vec3 curve(vec3 x) {
  return (x * (0.125 * x + 0.025) + 0.00315) / (x * (0.125 * x + 0.25) + 0.045) - 0.07;
}
void main() {
  vec3 scene = texture(map, at * 0.5 + 0.5).rgb;
  vec3 light = mix(scene / 12.92, pow((scene + 0.055) / 1.055, vec3(2.4)), step(0.04045, scene));
  vec3 shown = max(curve(light * exposure * 2.0), 0.0) / curve(vec3(2.5));
  color = vec4(mix(shown * 12.92, 1.055 * pow(shown, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, shown)), 1);
}`,
};
