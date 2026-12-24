import { BufferAttribute, BufferGeometry } from "three";

export interface City {
  /** Pièces opaques. */
  solid: BufferGeometry;
  /** Vitres de la boutique. */
  glass: BufferGeometry;
  /** Traits du plan : deux points par trait. */
  lines: BufferGeometry;
  /** Lampes : position, et force en quatrième valeur. */
  lamps: Float32Array;
}

const METRE = 1 / 200;
const HEADER = 24;
const VERTEX = 16;

/** Lit le fichier écrit par design/rue/ville.py. */
export function readCity(buffer: ArrayBuffer): City {
  const [faces = 0, opaque = 0, vertices = 0, strokes = 0, lampCount = 0] = new Uint32Array(
    buffer,
    0,
    6,
  );
  const sizes = new Uint8Array(buffer, HEADER, faces);
  const start = HEADER + Math.ceil(faces / 4) * 4;
  const view = new DataView(buffer, start, vertices * VERTEX);

  const position = new Float32Array(vertices * 3);
  // Rôle, numéro, puis couleur.
  const kind = new Uint8Array(vertices * 2);
  const color = new Uint8Array(vertices * 3);
  const uv = new Uint16Array(vertices * 2);
  for (let i = 0; i < vertices; i += 1) {
    const at = i * VERTEX;
    for (let k = 0; k < 3; k += 1) {
      position[i * 3 + k] = view.getInt16(at + k * 2, true) * METRE;
      color[i * 3 + k] = view.getUint8(at + 8 + k);
    }
    for (let k = 0; k < 2; k += 1) {
      kind[i * 2 + k] = view.getUint8(at + 6 + k);
      uv[i * 2 + k] = view.getUint16(at + 12 + k * 2, true);
    }
  }

  const index = { solid: [] as number[], glass: [] as number[] };
  let first = 0;
  sizes.forEach((size, face) => {
    const target = face < opaque ? index.solid : index.glass;
    for (let k = 2; k < size; k += 1) target.push(first, first + k - 1, first + k);
    first += size;
  });
  const build = (indices: number[]) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("kind", new BufferAttribute(kind, 2));
    geometry.setAttribute("tint", new BufferAttribute(color, 3, true));
    geometry.setAttribute("uv", new BufferAttribute(uv, 2, true));
    geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1));
    return geometry;
  };

  const strokesAt = start + vertices * VERTEX;
  const lines = new BufferGeometry();
  lines.setAttribute(
    "position",
    new BufferAttribute(
      Float32Array.from(
        new Int16Array(buffer.slice(strokesAt, strokesAt + strokes * 12)),
        (v) => v * METRE,
      ),
      3,
    ),
  );
  const lampsAt = strokesAt + strokes * 12;
  const lamps = Float32Array.from(
    new Int16Array(buffer.slice(lampsAt, lampsAt + lampCount * 8)),
    (v) => v * METRE,
  );
  return { solid: build(index.solid), glass: build(index.glass), lines, lamps };
}

export async function fetchCity(url: string): Promise<City> {
  const response = await fetch(url);
  if (!response.ok || !response.body)
    throw new Error(`Ville introuvable : ${String(response.status)}`);
  const plain = response.body.pipeThrough(new DecompressionStream("gzip"));
  return readCity(await new Response(plain).arrayBuffer());
}
