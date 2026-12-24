import { follow, nextDensity, progress, typed, viewAt } from "../lib/timeline";
import type { View } from "../lib/timeline";
import { filmFor, STEPS } from "./city/shots";
import type { Stage } from "./city/stage";

/** Écrit une phrase lettre par lettre, la dernière en couleur. */
function writer(node: HTMLElement) {
  const letters = [...node.querySelectorAll("i")];
  let state = "";
  return {
    from: Number(node.dataset["from"] ?? 0),
    to: Number(node.dataset["to"] ?? 0),
    count: letters.length,
    show(written: number, erased: number) {
      const next = `${String(written)}-${String(erased)}`;
      if (next === state) return;
      state = next;
      letters.forEach((letter, index) => {
        letter.classList.toggle("on", index < written && index >= erased);
        letter.classList.toggle("cursor", index === written - 1 && written < letters.length);
      });
    },
  };
}

/**
 * Une seule scène 3D pour toute la page : elle joue le film d'ouverture, puis s'installe dans le
 * cadre des étapes.
 */
async function start(page: HTMLElement, canvas: HTMLCanvasElement): Promise<void> {
  const film = page.querySelector<HTMLElement>("[data-film]");
  const frame = page.querySelector<HTMLElement>("[data-steps-frame]");
  const steps = [...page.querySelectorAll<HTMLElement>("[data-step]")];
  const home = canvas.parentElement;
  if (!film || !frame || !home) return;

  const { createStage } = await import("./city/stage");
  const stage: Stage = await createStage(canvas);
  const [title, ...lines] = [...film.querySelectorAll<HTMLElement>("[data-typed]")].map(writer);

  let request = 0;
  let previous = performance.now();
  let clock = 0;
  let time = -1;
  let step = 0;
  let density = Math.min(devicePixelRatio, 2);
  let frames: number[] = [];
  const near = new Set<Element>();
  const pointer = { x: 0, y: 0 };
  const look = { x: 0, y: 0 };

  const resize = () => {
    if (canvas.clientWidth > 0) stage.resize(canvas.clientWidth, canvas.clientHeight, density);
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

  /** Étape lue en ce moment, avec ses décimales : 1,5 est entre la deuxième et la troisième. */
  const readStep = () => {
    const middle = innerHeight * 0.55;
    const centres = steps.map((node) => {
      const { top, height } = node.getBoundingClientRect();
      return top + height / 2;
    });
    const after = centres.findIndex((y) => y > middle);
    if (after === -1) return steps.length - 1;
    if (after === 0) return 0;
    const [a = 0, b = 1] = [centres[after - 1], centres[after]];
    return after - 1 + (middle - a) / (b - a);
  };

  function update(now: number): void {
    request = 0;
    const elapsed = Math.max(0, now - previous);
    previous = now;
    adapt(elapsed);
    const seconds = Math.min(elapsed / 1000, 1);
    clock += seconds;
    look.x = follow(look.x, pointer.x, seconds, 2.5);
    look.y = follow(look.y, pointer.y, seconds, 2.5);

    const playing = film ? near.has(film) : false;
    const place = playing || !frame ? home : frame;
    if (place && canvas.parentElement !== place) {
      place.append(canvas);
      resize();
    }

    let view: View;
    if (playing && film) {
      const { top, height } = film.getBoundingClientRect();
      const target = progress(top, height, innerHeight);
      time = time < 0 ? target : follow(time, target, seconds);
      view = viewAt(filmFor(canvas.clientWidth <= canvas.clientHeight), time);
      // Le titre s'écrit tout seul à l'arrivée, puis s'efface au premier défilement.
      const opening = Math.min(clock / 1.6, 1);
      title?.show(
        Math.round(opening * title.count),
        typed(time, { from: -0.3, to: 0.13 }, title.count).erased,
      );
      for (const line of lines) {
        const { written, erased } = typed(time, line, line.count);
        line.show(written, erased);
      }
      page.toggleAttribute("data-moved", time > 0.015);
      page.dataset["time"] = time.toFixed(3);
    } else {
      step = follow(step, readStep(), seconds, 4);
      view = viewAt(STEPS, step);
      page.dataset["reading"] = step.toFixed(3);
    }
    stage.draw(view, clock, look);
    page.dataset["ready"] = "";
    if (near.size > 0) request = requestAnimationFrame(update);
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) near.add(target);
      else near.delete(target);
    }
    if (near.size === 0 || request !== 0) return;
    previous = performance.now();
    request = requestAnimationFrame(update);
  });
  observer.observe(film);
  observer.observe(frame);

  addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType !== "mouse") return;
    pointer.x = (clientX / innerWidth) * 2 - 1;
    pointer.y = (clientY / innerHeight) * 2 - 1;
  });
}

// L'attribut `data-live` est posé par la page si l'appareil accepte la 3D et les animations.
const page = document.querySelector<HTMLElement>("[data-live]");
const canvas = page?.querySelector("canvas");
if (page && canvas) {
  start(page, canvas).catch(() => {
    // Carte graphique indisponible : les images fixes prennent le relais.
    delete page.dataset["live"];
  });
}
