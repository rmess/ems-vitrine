import { Group, Mesh } from "three";
import type { Material, MeshPhysicalMaterial, ShaderMaterial, Texture } from "three";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import layers from "../../assets/scene/site.json";
import { ease, mix } from "../../lib/scene";
import type { Finish } from "../../lib/finishes";
import { screen, setPaper, solid } from "./materials";
import { cushion, hinge, projectTexture, rod, slab, strap } from "./shapes";
import type { Shape } from "./shapes";

export interface Model {
  root: Group;
  /** 0 : pièces écartées. 1 : objet assemblé. */
  build: (amount: number) => void;
}

/** Une pièce : sa surface, et ses traits sur le plan. */
function part(shape: Shape, material: Material, lines: LineMaterial, parent: Group): Mesh {
  const mesh = new Mesh(shape.surface, material);
  const strokes = new LineSegments2(new LineSegmentsGeometry().setPositions(shape.lines), lines);
  strokes.renderOrder = 5;
  mesh.add(strokes);
  parent.add(mesh);
  return mesh;
}

function group(parent: Group, x = 0, y = 0, z = 0): Group {
  const child = new Group();
  child.position.set(x, y, z);
  parent.add(child);
  return child;
}

const PAGE = { width: 1600, height: 1060, scale: 2.5 / 1600 };

/** Une page web dont les éléments flottent, puis se posent à leur place. */
export function createSite(textures: Record<string, Texture>, lines: LineMaterial): Model {
  const root = new Group();
  const { width, height, scale } = PAGE;
  const sheet = slab(width * scale, height * scale, 0.05, 0.045, 0.012);
  part(sheet, solid({ color: "#d8d9dd", metalness: 1, roughness: 0.28 }), lines, root);
  const face = slab(width * scale - 0.02, height * scale - 0.02, 0.004, 0.036, 0.001);
  part(face, screen(null, { paper: "#ff4d1f" }), lines, root).position.z = 0.027;

  // L'image au fond, puis le texte de plus en plus près.
  const order = ["image", "titre", "menu", "texte", "bouton"];
  const pieces = layers.map((layer) => {
    const w = layer.width * scale;
    const h = layer.height * scale;
    const shape = slab(w, h, 0.002, 0.012, 0.0005);
    projectTexture(shape.surface, w, h);
    const picture = layer.name === "image";
    const texture = textures[`site-${layer.name}`] ?? null;
    const mesh = part(shape, screen(texture, { transparent: true, dark: picture }), lines, root);
    mesh.position.x = (layer.x + layer.width / 2 - width / 2) * scale;
    mesh.position.y = (height / 2 - layer.y - layer.height / 2) * scale;
    const level = order.indexOf(layer.name);
    mesh.renderOrder = level + 1;
    return { mesh, level };
  });
  return {
    root,
    build(amount) {
      for (const { mesh, level } of pieces) {
        // Chaque élément se pose après le précédent.
        const landed = ease(amount, level * 0.1, 0.6 + level * 0.1);
        mesh.position.z = 0.034 + level * 0.004 + (1 - landed) * (0.34 + level * 0.3);
      }
    },
  };
}

export interface Shop extends Model {
  paint: (finish: Finish) => void;
}

