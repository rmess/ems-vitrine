import { AdditiveBlending, DoubleSide, ShaderMaterial, Vector2, Vector3 } from "three";
import type { Texture } from "three";
import { SHOP } from "./shots";

/** Réglages communs à toute la ville. */
export const shared = {
  uNight: { value: 0 },
  uData: { value: 0 },
  uBlack: { value: 0 },
  uClock: { value: 0 },
  uSize: { value: new Vector2(1, 1) },
  uDensity: { value: 1 },
  uShop: { value: new Vector3(...SHOP) },
};

const COMMON = /* glsl */ `
uniform float uNight, uData, uBlack, uClock, uDensity;
uniform vec2 uSize;
uniform vec3 uShop;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
/** Ciel : mauve et ambre au crépuscule, puis bleu nuit. */
vec3 sky(vec3 dir) {
  float h = max(dir.y, 0.0);
  vec3 dusk = mix(vec3(0.84, 0.28, 0.075), vec3(0.7, 0.3, 0.13), smoothstep(0.0, 0.08, h));
  dusk = mix(dusk, vec3(0.46, 0.29, 0.25), smoothstep(0.05, 0.2, h));
  dusk = mix(dusk, vec3(0.21, 0.2, 0.29), smoothstep(0.14, 0.45, h));
  float sun = max(dot(normalize(dir), normalize(vec3(0.6, 0.1, -0.78))), 0.0);
  dusk += vec3(1.0, 0.34, 0.07) * pow(sun, 22.0) * 0.4;
  vec3 night = mix(vec3(0.016, 0.026, 0.055), vec3(0.003, 0.006, 0.016), smoothstep(0.0, 0.4, h));
  return mix(dusk, night, uNight);
}
/** Part de données : 0 dans le décor réel, 1 derrière l'onde partie de la boutique. */
float data(vec3 world) {
  float reach = distance(world.xz, uShop.xz) + noise(world.xz * 0.5) * 5.0 + world.y * 0.35;
  return uData <= 0.0 ? 0.0 : 1.0 - smoothstep(uData - 7.0, uData, reach);
}
/** Crête de l'onde. */
float crest(vec3 world) {
  float reach = distance(world.xz, uShop.xz) + noise(world.xz * 0.5) * 5.0 + world.y * 0.35;
  return uData <= 0.0 ? 0.0 : exp(-pow((reach - uData + 4.0) / 3.5, 2.0));
}
`;

