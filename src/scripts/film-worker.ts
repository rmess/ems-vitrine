import {
  coverCrop,
  decodeWindow,
  framePath,
  loadOrder,
  nearestLoaded,
  VERSIONS,
} from "../lib/film";
import type { VersionName } from "../lib/film";

/** Messages reçus de la page. */
export type FilmMessage =
  | { type: "start"; canvas: OffscreenCanvas; scene: string; version: VersionName; focus: number }
  | { type: "size"; width: number; height: number }
  | { type: "frame"; index: number };

const PARALLEL_LOADS = 6;
const PARALLEL_DECODES = 3;

/*
 * Télécharge, décode et dessine une séquence hors du fil principal : la page défile sans attendre.
 * Les fichiers restent compressés en mémoire ; seules les images proches sont décodées.
 */
function startFilm({ canvas, scene, version, focus }: FilmMessage & { type: "start" }) {
  const context = canvas.getContext("2d", { alpha: false });
  const { count } = VERSIONS[version];
  const queue = loadOrder(count);
  const files = new Map<number, Blob>();
  const bitmaps = new Map<number, ImageBitmap>();
  const decoding = new Set<number>();
  let wanted = 0;
  let direction: 1 | -1 = 1;
  let painted = -1;

  const targets = () => {
    const nearest = nearestLoaded(wanted, (index) => files.has(index), count);
    const near = decodeWindow(wanted, direction, count).filter((index) => files.has(index));
    return nearest === null ? near : [...new Set([nearest, ...near])];
  };

  const paint = () => {
    const index = nearestLoaded(wanted, (i) => bitmaps.has(i), count);
    if (index === null || index === painted) return;
    const image = bitmaps.get(index);
    if (!image || !context || canvas.width === 0) return;
    const place = canvas.width < canvas.height * 1.1 ? 0.5 : focus;
    const { x, y, width, height } = coverCrop(image, canvas, focus, place);
    context.drawImage(image, x, y, width, height);
    if (painted === -1) postMessage("ready");
    painted = index;
  };

  const decode = () => {
    const keep = targets();
    for (const [index, bitmap] of bitmaps) {
      // La dernière image dessinée reste disponible tant qu'aucune plus proche n'est prête.
      if (keep.includes(index) || index === painted) continue;
      bitmap.close();
      bitmaps.delete(index);
    }
    for (const index of keep) {
      if (decoding.size >= PARALLEL_DECODES) return;
      const file = files.get(index);
      if (!file || bitmaps.has(index) || decoding.has(index)) continue;
      decoding.add(index);
      createImageBitmap(file)
        .then((bitmap) => {
          bitmaps.set(index, bitmap);
          paint();
        })
        .catch(() => {
          // Fichier illisible : la plus proche image valable prend sa place.
          files.delete(index);
        })
        .finally(() => {
          decoding.delete(index);
          decode();
        });
    }
  };

  const loadNext = async (): Promise<void> => {
    const index = queue.shift();
    if (index === undefined) return;
    try {
      const response = await fetch(framePath(scene, version, index));
      if (response.ok) {
        files.set(index, await response.blob());
        decode();
      }
    } catch {
      // Image absente : la plus proche déjà chargée prend sa place.
    }
    return loadNext();
  };
  for (let i = 0; i < PARALLEL_LOADS; i += 1) void loadNext();

  return {
    resize(width: number, height: number) {
      canvas.width = width;
      canvas.height = height;
      painted = -1;
      paint();
    },
    show(index: number) {
      if (index === wanted) return;
      direction = index > wanted ? 1 : -1;
      wanted = index;
      paint();
      decode();
    },
  };
}

let film: ReturnType<typeof startFilm> | undefined;
addEventListener("message", ({ data }: MessageEvent<FilmMessage>) => {
  if (data.type === "start") film = startFilm(data);
  else if (data.type === "size") film?.resize(data.width, data.height);
  else film?.show(data.index);
});
