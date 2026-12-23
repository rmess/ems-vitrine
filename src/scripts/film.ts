import { canvasSize, follow, pickVersion, sceneProgress, VERSIONS } from "../lib/film";
import type { FilmMessage } from "./film-worker";

const NARROW = matchMedia("(max-width: 50rem)");
const CALM = matchMedia("(prefers-reduced-motion: reduce)");

/** Une séquence d'images que le défilement fait avancer. Le dessin a lieu dans un worker. */
function startScene(section: HTMLElement): void {
  const canvas = section.querySelector("canvas");
  const { scene, focus } = section.dataset;
  if (!canvas || !scene) return;

  let worker: Worker | undefined;
  let count = 0;
  let index = -1;
  let current = 0;
  let previous = 0;
  let request = 0;
  let visible = false;

  const send = (message: FilmMessage, transfer: Transferable[] = []) => {
    worker?.postMessage(message, transfer);
  };

  const schedule = (since = performance.now()) => {
    if (!visible || request !== 0) return;
    previous = since;
    request = requestAnimationFrame(update);
  };

  function update(now: number): void {
    request = 0;
    const { top, height } = section.getBoundingClientRect();
    const target = sceneProgress(top, height, innerHeight);
    // Temps réel écoulé, pour que la scène ne traîne pas sur un appareil lent.
    current = follow(current, target, Math.max(0, now - previous) / 1000);
    section.style.setProperty("--progress", current.toFixed(4));
    const next = Math.round(current * (count - 1));
    if (worker && next !== index) {
      index = next;
      send({ type: "frame", index });
    }
    if (current !== target) schedule(now);
  }

  const start = () => {
    // Navigateur trop ancien : l'image fixe reste affichée, les textes suivent quand même.
    if (worker || !("transferControlToOffscreen" in canvas)) return;
    const area = { width: canvas.clientWidth, height: canvas.clientHeight };
    const version = pickVersion(area, devicePixelRatio, NARROW.matches);
    count = VERSIONS[version].count;
    worker = new Worker(new URL("./film-worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", () => {
      section.dataset["ready"] = "";
    });
    const offscreen = canvas.transferControlToOffscreen();
    send(
      {
        type: "start",
        canvas: offscreen,
        scene,
        version,
        focus: version === "mobile" ? 0.5 : Number(focus),
      },
      [offscreen],
    );
    new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (width === 0 || height === 0) return;
      const size = canvasSize({ width, height }, devicePixelRatio, VERSIONS[version]);
      send({ type: "size", ...size });
    }).observe(canvas);
    schedule();
  };

  // Le téléchargement commence un écran avant l'arrivée de la scène.
  new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) start();
    },
    { rootMargin: "100% 0px" },
  ).observe(section);
  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    schedule();
  }).observe(section);
  addEventListener("scroll", () => schedule(), { passive: true });
  addEventListener("resize", () => schedule());
}

// « Réduire les animations » : les images fixes de la page suffisent, rien n'est téléchargé.
if (!CALM.matches) document.querySelectorAll<HTMLElement>("[data-scene]").forEach(startScene);
