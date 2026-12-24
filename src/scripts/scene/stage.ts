import {
  BackSide,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  TextureLoader,
  Vector2,
  WebGLRenderer,
} from "three";
import type { Object3D, Texture } from "three";
import { FINISHES } from "../../lib/finishes";
import type { Finish } from "../../lib/finishes";
import { poseAt } from "../../lib/scene";
import type { Sweep } from "../../lib/scene";
import { backdrop, shared, stroke } from "./materials";
import { createPhone, createShop, createSite } from "./objects";
import { fitScale, tracksFor } from "./tracks";
import type { ModelName } from "./tracks";

const FILES = import.meta.glob<string>("../../assets/scene/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

const FIELD_OF_VIEW = 26;
/** Demi-hauteur visible au niveau des objets. */
const HALF_HEIGHT = 1.5;

/** Centre du halo du studio, derrière l'objet présenté. */
const FOCUS = { upright: new Vector2(0.5, 0.68), wide: new Vector2(0.7, 0.54) };

export interface Frame {
  time: number;
  /** Secondes écoulées, pour le léger flottement des objets. */
  clock: number;
  sweep: Sweep;
  /** Loupe, en pixels CSS depuis le coin haut gauche. */
  lens: { x: number; y: number; radius: number };
  /** Pointeur, de -1 à 1. */
  look: { x: number; y: number };
}

export interface Stage {
  resize: (width: number, height: number, density: number) => void;
  draw: (frame: Frame) => void;
  paint: (finish: Finish) => void;
}

/** Studio photo miniature : ce sont ses panneaux lumineux que les matières reflètent. */
function studio(): Scene {
  const scene = new Scene();
  const room = new Mesh(
    new BoxGeometry(20, 14, 20),
    new MeshBasicMaterial({ color: "#1d1f26", side: BackSide }),
  );
  scene.add(room);
  const panel = (width: number, height: number, power: number, at: [number, number, number]) => {
    const material = new MeshBasicMaterial();
    material.color.setScalar(power);
    const light = new Mesh(new PlaneGeometry(width, height), material);
    light.position.set(...at);
    light.lookAt(0, 0, 0);
    scene.add(light);
  };
  panel(9, 4, 9, [-4, 6, 4]);
  panel(3, 9, 7, [9, 1, 3]);
  panel(2, 9, 10, [-9, 1, -4]);
  panel(8, 2, 2.5, [3, -5, 7]);
  panel(5, 5, 1.6, [0, 1, 9.5]);
  return scene;
}

async function loadTextures(anisotropy: number): Promise<Record<string, Texture>> {
  const loader = new TextureLoader();
  const loaded = await Promise.all(
    Object.entries(FILES).map(async ([path, url]) => {
      const texture = await loader.loadAsync(url);
      texture.anisotropy = anisotropy;
      const name = path.split("/").pop()?.replace(".webp", "") ?? "";
      return [name, texture] as const;
    }),
  );
  return Object.fromEntries(loaded);
}

export async function createStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = NeutralToneMapping;

  const textures = await loadTextures(Math.min(renderer.capabilities.getMaxAnisotropy(), 8));
  const scene = new Scene();
  const generator = new PMREMGenerator(renderer);
  scene.environment = generator.fromScene(studio(), 0.02).texture;
  generator.dispose();

  const distance = HALF_HEIGHT / Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 40);
  camera.position.z = distance;

  const focus = new Vector2();
  const background = backdrop(focus);
  const paper = new Mesh(new PlaneGeometry(2, 2), background);
  paper.frustumCulled = false;
  paper.renderOrder = -10;
  scene.add(paper);

  const lines = stroke();
  const shop = createShop(textures, lines);
  const models = {
    vitrine: createSite(textures, lines),
    ecommerce: shop,
    mobile: createPhone(textures, lines),
  };
  const names = Object.keys(models) as ModelName[];
  const world = new Group();
  world.add(...names.map((name) => models[name].root));
  scene.add(world);
  shop.paint(FINISHES[0]);

  let size = { width: 1, height: 1, density: 1 };
  let tracks = tracksFor(false);

  const place = (root: Object3D, name: ModelName, index: number, { time, clock }: Frame) => {
    const pose = poseAt(tracks[name], time);
    const aspect = size.width / size.height;
    const float = Math.sin(clock * 0.7 + index * 2.1);
    root.position.set(pose.x * HALF_HEIGHT * aspect, pose.y * HALF_HEIGHT + float * 0.022, pose.z);
    root.rotation.set(
      pose.rx + float * 0.012,
      pose.ry + Math.cos(clock * 0.5 + index) * 0.02,
      pose.rz,
    );
    root.scale.setScalar(pose.scale * fitScale(aspect));
    root.visible = Math.abs(pose.y) < 2.2 && Math.abs(pose.x) < 2;
    if (root.visible) models[name].build(pose.built);
    return pose;
  };

  return {
    resize(width, height, density) {
      size = { width, height, density };
      tracks = tracksFor(width <= height);
      renderer.setPixelRatio(density);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      shared.uDensity.value = density;
      shared.uSize.value.set(width * density, height * density);
      focus.copy(FOCUS[width <= height ? "upright" : "wide"]);
    },
    draw(frame) {
      const { sweep, lens, look } = frame;
      const { width, height, density } = size;
      names.forEach((name, index) => place(models[name].root, name, index, frame));
      world.rotation.set(look.y * 0.05, look.x * 0.07, 0);

      // Le balayage est incliné : il part un peu avant l'écran et finit un peu après.
      const slant = height * 0.22;
      const edge = (at: number) => (at * (width + slant + 8) - 4) * density;
      // Zone fermée : hors de l'écran, sans trait visible.
      const closed = sweep.to <= sweep.from;
      shared.uSweep.value.set(
        closed ? -1e5 : sweep.from <= 0 ? -1e5 : edge(sweep.from),
        closed ? -2e5 : sweep.to >= 1 ? 1e5 : edge(sweep.to),
      );
      shared.uLens.value.set(
        lens.x * density,
        (height - lens.y) * density,
        lens.radius <= 1 ? -1e5 : lens.radius * density,
      );
      renderer.render(scene, camera);
    },
    paint: shop.paint,
  };
}
