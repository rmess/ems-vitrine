import { describe, expect, it } from "vitest";
import { ease, follow, nextDensity, poseAt, sceneTime, sweepAt } from "../../src/lib/scene";
import { hinge, slab, strap } from "../../src/scripts/scene/shapes";
import type { Shape } from "../../src/scripts/scene/shapes";
import { fitScale, tracksFor } from "../../src/scripts/scene/tracks";

describe("temps de la scène", () => {
  const heights = [1700, 3000, 3000, 3000];
  const at = (scroll: number) => {
    let top = -scroll;
    return sceneTime(
      heights.map((height) => {
        const section = { top, height };
        top += height;
        return section;
      }),
    );
  };

  it("vaut le numéro de la section, plus son avancement", () => {
    expect(at(0)).toBe(0);
    expect(at(850)).toBe(0.5);
    expect(at(1700)).toBe(1);
    expect(at(3200)).toBe(1.5);
    expect(at(99_999)).toBe(4);
  });

  it("n'avance jamais à reculons quand on descend", () => {
    let previous = 0;
    for (let scroll = 0; scroll <= 11_000; scroll += 50) {
      expect(at(scroll)).toBeGreaterThanOrEqual(previous);
      previous = at(scroll);
    }
  });

  it("rejoint la cible au même rythme à 60 et 120 images par seconde", () => {
    let [slow, fast] = [0, 0];
    for (let i = 0; i < 6; i += 1) slow = follow(slow, 1, 1 / 60);
    for (let i = 0; i < 12; i += 1) fast = follow(fast, 1, 1 / 120);
    expect(slow).toBeCloseTo(fast, 6);
    for (let i = 0; i < 200; i += 1) slow = follow(slow, 1, 1 / 60);
    expect(slow).toBe(1);
  });
});

describe("balayage", () => {
  it("part du plan, rend l'offre réelle, puis revient au plan", () => {
    expect(sweepAt(0.5)).toEqual({ from: 0, to: 0 });
    for (const offer of [1, 2]) {
      expect(sweepAt(offer)).toEqual({ from: 0, to: 0 });
      expect(sweepAt(offer + 0.45)).toEqual({ from: 0, to: 1 });
      expect(sweepAt(offer + 0.9)).toEqual({ from: 1, to: 1 });
    }
  });

  it("laisse la dernière offre réelle jusqu'à la fin", () => {
    expect(sweepAt(3.9)).toEqual({ from: 0, to: 1 });
    expect(sweepAt(4)).toEqual({ from: 0, to: 1 });
  });
});

describe("trajets", () => {
  it("passe exactement par chaque étape, dans l'ordre du temps", () => {
    for (const upright of [false, true]) {
      for (const track of Object.values(tracksFor(upright))) {
        const times = track.map(([time]) => time);
        expect(times).toEqual([...times].sort((a, b) => a - b));
        for (const [time, pose] of track) expect(poseAt(track, time)).toEqual(pose);
      }
    }
  });

  it("ne montre qu'un objet, assemblé, au milieu de chaque offre", () => {
    const tracks = tracksFor(false);
    (["vitrine", "ecommerce", "mobile"] as const).forEach((name, index) => {
      const time = index + 1.45;
      for (const [other, track] of Object.entries(tracks)) {
        const { x, y } = poseAt(track, time);
        const shown = Math.abs(x) < 1.5 && Math.abs(y) < 1.8;
        expect(shown, `${other} à ${String(time)}`).toBe(other === name);
      }
    });
    expect(poseAt(tracks.vitrine, 1.45).built).toBe(1);
    expect(poseAt(tracks.ecommerce, 2.45).built).toBe(1);
    expect(poseAt(tracks.mobile, 3.7).built).toBe(1);
  });

  it("adapte la taille des objets à la forme de l'écran", () => {
    // Une page fait 2,5 unités de large ; l'écran en montre 3 fois sa proportion.
    for (const aspect of [0.45, 0.56, 0.75, 0.99]) {
      expect(2.5 * fitScale(aspect)).toBeLessThanOrEqual(3 * aspect);
    }
    expect(ease(0.5)).toBe(0.5);
  });
});

describe("finesse du dessin", () => {
  it("baisse si l'appareil est lent, remonte s'il est à l'aise", () => {
    expect(nextDensity(2, 40, 2)).toBeCloseTo(1.6);
    expect(nextDensity(1, 8, 2)).toBeCloseTo(1.1);
    expect(nextDensity(2, 16.7, 2)).toBe(2);
    expect(nextDensity(2, 8, 3)).toBe(2);
    expect(nextDensity(0.75, 90, 1)).toBe(0.75);
  });
});

describe("formes", () => {
  /** Volume signé : positif si toutes les faces regardent vers l'extérieur. */
  const volume = ({ surface }: Shape) => {
    const { array } = surface.getAttribute("position");
    const index = surface.getIndex()?.array ?? [];
    const point = (i: number) => {
      const start = (index[i] ?? 0) * 3;
      return [array[start] ?? 0, array[start + 1] ?? 0, array[start + 2] ?? 0] as const;
    };
    let total = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [point(i), point(i + 1), point(i + 2)];
      total +=
        a[0] * (b[1] * c[2] - b[2] * c[1]) +
        a[1] * (b[2] * c[0] - b[0] * c[2]) +
        a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    return total / 6;
  };

  it("ferme les volumes, faces vers l'extérieur", () => {
    expect(volume(slab(2, 1, 0.1, 0.01, 0.005))).toBeCloseTo(0.2, 2);
    expect(volume(slab(2, 1, 0.1, [0.2, 0, 0, 0.2], 0.005))).toBeLessThan(0.2);
    expect(volume(hinge(0.1, 2))).toBeCloseTo(Math.PI * 0.01, 2);
    expect(volume(strap(0.8, 0.68, 0, 180, 0.3, 0.075))).toBeGreaterThan(0.03);
  });

  it("ne produit que des coordonnées valides", () => {
    const { surface, lines } = slab(2, 1, 0.1, 0.2, 0.02, true);
    expect(lines.length % 6).toBe(0);
    expect(lines.length).toBeGreaterThan(0);
    for (const name of ["position", "normal"]) {
      expect([...surface.getAttribute(name).array].every(Number.isFinite)).toBe(true);
    }
  });
});
