import type { Motif } from "./catalogue";

/** Tuile arrondie : centre, demi-largeur, demi-hauteur, rayon. Repère : 2 de large, y vers le bas. */
export type Tile = readonly [x: number, y: number, w: number, h: number, r: number];

export const TILE_COUNT = 7;

/**
 * Les trois offres sont dessinées avec les sept mêmes tuiles. Le visuel animé
 * de l'accueil et les illustrations fixes partagent ces mesures.
 */
export const SHAPES: Readonly<Record<Motif, readonly Tile[]>> = {
  vitrine: [
    [-0.13, -0.64, 0.87, 0.07, 0.07],
    [0.91, -0.64, 0.09, 0.07, 0.07],
    [-0.31, -0.13, 0.69, 0.36, 0.1],
    [0.73, -0.13, 0.27, 0.36, 0.1],
    [-0.69, 0.49, 0.31, 0.18, 0.08],
    [0, 0.49, 0.3, 0.18, 0.08],
    [0.69, 0.49, 0.31, 0.18, 0.08],
  ],
  ecommerce: [
    [-0.57, -0.39, 0.25, 0.32, 0.09],
    [0, -0.39, 0.25, 0.32, 0.09],
    [0.57, -0.39, 0.25, 0.32, 0.09],
    [-0.57, 0.32, 0.25, 0.32, 0.09],
    [0, 0.32, 0.25, 0.32, 0.09],
    [0.57, 0.15, 0.25, 0.15, 0.09],
    [0.57, 0.5, 0.25, 0.14, 0.14],
  ],
  mobile: [
    [0, -0.86, 0.15, 0.045, 0.045],
    [0, -0.47, 0.42, 0.28, 0.12],
    [-0.22, 0.03, 0.2, 0.16, 0.08],
    [0.22, 0.03, 0.2, 0.16, 0.08],
    [0, 0.38, 0.42, 0.13, 0.08],
    [-0.12, 0.7, 0.3, 0.12, 0.12],
    [0.31, 0.7, 0.11, 0.12, 0.11],
  ],
};
