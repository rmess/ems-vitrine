import { BufferGeometry, Float32BufferAttribute } from "three";

/** Trajets des commandes, de la boutique aux rues de la ville : suites de points au sol. */
const ROUTES: [number, number][][] = [
  [
    [4.5, 1],
    [4.5, 6.5],
    [35, 6.5],
    [35, -12],
  ],
  [
    [4.5, 1],
    [4.5, 7.2],
    [-35, 7.2],
    [-35, -29],
    [-18, -29],
  ],
  [
    [4.5, 1],
    [4.5, 7.9],
    [35.8, 7.9],
    [35.8, 34],
  ],
  [
    [4.5, 1],
    [4.5, 8.6],
    [-34.2, 8.6],
    [-34.2, 40],
  ],
  [
    [4.5, 1],
    [4.5, 5.8],
    [34.2, 5.8],
    [34.2, -28.4],
    [10, -28.4],
  ],
  [
    [4.5, 1],
    [4.5, 5.2],
    [-33.4, 5.2],
    [-33.4, -29.8],
    [-2, -29.8],
    [-2, -33],
  ],
  [
    [4.5, 1],
    [4.5, 8.2],
    [33.4, 8.2],
    [33.4, -44],
  ],
  [
    [4.5, 1],
    [4.5, 9.2],
    [-36, 9.2],
    [-36, -50],
  ],
];

/** Rubans plats le long des trajets, aux angles arrondis. */
export function routeGeometry(): BufferGeometry {
  const position: number[] = [];
  const way: number[] = [];
  const index: number[] = [];
  const width = 0.16;
  ROUTES.forEach((route, line) => {
    const path = round(route);
    let travelled = 0;
    path.forEach(([x, z], i) => {
      const [px, pz] = path[Math.max(i - 1, 0)] ?? [x, z];
      const [nx, nz] = path[Math.min(i + 1, path.length - 1)] ?? [x, z];
      travelled += Math.hypot(x - px, z - pz);
      const length = Math.hypot(nx - px, nz - pz) || 1;
      const side = [(-(nz - pz) / length) * width, ((nx - px) / length) * width] as const;
      const first = position.length / 3;
      for (const s of [-1, 1]) {
        position.push(x + side[0] * s, 0.12, z + side[1] * s);
        way.push(travelled, s, line * 0.37);
      }
      if (i > 0) index.push(first - 2, first - 1, first, first, first - 1, first + 1);
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("way", new Float32BufferAttribute(way, 3));
  geometry.setIndex(index);
  return geometry;
}

function round(route: [number, number][]): [number, number][] {
  const radius = 1.6;
  return route.flatMap((corner, i): [number, number][] => {
    const before = route[i - 1];
    const after = route[i + 1];
    if (!before || !after) return [corner];
    const towards = (point: [number, number]): [number, number] => {
      const length = Math.hypot(point[0] - corner[0], point[1] - corner[1]);
      const reach = Math.min(radius, length / 2) / length;
      return [
        corner[0] + (point[0] - corner[0]) * reach,
        corner[1] + (point[1] - corner[1]) * reach,
      ];
    };
    const [a, b] = [towards(before), towards(after)];
    return Array.from({ length: 9 }, (_, k) => {
      const t = k / 8;
      const blend = (n: 0 | 1) => (1 - t) ** 2 * a[n] + 2 * (1 - t) * t * corner[n] + t ** 2 * b[n];
      return [blend(0), blend(1)];
    });
  });
}
