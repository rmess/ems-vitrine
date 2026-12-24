import type { Pose, Track } from "../../lib/scene";

export type ModelName = "vitrine" | "ecommerce" | "mobile";

const pose = (values: Partial<Pose>): Pose => ({
  x: 0,
  y: 0,
  z: 0,
  rx: 0,
  ry: 0,
  rz: 0,
  scale: 1,
  built: 1,
  ...values,
});

/** Trajet de chaque objet : groupé sur l'accueil, puis seul en scène à son tour. */
export function tracksFor(upright: boolean): Record<ModelName, Track> {
  // Place de l'objet présenté : à droite du texte, ou au-dessus sur un écran vertical.
  const focus = upright ? { x: 0, y: 0.36 } : { x: 0.38, y: 0.06 };
  const home = upright
    ? {
        vitrine: pose({ x: 0.1, y: 0.58, z: -0.9, rx: 0.18, ry: -0.5, rz: 0.1, built: 0.25 }),
        ecommerce: pose({ x: -0.5, y: 0.14, z: 0.3, rx: 0.2, ry: 0.6, rz: -0.12, scale: 0.8 }),
        mobile: pose({ x: 0.55, y: 0.1, z: 0.4, rx: 0.12, ry: -0.5, rz: -0.1, scale: 0.75 }),
      }
    : {
        vitrine: pose({ x: 0.2, y: 0.46, z: -1.4, rx: 0.16, ry: -0.5, rz: 0.08, built: 0.3 }),
        ecommerce: pose({ x: 0.74, y: 0.36, z: 0, rx: 0.2, ry: -0.6, rz: 0.14, scale: 0.86 }),
        mobile: pose({ x: 0.45, y: 0, z: 0.6, rx: 0.1, ry: 0.45, rz: -0.12, scale: 0.6 }),
      };
  const seen = pose({ ...focus, rx: 0.05, ry: -0.42 });
  return {
    vitrine: [
      [0.05, home.vitrine],
      [0.75, { ...seen, ry: -0.75, rx: 0.16, built: 0 }],
      [1.12, { ...seen, ry: -0.6, built: 1 }],
      [1.62, { ...seen, ry: -0.2 }],
      [2, { ...seen, x: focus.x, y: 2.6, ry: 0.4, rx: 0.3 }],
    ],
    ecommerce: [
      [0.05, home.ecommerce],
      [0.7, { ...home.ecommerce, x: 2.4, y: 0.7 }],
      [1.6, pose({ ...focus, y: -2.8, rx: 0.4, ry: -1.2, built: 0 })],
      [1.96, pose({ ...focus, rx: 0.12, ry: -0.75, built: 0 })],
      [2.16, pose({ ...focus, rx: 0.08, ry: -0.5 })],
      [2.62, pose({ ...focus, rx: 0.04, ry: 0.3 })],
      [3, pose({ ...focus, y: 2.8, rx: 0.3, ry: 0.9 })],
    ],
    mobile: [
      [0.05, home.mobile],
      [0.7, { ...home.mobile, x: 2.1, y: 0.5 }],
      [2.62, pose({ ...focus, y: -2.8, rx: 0.3, ry: 0.9, built: 0 })],
      [2.95, pose({ ...focus, rx: 0.06, ry: 0.62, built: 0 })],
      [3.16, pose({ ...focus, rx: 0.05, ry: 0.5, built: 0 })],
      [3.52, pose({ ...focus, rx: 0.03, ry: -0.24 })],
      [4, pose({ ...focus, rx: 0.03, ry: -0.34 })],
    ],
  };
}

/** Taille commune des objets, pour qu'ils tiennent dans la place prévue. */
export function fitScale(aspect: number): number {
  return aspect < 1 ? Math.min(aspect * 1.12, 0.95) : Math.min(Math.max(aspect / 1.55, 0.72), 1.12);
}
