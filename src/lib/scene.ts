/*
 * Calculs de la scène 3D, sans dépendre du navigateur.
 *
 * Le temps `t` suit le défilement : 0 au début de l'accueil, 1 quand la première offre arrive en
 * haut de l'écran, 2 pour la deuxième, 3 pour la troisième, 4 à la fin.
 */

/** Position d'un objet. x et y sont des fractions de la demi-largeur et de la demi-hauteur visibles. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Rotations en radians. */
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  /** 0 : pièces écartées. 1 : objet assemblé (et téléphone ouvert). */
  built: number;
}

export type Track = readonly (readonly [time: number, pose: Pose])[];

export function clamp(value: number, low = 0, high = 1): number {
  return Math.min(Math.max(value, low), high);
}

/** Passe de 0 à 1 entre `start` et `end`, avec un départ et une arrivée en douceur. */
export function ease(value: number, start = 0, end = 1): number {
  const x = clamp((value - start) / (end - start));
  return x * x * (3 - 2 * x);
}

export function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** Temps de la scène, d'après la position des sections par rapport au haut de l'écran. */
export function sceneTime(sections: readonly { top: number; height: number }[]): number {
  let time = 0;
  sections.forEach(({ top, height }, index) => {
    if (top <= 0 && height > 0) time = index + clamp(-top / height);
  });
  return time;
}

/** Rapproche `current` de `target` au même rythme quelle que soit la fréquence de l'écran. */
export function follow(current: number, target: number, seconds: number, speed = 9): number {
  const next = target + (current - target) * Math.exp(-seconds * speed);
  return Math.abs(target - next) < 0.0002 ? target : next;
}

/** Pose d'un objet à l'instant `time`, en douceur entre deux étapes. */
export function poseAt(track: Track, time: number): Pose {
  const next = track.findIndex(([at]) => at > time);
  const after = track[next === -1 ? track.length - 1 : next];
  const before = track[next === -1 ? track.length - 1 : Math.max(next - 1, 0)];
  if (!before || !after) throw new Error("Une piste contient au moins une étape");
  const [start, from] = before;
  const [end, to] = after;
  const amount = start === end ? 0 : ease(time, start, end);
  const pose = { ...from };
  for (const key of Object.keys(pose) as (keyof Pose)[]) {
    pose[key] = mix(from[key], to[key], amount);
  }
  return pose;
}

/** Zone rendue réelle par le balayage, en fraction de la largeur ; le reste est un plan. */
export interface Sweep {
  from: number;
  to: number;
}

/** Une offre devient réelle de gauche à droite, puis redevient un plan dans le même sens. */
export function sweepAt(time: number): Sweep {
  const offer = Math.min(Math.floor(time), 3);
  if (offer < 1) return { from: 0, to: 0 };
  const local = time - offer;
  // La dernière offre reste réelle jusqu'à la fin.
  return { from: offer >= 3 ? 0 : ease(local, 0.6, 0.82), to: ease(local, 0.06, 0.3) };
}

/** Densité de dessin : celle de l'écran, réduite si l'appareil ne suit pas. */
export function nextDensity(density: number, frameMs: number, screen: number): number {
  const most = Math.min(screen, 2);
  if (frameMs > 24) return Math.max(density * 0.8, Math.min(most, 0.75));
  if (frameMs < 12) return Math.min(density * 1.1, most);
  return Math.min(density, most);
}
