import type { Shot } from "../../lib/timeline";

/** Milieu de la vitrine : la zone de données part de là. */
export const SHOP = [3, 1.6, 0] as const;

/** Film d'ouverture. Repère : x vers la droite de la rue, y vers le haut, z vers le spectateur. */
export function filmFor(upright: boolean): readonly Shot[] {
  const x = upright ? 3 : 5.4;
  return [
    { at: 0, eye: [x, 2.1, 62], target: [x, 3.4, 0], field: 27, night: 0, data: 0, black: 0 },
    {
      at: 0.14,
      eye: [x - 3, 3.2, 54],
      target: [x - 0.6, 3.2, 0],
      field: 27,
      night: 0,
      data: 0,
      black: 0,
    },
    { at: 0.32, eye: [-19, 15, 40], target: [3, 3, -3], field: 31, night: 0.12, data: 0, black: 0 },
    {
      at: 0.5,
      eye: [-31, 37, 45],
      target: [2, 0, -10],
      field: 34,
      night: 0.75,
      data: 16,
      black: 0,
    },
    { at: 0.66, eye: [-12, 46, 50], target: [3, 0, -8], field: 34, night: 1, data: 75, black: 0 },
    { at: 0.8, eye: [4, 14, 30], target: [2.4, 2.4, 0], field: 34, night: 1, data: 110, black: 0 },
    {
      at: 0.91,
      eye: [1.2, 1.9, 8.5],
      target: [0.9, 1.75, 0],
      field: 38,
      night: 1,
      data: 110,
      black: 0,
    },
    {
      at: 1,
      eye: [0.7, 1.75, 0.9],
      target: [0.7, 1.7, -6],
      field: 44,
      night: 1,
      data: 110,
      black: 1,
    },
  ];
}

/** Les quatre étapes d'un projet, vues sur la boutique. */
export const STEPS: readonly Shot[] = [
  { at: 0, eye: [-4.5, 1.9, 17], target: [2.4, 3.3, 0], field: 40, night: 0, data: 0, black: 0 },
  { at: 1, eye: [-2, 3.4, 18.5], target: [2.8, 3.3, 0], field: 38, night: 0.5, data: 60, black: 0 },
  { at: 2, eye: [8.5, 7.5, 18], target: [3, 2.9, 0], field: 38, night: 0.85, data: 7, black: 0 },
  { at: 3, eye: [2.2, 1.8, 13.5], target: [3, 2.6, 0], field: 40, night: 1, data: 0, black: 0 },
];
