import {
  coverCrop,
  FRAME_COUNT,
  follow,
  loadOrder,
  nearestLoaded,
  sceneProgress,
} from "../lib/film";

const NARROW = matchMedia("(max-width: 50rem)");
const CALM = matchMedia("(prefers-reduced-motion: reduce)");
const PARALLEL_LOADS = 6;

/** Une séquence d'images que le défilement fait avancer, dessinée dans un canvas. */
function startScene(section: HTMLElement): void {
  const canvas = section.querySelector("canvas");
  const context = canvas?.getContext("2d", { alpha: false });
  const { scene, focus } = section.dataset;
  if (!canvas || !context || !scene) return;

  const small = NARROW.matches;
  const frames: (HTMLImageElement | undefined)[] = [];
  const queue = loadOrder(FRAME_COUNT, small ? 2 : 1);
  const subject = Number(focus);
  let current = 0;
  let previous = 0;
  let request = 0;
  let painted = -1;
  let visible = false;
  let loading = false;

  const schedule = (since = performance.now()) => {
    if (!visible || request !== 0) return;
    previous = since;
    request = requestAnimationFrame(draw);
  };

  const paint = (index: number) => {
    const image = frames[index];
    if (!image) return;
    const place = canvas.width < canvas.height * 1.1 ? 0.5 : subject;
    const { x, y, width, height } = coverCrop(image, canvas, subject, place);
    context.drawImage(image, x, y, width, height);
  };

  function draw(now: number): void {
    request = 0;
    const { top, height } = section.getBoundingClientRect();
    const target = sceneProgress(top, height, innerHeight);
    // Temps réel écoulé, pour que la scène ne traîne pas sur un appareil lent.
    current = follow(current, target, Math.max(0, now - previous) / 1000);
    section.style.setProperty("--progress", current.toFixed(4));

    const ratio = Math.min(devicePixelRatio, 2);
    const wide = Math.round(canvas!.clientWidth * ratio);
    const high = Math.round(canvas!.clientHeight * ratio);
    if (canvas!.width !== wide || canvas!.height !== high) {
      canvas!.width = wide;
      canvas!.height = high;
      painted = -1;
    }
    const wanted = Math.round(current * (FRAME_COUNT - 1));
    const index = nearestLoaded(wanted, (i) => frames[i] !== undefined, FRAME_COUNT);
    if (index !== null && index !== painted) {
      paint(index);
      painted = index;
      section.dataset["ready"] = "";
    }
    if (current !== target) schedule(now);
  }

  const loadNext = () => {
    const index = queue.shift();
    if (index === undefined) return;
    const image = new Image();
    image.src = `/film/${scene}${small ? "-mobile" : ""}/${String(index).padStart(2, "0")}.webp`;
    image
      .decode()
      .then(() => {
        frames[index] = image;
        schedule();
      })
      .catch(() => {
        // Image absente : la plus proche déjà chargée prend sa place.
      })
      .finally(loadNext);
  };

  // Le téléchargement commence un écran avant l'arrivée de la scène.
  new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting || loading) return;
      loading = true;
      for (let i = 0; i < PARALLEL_LOADS; i += 1) loadNext();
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
