import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

/** Une surface et ses traits de construction, visibles sur le plan. */
export interface Shape {
  surface: BufferGeometry;
  /** Segments : six nombres par trait. */
  lines: number[];
}

interface GridOptions {
  /** La dernière rangée rejoint la première. */
  loop?: boolean;
  /** Rangées et colonnes tracées sur le plan. */
  lineRows: (row: number) => boolean;
  lineColumns: (column: number) => boolean;
  /** Entre quelles rangées tracer les colonnes. */
  columnSpan?: readonly [number, number];
}

type Corners = readonly [number, number, number, number];

/** Relie des anneaux fermés de même longueur en une surface lisse. */
function grid(rings: Vector3[][], options: GridOptions): Shape {
  const rows = rings.length;
  const columns = rings[0]?.length ?? 0;
  const at = (row: number, column: number) => (row % rows) * columns + (column % columns);
  const points = rings.flat();
  const bands = options.loop ? rows : rows - 1;
  const [first, last] = options.columnSpan ?? [0, bands];

  const indices: number[] = [];
  const lines: number[] = [];
  const segment = (from: number, to: number) => {
    const a = points[from];
    const b = points[to];
    if (a && b) lines.push(a.x, a.y, a.z, b.x, b.y, b.z);
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const here = at(row, column);
      if (options.lineRows(row)) segment(here, at(row, column + 1));
      if (row >= bands) continue;
      const right = at(row, column + 1);
      const below = at(row + 1, column);
      const across = at(row + 1, column + 1);
      indices.push(here, below, right, right, below, across);
      if (options.lineColumns(column) && row >= first && row < last) segment(here, below);
    }
  }

  const surface = new BufferGeometry();
  surface.setAttribute(
    "position",
    new Float32BufferAttribute(
      points.flatMap(({ x, y, z }) => [x, y, z]),
      3,
    ),
  );
  surface.setIndex(indices);
  surface.computeVertexNormals();
  return { surface, lines };
}

/** Rectangle aux coins arrondis, dans le sens inverse des aiguilles d'une montre. */
function roundedRect(
  width: number,
  height: number,
  corners: Corners,
  inset: number,
  steps: number,
): [number, number][] {
  const points: [number, number][] = [];
  // Haut droite, haut gauche, bas gauche, bas droite.
  const signs = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const;
  signs.forEach(([sx, sy], corner) => {
    const radius = Math.max((corners[corner] ?? 0) - inset, 0.0005);
    const cx = sx * (width / 2 - inset - radius);
    const cy = sy * (height / 2 - inset - radius);
    for (let step = 0; step <= steps; step += 1) {
      const angle = ((corner + step / steps) * Math.PI) / 2;
      points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
    }
  });
  return points;
}

/** Plaque à bords adoucis, face avant vers +z. */
export function slab(
  width: number,
  height: number,
  depth: number,
  radius: number | Corners,
  bevel: number,
  detailed = false,
): Shape {
  const corners: Corners = typeof radius === "number" ? [radius, radius, radius, radius] : radius;
  const steps = 10;
  const ring = (inset: number, z: number) =>
    roundedRect(width, height, corners, inset, steps).map(([x, y]) => new Vector3(x, y, z));
  const centre = (z: number) => ring(0, z).map(() => new Vector3(0, 0, z));
  const curve = 6;
  const front = Array.from({ length: curve + 1 }, (_, i) => {
    const angle = ((i / curve) * Math.PI) / 2;
    return ring(bevel * (1 - Math.sin(angle)), depth / 2 - bevel * (1 - Math.cos(angle)));
  });
  const back = front.map((points) => points.map(({ x, y, z }) => new Vector3(x, y, -z))).reverse();
  const rings = [
    centre(depth / 2),
    ring(bevel * 1.15, depth / 2),
    ...front,
    ...back,
    ring(bevel * 1.15, -depth / 2),
    centre(-depth / 2),
  ];
  const outer = 2 + curve;
  const marked = detailed ? [2, 5, outer, outer + 1, outer + 4] : [2, outer + 1 + curve];
  return grid(rings, {
    lineRows: (row) => marked.includes(row),
    lineColumns: (column) => column % (steps + 1) === 0 || (detailed && column % 2 === 0),
    columnSpan: [2, outer + 1 + curve],
  });
}

