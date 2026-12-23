import type { Tile } from "../../lib/shapes";

export interface Point {
  x: number;
  y: number;
}
export interface Stage {
  width: number;
  height: number;
}

/** Sous cette largeur, la matière passe au-dessus du texte au lieu d'être à côté. */
const NARROW = 800;
export const isNarrow = ({ width }: Stage): boolean => width < NARROW;

/**
 * Passage d'une forme à l'autre : chaque forme reste stable autour de sa
 * section, la transformation se joue entre deux sections.
 */
export function phase(progress: number, count: number): { from: number; to: number; mix: number } {
  const bounded = Math.min(Math.max(progress, 0), count - 1);
  const from = Math.floor(bounded);
  const t = Math.min(Math.max((bounded - from - 0.25) / 0.5, 0), 1);
  return { from, to: Math.min(from + 1, count - 1), mix: t * t * (3 - 2 * t) };
}

export function lerpTile(a: Tile, b: Tile, t: number): Tile {
  const at = (i: 0 | 1 | 2 | 3 | 4) => a[i] + (b[i] - a[i]) * t;
  return [at(0), at(1), at(2), at(3), at(4)];
}

/** Place une forme (repère unité) dans la scène, en pixels. */
export function place(tile: Tile, stage: Stage): Tile {
  const { width, height } = stage;
  const narrow = isNarrow(stage);
  const scale = narrow
    ? Math.min(width * 0.4, height * 0.21)
    : Math.min(width * 0.23, height * 0.37);
  const x = narrow ? width / 2 : width * 0.72;
  const y = height * (narrow ? 0.29 : 0.5);
  return [
    x + tile[0] * scale,
    y + tile[1] * scale,
    tile[2] * scale,
    tile[3] * scale,
    tile[4] * scale,
  ];
}

/** Gouttes de l'accueil : elles dérivent lentement et s'écartent du pointeur. */
export function drop(index: number, time: number, stage: Stage, pointer: Point | null): Tile {
  const narrow = isNarrow(stage);
  const unit = narrow ? Math.min(stage.width, stage.height * 0.46) : stage.height;
  const angle = index * 2.4 + time * (0.1 + index * 0.012);
  const spread = unit * (0.1 + 0.045 * index);
  const radius = unit * (0.15 - 0.016 * index);
  let x = stage.width * (narrow ? 0.55 : 0.73) + Math.cos(angle) * spread;
  let y = stage.height * (narrow ? 0.2 : 0.47) + Math.sin(angle * 1.3) * spread * 0.9;
  if (pointer) {
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    const distance = Math.hypot(dx, dy) || 1;
    const push = Math.max(0, 1 - distance / (unit * 0.45)) * unit * 0.12;
    x += (dx / distance) * push;
    y += (dy / distance) * push;
  }
  return [x, y, radius, radius, radius];
}