/** Tirage : du calcul de lumière à la couleur affichée. */
const GRADE = /* glsl */ `
vec3 grade(vec3 c) {
  c *= mix(1.0, 1.45, uNight) * (1.0 - uBlack);
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  c = mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  return c + (hash(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

const CITY_VERTEX = /* glsl */ `
attribute vec2 kind;
attribute vec3 tint;
varying vec3 vWorld, vTint;
varying vec2 vUv;
flat varying vec2 vKind;
void main() {
  vWorld = position;
  vTint = tint;
  vUv = uv;
  vKind = kind;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

/** Rôles d'une face, dans l'ordre de design/rue/briques.py. */
const ROLES = /* glsl */ `
#define FENETRE 1
#define LAMPE 2
#define FEUILLE 3
#define SOL 5
`;

export function cityMaterial(dusk: Texture, night: Texture, mirror: Texture): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      ...shared,
      uDusk: { value: dusk },
      uDark: { value: night },
      uMirror: { value: mirror },
      /** 1 pendant le dessin du reflet. */
      uReflecting: { value: 0 },
    },
    vertexShader: CITY_VERTEX,
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${GRADE}
      ${ROLES}
      uniform sampler2D uDusk, uDark, uMirror;
      uniform float uReflecting;
      varying vec3 vWorld, vTint;
      varying vec2 vUv;
      flat varying vec2 vKind;
      // Codage de design/rue/lumiere.py.
      vec3 light(sampler2D map) { return pow(texture2D(map, vUv).rgb, vec3(2.6)) * 4.0; }
      void main() {
        if (uReflecting > 0.5 && vWorld.y < 0.02) discard;
        int role = int(vKind.x + 0.5);
        vec3 toEye = normalize(cameraPosition - vWorld);
        vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        if (dot(normal, toEye) < 0.0) normal = -normal;
        vec3 albedo = pow(vTint, vec3(2.2));
        vec3 lit = mix(light(uDusk), light(uDark), uNight);
        float far = distance(cameraPosition, vWorld);

        if (role == SOL) {
          // Joints des dalles, puis flaques.
          vec2 slab = vWorld.xz / vec2(1.2, 0.8);
          slab.x += floor(slab.y) * 0.5;
          vec2 joint = abs(fract(slab) - 0.5);
          float width = 0.012 + far * 0.0007;
          float seam = smoothstep(0.5 - width, 0.5, max(joint.x, joint.y * 1.0));
          albedo *= 1.0 - seam * 0.45 * exp(-far * 0.018);
          albedo *= 0.62;
          albedo *= 0.8 + 0.4 * noise(vWorld.xz * 1.7) * (0.6 + 0.4 * hash(floor(slab)));
        }
        vec3 color = albedo * lit * mix(0.78, 1.0, uNight);

        if (role == SOL && uReflecting < 0.5) {
          float wet = smoothstep(0.3, 0.72, noise(vWorld.xz * 0.23) * 0.6 + noise(vWorld.xz * 0.9) * 0.4);
          vec2 ripple = (vec2(noise(vWorld.xz * 5.0), noise(vWorld.zx * 5.0 + 9.0)) - 0.5);
          vec2 at = gl_FragCoord.xy / uSize;
          float blur = mix(0.02, 0.004, wet);
          vec3 seen = vec3(0.0);
          for (int i = 0; i < 6; i++) {
            float k = (float(i) - 2.5) / 2.5 + (hash(gl_FragCoord.xy + float(i)) - 0.5) * 0.4;
            seen += texture2D(uMirror, at + ripple * vec2(0.008, 0.02) + vec2(k * 0.25, k) * blur).rgb;
          }
          // Le reflet est déjà corrigé pour l'écran : retour à une échelle de lumière.
          seen = pow(seen / 6.0, vec3(2.2));
          float grazing = pow(1.0 - max(dot(toEye, vec3(0, 1, 0)), 0.0), 4.0);
          color = mix(color, seen * 0.85, (0.06 + 0.8 * grazing) * mix(0.4, 1.0, wet));
        } else if (role == FENETRE) {
          vec3 bounce = reflect(-toEye, normal);
          float fresnel = 0.06 + 0.94 * pow(1.0 - max(dot(toEye, normal), 0.0), 5.0);
          color = color * 0.4 + sky(vec3(bounce.x, abs(bounce.y), bounce.z)) * fresnel * 0.55;
          // Les fenêtres s'allument une à une pendant que la nuit tombe.
          float id = vKind.y / 255.0;
          float on = smoothstep(0.0, 0.04, id - mix(0.97, 0.52, uNight)) * step(0.004, id);
          vec3 lamp = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.55, 0.22), fract(id * 7.3));
          color += lamp * on * mix(0.12, 0.5, fract(id * 13.7));
        } else if (role == LAMPE) {
          color = pow(vTint, vec3(2.2)) * mix(2.2, 3.2, uNight);
        }

        // L'air de la ville : les lointains prennent la couleur de l'horizon.
        vec3 air = mix(vec3(0.42, 0.2, 0.1), vec3(0.012, 0.02, 0.042), uNight);
        color = mix(color, air, (1.0 - exp(-max(far - 45.0, 0.0) * 0.0042)));

        float d = data(vWorld);
        float glow = role == LAMPE || role == FENETRE ? 0.16 : 0.055;
        color = mix(color, color * glow + vec3(0.0015, 0.003, 0.007), d);
        gl_FragColor = vec4(grade(color), 1.0);
      }`,
  });
}

/** Vitres de la boutique : presque invisibles, avec le ciel en reflet. */
export function glassMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: shared,
    vertexShader: CITY_VERTEX,
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${GRADE}
      varying vec3 vWorld;
      void main() {
        vec3 toEye = normalize(cameraPosition - vWorld);
        float facing = abs(toEye.z);
        float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 5.0);
        vec3 bounce = vec3(-toEye.x, abs(toEye.y) + 0.05, 1.0);
        float streak = smoothstep(0.42, 0.5, noise(vec2(vWorld.x * 0.9 + vWorld.y * 0.8, 3.0)));
        gl_FragColor = vec4(grade(sky(normalize(bounce))), (fresnel + streak * 0.05) * (1.0 - data(vWorld)));
      }`,
  });
}

