import { TILE_COUNT } from "../../lib/shapes";

export const VERTEX = `#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`;

/** Sept tuiles fondues par union douce, puis éclairées comme un volume bombé. */
export const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float ratio;
uniform float time;
uniform float blend;
uniform vec4 boxes[${TILE_COUNT}];
uniform float radii[${TILE_COUNT}];
out vec4 color;

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
float melt(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float field(vec2 p) {
  float d = 1e5;
  for (int i = 0; i < ${TILE_COUNT}; i++) {
    d = melt(d, box(p - boxes[i].xy, boxes[i].zw, radii[i]), blend);
  }
  return d;
}
float relief(float d, float bevel) {
  float x = 1.0 - clamp(-d / bevel, 0.0, 1.0);
  return bevel * sqrt(max(1.0 - x * x, 0.0));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
  float d = field(p);
  float bevel = min(size.x, size.y) * 0.027 + blend * 0.18;
  float h = relief(d, bevel);
  vec2 slope = vec2(relief(field(p + vec2(1.0, 0.0)), bevel), relief(field(p + vec2(0.0, 1.0)), bevel)) - h;
  vec3 n = normalize(vec3(-slope, 0.85));

  vec2 q = p / size.y;
  float flow = sin(q.x * 5.0 + time * 0.35 + sin(q.y * 6.0 - time * 0.25) * 1.4) * 0.5 + 0.5;
  vec3 body = mix(vec3(0.33, 0.17, 0.78), vec3(0.62, 0.44, 0.99), flow * 0.75 + (1.0 - q.y) * 0.25);
  float key = max(dot(n, normalize(vec3(-0.45, -0.65, 0.6))), 0.0);
  float edge = pow(1.0 - n.z, 1.6);
  float shine = pow(max(dot(n, normalize(vec3(-0.35, -0.6, 0.9))), 0.0), 60.0);
  float band = sin(n.x * 5.0 + n.y * 7.0 + time * 0.2) * 0.5 + 0.5;
  vec3 lit = body * (0.5 + 0.65 * key);
  lit = mix(lit, mix(vec3(0.44, 0.52, 1.0), vec3(0.98, 0.75, 0.96), band), edge * 0.6);
  lit += shine * vec3(0.95, 0.9, 1.0) * (0.25 + edge);

  float alpha = smoothstep(0.75, -0.75, d);
  float glow = exp(-max(d, 0.0) / (size.y * 0.13)) * 0.2 * (1.0 - alpha);
  // Le halo s'éteint avant le bord : la limite de la scène reste invisible.
  glow *= smoothstep(0.0, 0.14, q.y) * smoothstep(1.0, 0.86, q.y);
  color = vec4(lit * alpha + vec3(0.43, 0.27, 0.95) * glow, alpha + glow);
}`;
