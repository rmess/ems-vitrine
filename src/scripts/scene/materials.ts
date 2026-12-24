import {
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "three";
import type { MeshPhysicalMaterialParameters, Texture } from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";

/*
 * Toute la scène existe en deux versions : le plan (bleu, au trait) et l'objet réel. Chaque pixel
 * choisit la sienne d'après ces réglages communs : le balayage et la loupe qui suit le pointeur.
 */
export const shared = {
  /** Bords gauche et droit de la zone réelle, en pixels de dessin. */
  uSweep: { value: new Vector2() },
  /** Centre et rayon de la loupe, en pixels de dessin. */
  uLens: { value: new Vector3() },
  uSize: { value: new Vector2(1, 1) },
  /** Pixels de dessin par pixel CSS. */
  uDensity: { value: 1 },
};

/** Bleu du plan, le même que `--blue` dans global.css. */
const BLUE = "vec3(0.118, 0.161, 1.0)";

const REVEAL = /* glsl */ `
uniform vec2 uSweep;
uniform vec3 uLens;
uniform float uDensity;
/** Distance au bord de la zone réelle : positive à l'intérieur. */
float reveal() {
  float x = gl_FragCoord.x + gl_FragCoord.y * 0.22;
  float swept = min(uSweep.y - x, x - uSweep.x);
  return max(swept, uLens.z - distance(gl_FragCoord.xy, uLens.xy));
}
/** Choisit entre plan et réel, avec un trait blanc à la frontière. */
vec3 choose(vec3 plan, vec3 real) {
  float d = reveal() / uDensity;
  float edge = 1.0 - smoothstep(0.8, 1.6, abs(d));
  return mix(mix(plan, real, smoothstep(-0.5, 0.5, d)), vec3(1.0), edge);
}
`;

/** Matière réaliste, remplacée par un aplat bleu sur le plan. */
export function solid(parameters: MeshPhysicalMaterialParameters): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({ side: DoubleSide, ...parameters });
  // Laisse passer les traits posés sur la surface.
  Object.assign(material, { polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${REVEAL}`)
      .replace(
        "#include <dithering_fragment>",
        /* glsl */ `#include <dithering_fragment>
        float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        gl_FragColor.rgb = choose(${BLUE} + vec3(0.16, 0.15, 0.0) * (0.25 + rim), gl_FragColor.rgb);`,
      );
  };
  return material;
}

interface ScreenOptions {
  /** Le contenu est clair sur fond sombre, et non l'inverse. */
  dark?: boolean;
  /** Couleur du fond, pour une image transparente. */
  paper?: string;
  transparent?: boolean;
}

/** Couleur telle qu'affichée, sans conversion pour l'éclairage. */
const displayColor = (color: string) =>
  new Color().setStyle(color, SRGBColorSpace).convertLinearToSRGB();

/** Écran allumé : l'image telle quelle. Sur le plan, seule son encre reste, en blanc. */
export function screen(image: Texture | null, options: ScreenOptions = {}): ShaderMaterial {
  const { dark = false, paper = "#ffffff", transparent = false } = options;
  return new ShaderMaterial({
    transparent,
    depthWrite: !transparent,
    uniforms: {
      ...shared,
      uImage: { value: image },
      uHasImage: { value: image ? 1 : 0 },
      uDark: { value: dark ? 1 : 0 },
      uAlpha: { value: transparent ? 1 : 0 },
      uPaper: { value: displayColor(paper) },
      uLight: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${REVEAL}
      uniform sampler2D uImage;
      uniform float uHasImage, uDark, uAlpha, uLight;
      uniform vec3 uPaper;
      varying vec2 vUv;
      void main() {
        vec4 texel = uHasImage > 0.5 ? texture2D(uImage, vUv) : vec4(0.0);
        float opaque = mix(1.0, texel.a, uAlpha);
        vec3 real = mix(uPaper, texel.rgb, texel.a);
        float ink = dot(texel.rgb, vec3(0.3, 0.59, 0.11));
        ink = mix(1.0 - ink, ink, uDark) * texel.a;
        vec3 plan = ${BLUE} + vec3(0.06, 0.06, 0.0) + vec3(0.8, 0.78, 0.0) * ink * 0.62;
        gl_FragColor = vec4(choose(plan, mix(vec3(0.012), real, uLight)), opaque);
      }`,
  });
}

/** Change la couleur de fond d'un écran. */
export function setPaper(material: ShaderMaterial, color: string): void {
  const uniform = material.uniforms["uPaper"];
  if (uniform) uniform.value = displayColor(color);
}

/** Traits du plan. Ils disparaissent dans la zone réelle. */
export function stroke(): LineMaterial {
  const material = new LineMaterial({ color: "#ffffff", linewidth: 1.25 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${REVEAL}\nvoid main() {\nif (reveal() > 0.0) discard;`)
      .replace("#include <tonemapping_fragment>", "");
  };
  return material;
}

/** Fond plein écran : papier quadrillé d'un côté, studio noir de l'autre. */
export function backdrop(focus: Vector2): ShaderMaterial {
  return new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { ...shared, uFocus: { value: focus } },
    vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${REVEAL}
      uniform vec2 uSize, uFocus;
      float rule(vec2 p, float size) {
        vec2 cell = abs(mod(p + size * 0.5, size) - size * 0.5);
        return 1.0 - smoothstep(0.35, 0.9, min(cell.x, cell.y));
      }
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 p = gl_FragCoord.xy / uDensity;
        vec3 plan = ${BLUE} + vec3(0.88, 0.84, 0.0) * (rule(p, 96.0) * 0.15 + rule(p, 24.0) * 0.045);
        vec2 away = (gl_FragCoord.xy / uSize - uFocus) * vec2(uSize.x / uSize.y, 1.0);
        float glow = exp(-dot(away, away) * 2.6);
        vec3 real = vec3(0.028, 0.029, 0.036) + vec3(0.085, 0.088, 0.108) * glow;
        // Un grain léger évite les bandes dans le dégradé.
        real += (grain(gl_FragCoord.xy) - 0.5) / 200.0;
        gl_FragColor = vec4(choose(plan, real), 1.0);
      }`,
  });
}