/** Un casque devant la page de sa boutique. */
export function createShop(textures: Record<string, Texture>, lines: LineMaterial): Shop {
  const root = new Group();
  const { width, height, scale } = PAGE;
  const page = group(root, 0, 0, -0.75);
  const sheet = slab(width * scale, height * scale, 0.05, 0.045, 0.012);
  part(sheet, solid({ color: "#d8d9dd", metalness: 1, roughness: 0.28 }), lines, page);
  const face = slab(width * scale - 0.02, height * scale - 0.02, 0.004, 0.036, 0.001);
  projectTexture(face.surface, width * scale, height * scale);
  const paper = screen(textures["boutique"] ?? null);
  part(face, paper, lines, page).position.z = 0.027;

  const shell = solid({ roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const fabric = solid({ roughness: 0.95, sheen: 0.6, sheenRoughness: 0.6 });
  const steel = solid({ color: "#d9dade", metalness: 1, roughness: 0.18 });
  const mesh = solid({ color: "#111114", roughness: 1 });

  const phones = group(root, 0, -0.46, 0.18);
  phones.scale.setScalar(0.82);
  const band = group(phones);
  part(strap(0.8, 0.68, -8, 188, 0.3, 0.075), shell, lines, band).position.y = 0.86;
  part(strap(0.744, 0.629, 26, 154, 0.25, 0.07), fabric, lines, band).position.y = 0.86;
  const cups = ([-1, 1] as const).map((side) => {
    const cup = group(phones, side * 0.66);
    // +z de l'écouteur regarde vers l'extérieur du casque.
    cup.rotation.y = (side * Math.PI) / 2;
    const cover = group(cup);
    part(slab(0.8, 1.02, 0.27, 0.36, 0.1, true), shell, lines, cover).position.z = 0.1;
    part(slab(0.52, 0.74, 0.02, 0.25, 0.008), shell, lines, cover).position.z = 0.238;
    const ring = part(slab(0.74, 0.96, 0.05, 0.34, 0.02), steel, lines, cup);
    const pad = group(cup);
    part(cushion(0.5, 0.7, 0.25, 0.115), fabric, lines, pad).position.z = -0.13;
    part(slab(0.52, 0.74, 0.02, 0.25, 0.004), mesh, lines, pad).position.z = -0.08;
    const [from, to] = side === 1 ? [-36, 0] : [180, 216];
    const stem = part(rod(0.8, 0.68, from, to, 0.026), steel, lines, phones);
    stem.position.y = 0.86;
    return { side, cup, cover, ring, pad, stem };
  });

  return {
    root,
    build(amount) {
      const apart = 1 - ease(amount, 0, 0.85);
      band.position.y = apart * 0.62;
      for (const { side, cup, cover, ring, pad, stem } of cups) {
        cup.position.x = side * (0.66 + apart * 0.42);
        cover.position.z = apart * 0.5;
        ring.position.z = -0.045 + apart * 0.14;
        pad.position.z = -apart * 0.34;
        stem.position.y = 0.86 + apart * 0.3;
      }
    },
    paint(finish) {
      const set = (material: MeshPhysicalMaterial, color: string) => material.color.set(color);
      set(shell, finish.shell);
      set(fabric, finish.fabric);
      fabric.sheenColor.set(finish.shell);
      setPaper(paper, finish.page);
    },
  };
}

/** Moitié de téléphone : largeur, hauteur, épaisseur. */
const HALF = { width: 1.646, height: 2.356, depth: 0.104 };

/** Un téléphone pliant qui s'ouvre comme un livre. */
export function createPhone(textures: Record<string, Texture>, lines: LineMaterial): Model {
  const root = new Group();
  const { width: w, height: h, depth: d } = HALF;
  const metal = solid({ color: "#c9cbd1", metalness: 1, roughness: 0.24 });
  const glass = solid({ color: "#050506", roughness: 0.08, clearcoat: 1 });
  const back = solid({ color: "#15161b", roughness: 0.35, clearcoat: 0.5 });
  const inside = screen(textures["app-dedans"] ?? null);
  const outside = screen(textures["app-dehors"] ?? null);
  const body = group(root);
  body.scale.setScalar(0.66);
  const right = group(body);
  const left = group(body);
  const spine = group(body);
  const [outer, inner, bezel] = [0.17, 0.015, 0.045];

  for (const [half, side] of [
    [right, 1],
    [left, -1],
  ] as const) {
    // Haut droite, haut gauche, bas gauche, bas droite.
    const corners = (less: number) => {
      const [far, near] = [Math.max(outer - less, 0.004), Math.max(inner - less, 0.002)];
      return side === 1 ? ([far, near, near, far] as const) : ([near, far, far, near] as const);
    };
    const x = (side * w) / 2;
    part(slab(w - 0.006, h, d, corners(0), 0.034), metal, lines, half).position.set(x, 0, -d / 2);
    const lip = slab(w - 0.02, h - 0.04, 0.004, corners(0.02), 0.001);
    part(lip, glass, lines, half).position.set(x, 0, 0);
    const [sw, sh] = [w - bezel, h - 2 * bezel];
    const lit = slab(sw, sh, 0.001, corners(bezel), 0.0003);
    projectTexture(lit.surface, sw, sh, side === 1 ? 0.5 : 0, side === 1 ? 1 : 0.5);
    const display = new Mesh(lit.surface, inside);
    display.position.set((side * sw) / 2, 0, 0.0045);
    half.add(display);
    const rear = slab(w - 0.05, h - 0.05, 0.004, corners(0.02), 0.001);
    part(rear, side === 1 ? back : glass, lines, half).position.set(x, 0, -d - 0.001);
  }

  // Écran extérieur, au dos de la moitié gauche.
  const [cw, ch] = [w - 0.13, h - 0.11];
  const cover = slab(cw, ch, 0.001, [0.08, 0.12, 0.12, 0.08], 0.0003);
  projectTexture(cover.surface, cw, ch, 1, 0);
  const front = new Mesh(cover.surface, outside);
  front.position.set(-w / 2 - 0.005, 0, -d - 0.006);
  left.add(front);

  for (const y of [0.9, 0.48]) {
    const lens = group(right, w - 0.3, y, -d);
    part(slab(0.34, 0.34, 0.06, 0.1699, 0.012), metal, lines, lens);
    part(slab(0.28, 0.28, 0.064, 0.1399, 0.004), glass, lines, lens);
  }
  part(slab(0.02, 0.34, 0.05, 0.01, 0.006), metal, lines, right).position.set(w, 0.42, -d / 2);
  part(hinge(d, h - 0.06), metal, lines, spine);

  const light = (material: ShaderMaterial, amount: number) => {
    const uniform = material.uniforms["uLight"];
    if (uniform) uniform.value = amount;
  };
  return {
    root,
    build(amount) {
      const angle = mix(Math.PI, 0, amount);
      left.rotation.y = angle;
      spine.rotation.y = angle / 2;
      // Reste centré pendant l'ouverture.
      body.position.x = mix(-w / 2, 0, amount) * body.scale.x;
      light(inside, ease(amount, 0.12, 0.6));
      light(outside, 1 - ease(amount, 0.35, 0.6));
    },
  };
}