/** Fait glisser une section fermée le long d'un chemin contenu dans le plan xy. */
function sweep(
  path: { x: number; y: number; nx: number; ny: number }[],
  section: [number, number][],
  options: { loop?: boolean; everyRow: number; everyColumn: number },
): Shape {
  const rings = path.map(({ x, y, nx, ny }) =>
    section.map(([out, side]) => new Vector3(x + nx * out, y + ny * out, side)),
  );
  const { loop = false, everyRow, everyColumn } = options;
  return grid(rings, {
    loop,
    lineRows: (row) => row % everyRow === 0 || (!loop && row === rings.length - 1),
    lineColumns: (column) => column % everyColumn === 0,
  });
}

function circle(radius: number, steps: number): [number, number][] {
  return Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
}

/** Arc de cercle aplati, en degrés. */
function arc(rx: number, ry: number, from: number, to: number, steps: number) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    return { x: rx * x, y: ry * y, nx: x, ny: y };
  });
}

/** Lanière en arc, épaisse de `thickness` et large de `width`. */
export function strap(
  rx: number,
  ry: number,
  from: number,
  to: number,
  width: number,
  thickness: number,
): Shape {
  const radius = thickness * 0.48;
  const steps = 48;
  const rings = arc(rx, ry, from, to, steps).map((point, i) => {
    // Les deux bouts de la lanière sont arrondis.
    const inset = [0.5, 0.2][Math.min(i, steps - i)] ?? 0;
    const cut = inset * thickness * 0.98;
    return roundedRect(thickness, width, [radius, radius, radius, radius], cut, 5).map(
      ([out, side]) => new Vector3(point.x + point.nx * out, point.y + point.ny * out, side),
    );
  });
  return grid(rings, {
    lineRows: (row) => row % 4 === 0,
    lineColumns: (column) => column % 6 === 0,
  });
}

/** Tige ronde en arc. */
export function rod(rx: number, ry: number, from: number, to: number, radius: number): Shape {
  return sweep(arc(rx, ry, from, to, 14), circle(radius, 14), { everyRow: 7, everyColumn: 7 });
}

/** Coussin : un boudin le long d'un rectangle arrondi. */
export function cushion(width: number, height: number, corner: number, radius: number): Shape {
  const steps = 14;
  const outline = roundedRect(width, height, [corner, corner, corner, corner], 0, steps);
  // Découpe les côtés droits pour que les traits soient réguliers.
  const path: { x: number; y: number; nx: number; ny: number }[] = [];
  outline.forEach(([x, y], index) => {
    const [side, step] = [Math.floor(index / (steps + 1)), index % (steps + 1)];
    const angle = ((side + step / steps) * Math.PI) / 2;
    const [nx, ny] = [Math.cos(angle), Math.sin(angle)];
    path.push({ x, y, nx, ny });
    const next = outline[(index + 1) % outline.length];
    if (step !== steps || !next) return;
    for (let cut = 1; cut < 4; cut += 1) {
      path.push({ x: x + ((next[0] - x) * cut) / 4, y: y + ((next[1] - y) * cut) / 4, nx, ny });
    }
  });
  return sweep(path, circle(radius, 20), { loop: true, everyRow: 3, everyColumn: 5 });
}

/** Demi-cylindre vertical : la charnière du téléphone. */
export function hinge(radius: number, height: number): Shape {
  const half = [...arc(radius, radius, 180, 360, 24), { x: 0, y: 0, nx: 0, ny: 0 }];
  const ring = (y: number) => half.map((point) => new Vector3(point.x, y, point.y));
  const end = (y: number) => half.map(() => new Vector3(0, y, 0));
  const top = height / 2;
  return grid([end(-top), ring(-top), ring(-top), ring(top), ring(top), end(top)], {
    lineRows: (row) => row === 1 || row === 4,
    lineColumns: (column) => column % 6 === 0,
  });
}

/** Place la texture sur la face, de `from` à `to` sur la largeur de l'image. */
export function projectTexture(
  surface: BufferGeometry,
  width: number,
  height: number,
  from = 0,
  to = 1,
): void {
  const { array } = surface.getAttribute("position");
  const uv: number[] = [];
  for (let i = 0; i < array.length; i += 3) {
    const x = (array[i] ?? 0) / width + 0.5;
    uv.push(from + (to - from) * x, (array[i + 1] ?? 0) / height + 0.5);
  }
  surface.setAttribute("uv", new Float32BufferAttribute(uv, 2));
}
