import type { Motif } from "./catalogue";

/** Séquence de chaque offre. `tone` est la classe de fond, de la même couleur que les images. */
export const SCENES = {
  vitrine: { name: "ordinateur", tone: "gris" },
  ecommerce: { name: "casque", tone: "blanc" },
  mobile: { name: "duo", tone: "noir" },
} as const satisfies Record<Motif, { name: string; tone: string }>;

/**
 * Les trois versions de chaque séquence, dans `public/film/<scène>/<dossier>`. Les images sont
 * numérotées à partir de 000. La version `mobile` est carrée, centrée sur le sujet.
 */
export const VERSIONS = {
  mobile: { count: 73, width: 1080, height: 1080 },
  moyen: { count: 145, width: 1600, height: 900 },
  grand: { count: 145, width: 2560, height: 1440 },
} as const;
export type VersionName = keyof typeof VERSIONS;

interface Size {
  width: number;
  height: number;
}

/** La plus légère des versions larges qui reste nette sur une zone donnée, en pixels réels. */
export function pickVersion(area: Size, density: number, narrow: boolean): VersionName {
  if (narrow) return "mobile";
  const { width, height } = VERSIONS.moyen;
  const scale = Math.max(area.width / width, area.height / height) * density;
  return scale <= 1.1 ? "moyen" : "grand";
}

/** Taille du canvas : jamais plus de pixels que l'image n'en contient, pour dessiner vite. */
export function canvasSize(area: Size, density: number, image: Size): Size {
  const sharpest = Math.min(image.width / area.width, image.height / area.height);
  const ratio = Math.min(density, sharpest);
  return { width: Math.round(area.width * ratio), height: Math.round(area.height * ratio) };
}

/** Chemin d'une image. */
export function framePath(scene: string, version: VersionName, index: number): string {
  return `/film/${scene}/${version}/${String(index).padStart(3, "0")}.webp`;
}

/** Avancement d'une séquence, de 0 à 1, pendant que sa section traverse l'écran. */
export function sceneProgress(top: number, height: number, viewport: number): number {
  const travel = height - viewport;
  return travel <= 0 ? 0 : Math.min(Math.max(-top / travel, 0), 1);
}

/** Rapproche `current` de `target` à vitesse constante quelle que soit la fréquence d'écran. */
export function follow(current: number, target: number, seconds: number): number {
  const next = target + (current - target) * Math.exp(-seconds * 12);
  return Math.abs(target - next) < 0.0005 ? target : next;
}

/**
 * Ordre de téléchargement : les images clés d'abord, puis les intermédiaires.
 * La séquence est utilisable dès les premières images reçues.
 */
export function loadOrder(count: number): number[] {
  const order = new Set([0, count - 1]);
  for (let gap = 16; gap >= 1; gap /= 2) {
    for (let index = 0; index < count; index += gap) order.add(index);
  }
  return [...order];
}

/** Images à garder décodées, par priorité : celle demandée, puis surtout les suivantes. */
export function decodeWindow(wanted: number, direction: 1 | -1, count: number): number[] {
  const window = [wanted];
  for (let distance = 1; distance <= 8; distance += 1) {
    window.push(wanted + distance * direction);
    if (distance <= 3) window.push(wanted - distance * direction);
  }
  return window.filter((index) => index >= 0 && index < count);
}

/** L'image déjà chargée la plus proche de celle demandée. */
export function nearestLoaded(wanted: number, loaded: (index: number) => boolean, count: number) {
  for (let distance = 0; distance < count; distance += 1) {
    if (loaded(wanted - distance)) return wanted - distance;
    if (loaded(wanted + distance)) return wanted + distance;
  }
  return null;
}

/** Recadrage centré qui remplit la zone. */
export function coverCrop(image: Size, area: Size) {
  const scale = Math.max(area.width / image.width, area.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: (area.width - width) / 2, y: (area.height - height) / 2, width, height };
}
