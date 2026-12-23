/** Nombre d'images de chaque séquence, numérotées à partir de 0. */
export const FRAME_COUNT = 73;

/** Avancement d'une séquence, de 0 à 1, pendant que sa section traverse l'écran. */
export function sceneProgress(top: number, height: number, viewport: number): number {
  const travel = height - viewport;
  return travel <= 0 ? 0 : Math.min(Math.max(-top / travel, 0), 1);
}

/** Rapproche `current` de `target` à vitesse constante quelle que soit la fréquence d'écran. */
export function follow(current: number, target: number, seconds: number): number {
  const next = target + (current - target) * Math.exp(-seconds * 9);
  return Math.abs(target - next) < 0.0005 ? target : next;
}

/**
 * Ordre de chargement : les images clés d'abord, puis les intermédiaires.
 * La séquence est utilisable dès les premières images reçues.
 */
export function loadOrder(count: number, step = 1): number[] {
  const order: number[] = [];
  const seen = new Set<number>();
  const add = (index: number) => {
    if (!seen.has(index)) order.push(index);
    seen.add(index);
  };
  add(0);
  add(count - 1);
  for (let gap = 16; gap >= step; gap /= 2) {
    for (let index = 0; index < count; index += gap) add(index);
  }
  return order;
}

/** L'image déjà chargée la plus proche de celle demandée. */
export function nearestLoaded(wanted: number, loaded: (index: number) => boolean, count: number) {
  for (let distance = 0; distance < count; distance += 1) {
    if (loaded(wanted - distance)) return wanted - distance;
    if (loaded(wanted + distance)) return wanted + distance;
  }
  return null;
}

/** Recadrage qui remplit la zone en gardant le sujet (`focus`, de 0 à 1) à la position `place`. */
export function coverCrop(
  image: { width: number; height: number },
  area: { width: number; height: number },
  focus: number,
  place: number,
) {
  const scale = Math.max(area.width / image.width, area.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  const left = area.width * place - width * focus;
  return {
    x: Math.min(0, Math.max(area.width - width, left)),
    y: (area.height - height) / 2,
    width,
    height,
  };
}
