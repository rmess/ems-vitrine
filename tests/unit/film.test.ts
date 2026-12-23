import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  coverCrop,
  FRAME_COUNT,
  follow,
  loadOrder,
  nearestLoaded,
  sceneProgress,
} from "../../src/lib/film";

describe("avancement", () => {
  it("va de 0 à 1 pendant la traversée et reste borné", () => {
    expect(sceneProgress(100, 2600, 1000)).toBe(0);
    expect(sceneProgress(-800, 2600, 1000)).toBe(0.5);
    expect(sceneProgress(-5000, 2600, 1000)).toBe(1);
  });

  it("vaut 0 si la section tient dans l'écran", () => {
    expect(sceneProgress(-10, 500, 1000)).toBe(0);
  });

  it("rejoint la cible, au même rythme à 60 et 120 images par seconde", () => {
    let slow = 0;
    let fast = 0;
    for (let i = 0; i < 6; i += 1) slow = follow(slow, 1, 1 / 60);
    for (let i = 0; i < 12; i += 1) fast = follow(fast, 1, 1 / 120);
    expect(slow).toBeCloseTo(fast, 6);
    for (let i = 0; i < 200; i += 1) slow = follow(slow, 1, 1 / 60);
    expect(slow).toBe(1);
  });
});

describe("chargement", () => {
  it("demande chaque image une fois, les extrémités d'abord", () => {
    const order = loadOrder(37);
    expect(order.slice(0, 2)).toEqual([0, 36]);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
  });

  it("prend une image sur deux quand on le demande", () => {
    expect(loadOrder(37, 2).every((index) => index % 2 === 0)).toBe(true);
    expect(loadOrder(37, 2)).toHaveLength(19);
  });

  it("retombe sur l'image chargée la plus proche", () => {
    const loaded = (index: number) => [0, 8, 36].includes(index);
    expect(nearestLoaded(10, loaded, 37)).toBe(8);
    expect(nearestLoaded(30, loaded, 37)).toBe(36);
    expect(nearestLoaded(5, () => false, 37)).toBeNull();
  });

  it("trouve tous les fichiers des séquences", () => {
    for (const scene of ["vitrine", "coffret", "telephone"]) {
      for (let index = 0; index < FRAME_COUNT; index += 1) {
        const file = `${String(index).padStart(2, "0")}.webp`;
        expect(existsSync(`public/film/${scene}/${file}`), `${scene}/${file}`).toBe(true);
        if (index % 2 === 0) expect(existsSync(`public/film/${scene}-mobile/${file}`)).toBe(true);
      }
    }
  });
});

describe("recadrage", () => {
  const image = { width: 1440, height: 810 };

  it("remplit toujours la zone", () => {
    for (const area of [
      { width: 1920, height: 1080 },
      { width: 390, height: 600 },
      { width: 2560, height: 1000 },
    ]) {
      const crop = coverCrop(image, area, 0.7, 0.5);
      expect(crop.x).toBeLessThanOrEqual(0);
      expect(crop.x + crop.width).toBeGreaterThanOrEqual(area.width - 0.001);
      expect(crop.y).toBeLessThanOrEqual(0);
      expect(crop.y + crop.height).toBeGreaterThanOrEqual(area.height - 0.001);
    }
  });

  it("centre le sujet sur mobile", () => {
    const crop = coverCrop(image, { width: 390, height: 600 }, 0.7, 0.5);
    expect(crop.x + crop.width * 0.7).toBeCloseTo(195);
  });
});