export function skyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${GRADE}
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        vec3 color = sky(dir);
        // Voiles de nuages étirés, à contre-jour.
        vec2 p = dir.xz / (abs(dir.y) + 0.12);
        float veil = noise(p * vec2(0.8, 3.2) + 4.0) * 0.6 + noise(p * vec2(2.1, 8.0)) * 0.4;
        color *= 1.0 - 0.16 * smoothstep(0.45, 0.8, veil) * (1.0 - uNight) * smoothstep(0.02, 0.2, dir.y);
        vec2 cell = floor(dir.xy * 260.0 / (abs(dir.z) + 0.4));
        color += vec3(0.6, 0.7, 1.0) * step(0.9985, hash(cell)) * smoothstep(0.7, 1.0, uNight) * 0.25 * step(0.05, dir.y);
        gl_FragColor = vec4(grade(color), 1.0);
      }`,
  });
}

/** Halos autour des lampes. */
export function haloMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: shared,
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute float power;
      varying float vPower;
      void main() {
        vec4 seen = viewMatrix * vec4(position, 1.0);
        vPower = power * mix(0.35, 1.0, uNight) * (1.0 - data(position) * 0.75) * (1.0 - uBlack);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = projectionMatrix[1][1] * uSize.y * 1.9 * power / -seen.z;
      }`,
    fragmentShader: /* glsl */ `
      varying float vPower;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float glow = pow(max(1.0 - r, 0.0), 3.0) * 0.55;
        gl_FragColor = vec4(vec3(1.0, 0.6, 0.27) * glow * vPower, 1.0);
      }`,
  });
}

/** Traits de la ville en données. `hidden` : ceux que les murs cachent, en plus pâle. */
export function lineMaterial(hidden: boolean): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: !hidden,
    blending: AdditiveBlending,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vWorld = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        // Devant sa propre surface.
        gl_Position.z -= 0.0006 * gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${GRADE}
      varying vec3 vWorld;
      void main() {
        float far = distance(cameraPosition, vWorld);
        float near = exp(-far * 0.011);
        float shop = exp(-distance(vWorld.xz, uShop.xz) * 0.11);
        vec3 tone = mix(vec3(0.42, 0.62, 1.0), vec3(1.0, 0.78, 0.42), shop);
        float flicker = 0.75 + 0.25 * noise(vWorld.xz * 0.8 + uClock * 0.6);
        float power = data(vWorld) * near * flicker * ${hidden ? "0.14" : "0.85"} + crest(vWorld) * ${hidden ? "0.05" : "0.75"} * near;
        gl_FragColor = vec4(tone * power * (1.0 - uBlack), 1.0);
      }`,
  });
}

/** Poussière lumineuse posée sur les traits, soulevée au passage de l'onde. */
export function dustMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: shared,
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute float seed;
      varying float vPower;
      void main() {
        vec3 p = position;
        float wave = crest(p);
        p.y += wave * (0.4 + seed * 2.2) + data(p) * sin(uClock * 0.5 + seed * 40.0) * 0.06;
        p.xz += (vec2(fract(seed * 17.0), fract(seed * 31.0)) - 0.5) * wave * 1.4;
        vec4 seen = viewMatrix * vec4(p, 1.0);
        vPower = (data(position) * (0.25 + 0.75 * step(0.75, seed)) + wave) * (1.0 - uBlack);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = clamp(uDensity * (1.0 + seed) * 46.0 / -seen.z, uDensity, uDensity * 9.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vPower;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(0.62, 0.78, 1.0) * smoothstep(1.0, 0.2, r) * vPower * 0.7, 1.0);
      }`,
  });
}

/** Commandes qui partent de la boutique vers la ville. */
export function routeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec3 way;
      varying vec3 vWorld, vWay;
      void main() {
        vWorld = position;
        vWay = way;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${GRADE}
      // Distance parcourue, côté de la ligne, décalage de départ.
      varying vec3 vWorld, vWay;
      void main() {
        float across = 1.0 - abs(vWay.y);
        float head = fract((vWay.x - uClock * 9.0) / 34.0 + vWay.z);
        float pulse = pow(head, 9.0);
        float power = smoothstep(0.0, 1.0, across) * (0.16 + 1.5 * pulse);
        gl_FragColor = vec4(vec3(1.0, 0.72, 0.2) * power * data(vWorld) * (1.0 - uBlack), 1.0);
      }`,
  });
}
