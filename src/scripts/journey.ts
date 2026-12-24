import { FINISHES } from "../lib/finishes";
import { ease, follow, mix, nextDensity, sceneTime, sweepAt } from "../lib/scene";
import type { Stage } from "./scene/stage";

/** Scène 3D de l'accueil : le défilement donne le temps, le pointeur déplace la loupe. */
async function start(journey: HTMLElement, canvas: HTMLCanvasElement): Promise<void> {
  const sections = [...journey.querySelectorAll<HTMLElement>("[data-scene]")];
  const { createStage } = await import("./scene/stage");
  const stage: Stage = await createStage(canvas);

  let visible = false;
  let request = 0;
  let previous = 0;
  let clock = 0;
  let time = -1;
  let density = Math.min(devicePixelRatio, 2);
  let frames: number[] = [];
  const pointer = { x: 0, y: 0, inside: false };
  const lens = { x: canvas.clientWidth * 0.6, y: canvas.clientHeight * 0.4, radius: 0 };
  const look = { x: 0, y: 0 };

  const resize = () => {
    if (canvas.clientWidth === 0) return;
    stage.resize(canvas.clientWidth, canvas.clientHeight, density);
  };

  /** Allège le dessin si l'appareil ne tient pas la cadence. */
  const adapt = (milliseconds: number) => {
    if (milliseconds > 250) return;
    frames.push(milliseconds);
    // Une demi-seconde de mesures, et au moins huit images.
    if (frames.length < 8 || frames.reduce((sum, value) => sum + value, 0) < 500) return;
    const median = [...frames].sort((a, b) => a - b)[Math.floor(frames.length / 2)] ?? 16;
    frames = [];
    const next = nextDensity(density, median, devicePixelRatio);
    if (Math.abs(next - density) < 0.02) return;
    density = next;
    resize();
  };

  function update(now: number): void {
    request = 0;
    const elapsed = Math.max(0, now - previous);
    previous = now;
    adapt(elapsed);
    const seconds = Math.min(elapsed / 1000, 1);
    clock += seconds;

    const target = sceneTime(
      sections.map((section) => {
        const { top, height } = section.getBoundingClientRect();
        return { top, height };
      }),
    );
    time = time < 0 ? target : follow(time, target, seconds);

    const { clientWidth: width, clientHeight: height } = canvas;
    const rect = canvas.getBoundingClientRect();
    // Sans souris, la loupe se promène seule sur les objets.
    const goal = pointer.inside
      ? { x: pointer.x - rect.left, y: pointer.y - rect.top }
      : {
          x: width * (width > height ? 0.66 : 0.5) + width * 0.2 * Math.sin(clock * 0.55),
          y: height * 0.34 + height * 0.17 * Math.cos(clock * 0.8),
        };
    const pace = pointer.inside ? 14 : 2.5;
    lens.x = follow(lens.x, goal.x, seconds, pace);
    lens.y = follow(lens.y, goal.y, seconds, pace);
    const wide = Math.min(width, height) * 0.2;
    const wanted = pointer.inside ? wide : wide * (1 - ease(time, 0.1, 0.45));
    lens.radius = follow(lens.radius, wanted, seconds, 5);
    look.x = follow(look.x, pointer.inside ? mix(-1, 1, pointer.x / width) : 0, seconds, 3);
    look.y = follow(look.y, pointer.inside ? mix(-1, 1, pointer.y / height) : 0, seconds, 3);

    stage.draw({ time, clock, sweep: sweepAt(time), lens, look });
    journey.dataset["time"] = time.toFixed(3);
    journey.dataset["ready"] = "";
    if (visible) request = requestAnimationFrame(update);
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    if (!visible || request !== 0) return;
    previous = performance.now();
    request = requestAnimationFrame(update);
  }).observe(canvas);

  addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType !== "mouse") return;
    Object.assign(pointer, { x: clientX, y: clientY, inside: true });
  });
  document.documentElement.addEventListener("pointerleave", () => {
    pointer.inside = false;
  });
  journey.addEventListener("change", ({ target }) => {
    if (!(target instanceof HTMLInputElement)) return;
    const finish = FINISHES.find(({ name }) => name === target.value);
    if (finish) stage.paint(finish);
  });
}

// L'attribut `data-live` est posé par la page si l'appareil accepte la 3D et les animations.
const journey = document.querySelector<HTMLElement>("[data-journey][data-live]");
const canvas = journey?.querySelector("canvas");
if (journey && canvas) {
  start(journey, canvas).catch(() => {
    // Carte graphique indisponible : les images fixes prennent le relais.
    delete journey.dataset["live"];
  });
}
