/* Calculs du film d'ouverture, sans dépendre du navigateur. */

export function clamp(value: number, low = 0, high = 1): number {
  return Math.min(Math.max(value, low), high);
}

export function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** Passe de 0 à 1 entre `start` et `end`, avec un départ et une arrivée en douceur. */
export function ease(value: number, start = 0, end = 1): number {
  const x = clamp((value - start) / (end - start));
  return x * x * (3 - 2 * x);
}

/** Avancement d'une section haute, de 0 à 1, pendant qu'elle traverse l'écran. */
export function progress(top: number, height: number, viewport: number): number {
  const travel = height - viewport;
  return travel <= 0 ? 0 : clamp(-top / travel);
}

/** Rapproche `current` de `target` au même rythme quelle que soit la fréquence de l'écran. */
export function follow(current: number, target: number, seconds: number, speed = 6): number {
  const next = target + (current - target) * Math.exp(-seconds * speed);
  return Math.abs(target - next) < 0.0001 ? target : next;
}

/** Densité de dessin : celle de l'écran, réduite si l'appareil ne suit pas. */
export function nextDensity(density: number, frameMs: number, screen: number): number {
  const most = Math.min(screen, 2);
  if (frameMs > 24) return Math.max(density * 0.8, Math.min(most, 0.75));
  if (frameMs < 12) return Math.min(density * 1.1, most);
  return Math.min(density, most);
}

export type Point = readonly [number, number, number];

/** Un plan du film : où est la caméra, ce qu'elle regarde, et l'état de la ville. */
export interface Shot {
  at: number;
  eye: Point;
  target: Point;
  /** Champ vertical, en degrés. */
  field: number;
  /** 0 : crépuscule. 1 : nuit. */
  night: number;
  /** Rayon, en mètres, de la zone passée en données autour de la boutique. */
  data: number;
  /** 1 : écran noir. */
  black: number;
}

export type View = Omit<Shot, "at">;

/** Courbe de Catmull-Rom : passe par les points sans à-coups. */
function curve(a: number, b: number, c: number, d: number, t: number): number {
  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t)
  );
}

/** Vue à l'instant `time`, entre deux plans. */
export function viewAt(shots: readonly Shot[], time: number): View {
  const found = shots.findIndex(({ at }) => at > time);
  const index = found === -1 ? shots.length - 1 : Math.max(found, 1);
  const shot = (i: number): Shot => {
    const value = shots[clamp(i, 0, shots.length - 1)];
    if (!value) throw new Error("Le film est vide");
    return value;
  };
  const [before, from, to, after] = [
    shot(index - 2),
    shot(index - 1),
    shot(index),
    shot(index + 1),
  ];
  const t = to.at === from.at ? 1 : clamp((time - from.at) / (to.at - from.at));
  const point = (key: "eye" | "target"): Point => {
    const axis = (i: 0 | 1 | 2) =>
      curve(before[key][i], from[key][i], to[key][i], after[key][i], t);
    return [axis(0), axis(1), axis(2)];
  };
  return {
    eye: point("eye"),
    target: point("target"),
    field: mix(from.field, to.field, ease(t)),
    night: mix(from.night, to.night, t),
    data: mix(from.data, to.data, t),
    black: mix(from.black, to.black, t),
  };
}

/**
 * Une phrase s'écrit lettre par lettre, reste, puis s'efface dans le même sens. Rend le nombre de
 * lettres écrites et effacées.
 */
export function typed(
  time: number,
  range: { from: number; to: number; stay?: boolean },
  letters: number,
): { written: number; erased: number } {
  const length = range.to - range.from;
  const written = clamp((time - range.from) / (length * 0.42));
  const erased = range.stay ? 0 : clamp((time - range.to + length * 0.2) / (length * 0.2));
  return { written: Math.round(written * letters), erased: Math.round(erased * letters) };
}
