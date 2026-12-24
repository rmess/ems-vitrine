import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { advise, NEEDS } from "../../src/lib/advice";
import { follow, nextDensity, progress, typed, viewAt } from "../../src/lib/timeline";
import type { View } from "../../src/lib/timeline";
import { readCity } from "../../src/scripts/city/load";
import { filmFor, SHOP, STEPS } from "../../src/scripts/city/shots";

describe("défilement", () => {
  it("va de 0 à 1 pendant la traversée et reste borné", () => {
    expect(progress(100, 2600, 1000)).toBe(0);
    expect(progress(-800, 2600, 1000)).toBe(0.5);
    expect(progress(-5000, 2600, 1000)).toBe(1);
    expect(progress(-10, 500, 1000)).toBe(0);
  });

  it("rejoint la cible au même rythme à 60 et 120 images par seconde", () => {
    let [slow, fast] = [0, 0];
    for (let i = 0; i < 6; i += 1) slow = follow(slow, 1, 1 / 60);
    for (let i = 0; i < 12; i += 1) fast = follow(fast, 1, 1 / 120);
    expect(slow).toBeCloseTo(fast, 6);
    for (let i = 0; i < 300; i += 1) slow = follow(slow, 1, 1 / 60);
    expect(slow).toBe(1);
  });

  it("allège le dessin si l'appareil est lent, l'affine s'il est à l'aise", () => {
    expect(nextDensity(2, 40, 2)).toBeCloseTo(1.6);
    expect(nextDensity(1, 8, 2)).toBeCloseTo(1.1);
    expect(nextDensity(2, 16.7, 2)).toBe(2);
    expect(nextDensity(2, 8, 3)).toBe(2);
    expect(nextDensity(0.75, 90, 1)).toBe(0.75);
  });
});

/** Tous les nombres d'une vue, à la suite. */
const numbers = (view: View) => [
  ...view.eye,
  ...view.target,
  view.field,
  view.night,
  view.data,
  view.black,
];

describe("caméra", () => {
  const films = { large: filmFor(false), vertical: filmFor(true), étapes: STEPS };

  it.each(Object.entries(films))("passe par chaque plan du film %s", (_, film) => {
    for (const { at, ...view } of film) {
      const expected = numbers(view);
      numbers(viewAt(film, at)).forEach((value, i) => {
        expect(value).toBeCloseTo(expected[i] ?? NaN, 6);
      });
    }
    expect(viewAt(film, 99)).toEqual(viewAt(film, film.at(-1)?.at ?? 0));
  });

  it.each(Object.entries(films))(
    "reste au-dessus du sol, sans à-coup, dans le film %s",
    (_, film) => {
      const end = film.at(-1)?.at ?? 1;
      let previous = viewAt(film, 0);
      for (let i = 1; i <= 1000; i += 1) {
        const view = viewAt(film, (end * i) / 1000);
        expect(view.eye[1]).toBeGreaterThan(0.5);
        const step = Math.hypot(
          ...view.eye.map((value, axis) => value - (previous.eye[axis] ?? 0)),
        );
        expect(step).toBeLessThan(0.6);
        previous = view;
      }
    },
  );

  it("ouvre au crépuscule et finit dans le noir, devant la boutique", () => {
    expect(viewAt(filmFor(false), 0)).toMatchObject({ night: 0, data: 0, black: 0 });
    const last = viewAt(filmFor(false), 1);
    expect(last.black).toBe(1);
    expect(Math.abs(last.eye[0] - SHOP[0])).toBeLessThan(4.5);
  });
});

describe("phrases", () => {
  it("s'écrivent, restent, puis s'effacent", () => {
    const range = { from: 0.2, to: 0.6 };
    expect(typed(0.1, range, 20)).toEqual({ written: 0, erased: 0 });
    expect(typed(0.45, range, 20)).toEqual({ written: 20, erased: 0 });
    expect(typed(0.6, range, 20)).toEqual({ written: 20, erased: 20 });
    expect(typed(0.9, { ...range, stay: true }, 20).erased).toBe(0);
  });
});

describe("guide", () => {
  it("propose un site vitrine par défaut", () => {
    expect(advise([])).toEqual({ start: "vitrine", next: null });
    expect(advise(["inconnu"])).toEqual({ start: "vitrine", next: null });
  });

  it("répond à chaque besoin par son offre", () => {
    for (const { id, offer } of NEEDS) expect(advise([id]).start).toBe(offer);
  });

  it("commence par le site quand une app est aussi demandée", () => {
    expect(advise(["presenter", "vendre"])).toEqual({ start: "ecommerce", next: null });
    expect(advise(["notifier", "vendre"])).toEqual({ start: "ecommerce", next: "mobile" });
    expect(advise(["notifier", "trouver"])).toEqual({ start: "vitrine", next: "mobile" });
  });
});

describe("ville", () => {
  const file = gunzipSync(readFileSync("src/assets/city/ville.bin"));
  const city = readCity(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

  it("contient des formes complètes, à l'échelle d'un quartier", () => {
    const { position, kind, uv } = city.solid.attributes;
    expect(position?.count).toBeGreaterThan(100_000);
    expect(kind?.count).toBe(position?.count);
    expect(uv?.count).toBe(position?.count);
    const index = city.solid.getIndex();
    expect((index?.count ?? 1) % 3).toBe(0);
    expect(Math.max(...(index?.array.slice(0, 50_000) ?? []))).toBeLessThan(position?.count ?? 0);
    city.solid.computeBoundingBox();
    expect(city.solid.boundingBox?.max.y).toBeGreaterThan(12);
    expect(city.solid.boundingBox?.max.y).toBeLessThan(25);
  });

  it("place des vitres et des lampes dans la boutique", () => {
    city.glass.computeBoundingBox();
    expect(city.glass.getIndex()?.count).toBeGreaterThanOrEqual(18);
    const inside = Array.from({ length: city.lamps.length / 4 }, (_, i) =>
      city.lamps.subarray(i * 4, i * 4 + 3),
    ).filter(([x = 99, , z = 99]) => x > -1.5 && x < 7.5 && z < 0 && z > -6);
    expect(inside).toHaveLength(5);
    expect(city.lines.getAttribute("position").count).toBeGreaterThan(20_000);
  });
});
