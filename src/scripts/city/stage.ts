import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  TextureLoader,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import cityFile from "../../assets/city/ville.bin?url";
import duskFile from "../../assets/city/soir.webp?url";
import duskSmall from "../../assets/city/soir-petit.webp?url";
import nightFile from "../../assets/city/nuit.webp?url";
import nightSmall from "../../assets/city/nuit-petit.webp?url";
import type { View } from "../../lib/timeline";
import { fetchCity } from "./load";
import {
  cityMaterial,
  dustMaterial,
  glassMaterial,
  haloMaterial,
  lineMaterial,
  routeMaterial,
  shared,
  skyMaterial,
} from "./materials";
import { routeGeometry } from "./routes";

export interface Stage {
  resize: (width: number, height: number, density: number) => void;
  /** `look` : pointeur, de -1 à 1. */
  draw: (view: View, clock: number, look: { x: number; y: number }) => void;
}

/** Points répartis le long des traits. */
function dustGeometry(lines: BufferGeometry, every: number): BufferGeometry {
  const { array } = lines.getAttribute("position");
  const position: number[] = [];
  const seed: number[] = [];
  let left = 0;
  for (let i = 0; i < array.length; i += 6) {
    const at = (k: number) => array[i + k] ?? 0;
    const delta = [at(3) - at(0), at(4) - at(1), at(5) - at(2)] as const;
    const length = Math.hypot(...delta);
    left += length;
    while (left > every) {
      left -= every;
      const t = length === 0 ? 0 : 1 - Math.min(left / length, 1);
      position.push(at(0) + delta[0] * t, at(1) + delta[1] * t, at(2) + delta[2] * t);
      seed.push((position.length * 0.618) % 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("seed", new Float32BufferAttribute(seed, 1));
  return geometry;
}

function haloGeometry(lamps: Float32Array): BufferGeometry {
  const position: number[] = [];
  const power: number[] = [];
  for (let i = 0; i < lamps.length; i += 4) {
    position.push(lamps[i] ?? 0, (lamps[i + 1] ?? 0) + 0.25, lamps[i + 2] ?? 0);
    power.push(lamps[i + 3] ?? 0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("power", new Float32BufferAttribute(power, 1));
  return geometry;
}

export async function createStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.autoClear = false;
  const { maxTextureSize } = renderer.capabilities;
  // Les téléphones reçoivent des images quatre fois plus légères.
  const large = maxTextureSize >= 4096 && Math.min(screen.width, screen.height) > 600;

  const loader = new TextureLoader();
  const [city, dusk, night] = await Promise.all([
    fetchCity(cityFile),
    loader.loadAsync(large ? duskFile : duskSmall),
    loader.loadAsync(large ? nightFile : nightSmall),
  ]);
  for (const map of [dusk, night]) {
    map.flipY = false;
    // Sans réductions : les faces voisines dans l'image ne le sont pas dans la rue.
    map.generateMipmaps = false;
    map.minFilter = map.magFilter;
  }

  const mirror = new WebGLRenderTarget(16, 16);
  const facade = cityMaterial(dusk, night, mirror.texture);
  const heavens = new Mesh(new BoxGeometry(20, 20, 20), skyMaterial());
  heavens.renderOrder = -1;
  const glass = new Mesh(city.glass, glassMaterial());
  const halos = new Points(haloGeometry(city.lamps), haloMaterial());
  const extras = [
    glass,
    new LineSegments(city.lines, lineMaterial(true)),
    new LineSegments(city.lines, lineMaterial(false)),
    new Points(dustGeometry(city.lines, large ? 0.9 : 1.8), dustMaterial()),
    new Mesh(routeGeometry(), routeMaterial()),
  ];
  const scene = new Scene();
  scene.add(heavens, new Mesh(city.solid, facade), halos, ...extras);
  scene.traverse((object) => {
    object.frustumCulled = false;
  });

  const camera = new PerspectiveCamera(30, 1, 0.1, 400);
  const twin = new PerspectiveCamera(30, 1, 0.1, 400);
  // Sa position est calculée à la main, à partir de celle de la caméra.
  twin.matrixAutoUpdate = false;
  twin.matrixWorldAutoUpdate = false;
  const flip = new Matrix4().makeScale(1, -1, 1);
  const { uReflecting, uMirror } = facade.uniforms;
  /** Une image ne peut pas être lue pendant qu'on y dessine. */
  const reflect = (on: boolean) => {
    if (uReflecting) uReflecting.value = on ? 1 : 0;
    if (uMirror) uMirror.value = on ? null : mirror.texture;
  };

  return {
    resize(width, height, density) {
      renderer.setPixelRatio(density);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      mirror.setSize(Math.round((width * density) / 2), Math.round((height * density) / 2));
      shared.uSize.value.set(width * density, height * density);
      shared.uDensity.value = density;
    },
    draw(view, clock, look) {
      shared.uNight.value = view.night;
      shared.uData.value = view.data;
      shared.uBlack.value = view.black;
      shared.uClock.value = clock;

      const [x, y, z] = view.eye;
      // La souris déplace un peu la caméra, et une respiration lente la garde vivante.
      const reach = Math.hypot(x - view.target[0], y - view.target[1], z - view.target[2]);
      camera.position.set(
        x + (look.x * 0.022 + Math.sin(clock * 0.21) * 0.004) * reach,
        Math.max(y - look.y * 0.012 * reach, 0.4),
        z,
      );
      camera.fov = view.field;
      camera.lookAt(...view.target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      // Reflet du sol : la même rue, vue par une caméra sous la chaussée.
      reflect(true);
      for (const object of extras) object.visible = false;
      twin.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
      twin.matrixWorldInverse.copy(twin.matrixWorld).invert();
      twin.projectionMatrix.copy(camera.projectionMatrix);
      twin.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      renderer.setRenderTarget(mirror);
      renderer.clear();
      renderer.render(scene, twin);
      renderer.setRenderTarget(null);
      reflect(false);
      for (const object of extras) object.visible = view.data > 0 || object === glass;

      renderer.clear();
      renderer.render(scene, camera);
    },
  };
}
