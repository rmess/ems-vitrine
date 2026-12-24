import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  canvasSize,
  coverCrop,
  decodeWindow,
  follow,
  framePath,
  loadOrder,
  nearestLoaded,
  pickVersion,
  sceneProgress,
  SCENES,
  UPRIGHT,
  VERSIONS,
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
    const order = loadOrder(121);
    expect(order.slice(0, 2)).toEqual([0, 120]);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 121 }, (_, i) => i));
  });

  it("décode d'abord l'image demandée, puis surtout dans le sens du défilement", () => {
    expect(decodeWindow(50, 1, 145).slice(0, 3)).toEqual([50, 51, 49]);
    expect(decodeWindow(50, -1, 145).slice(0, 3)).toEqual([50, 49, 51]);
    expect(Math.max(...decodeWindow(50, 1, 145))).toBe(58);
    expect(Math.min(...decodeWindow(50, 1, 145))).toBe(47);
    expect(decodeWindow(144, 1, 145)).toEqual([144, 143, 142, 141]);
  });

  it("retombe sur l'image chargée la plus proche", () => {
    const loaded = (index: number) => [0, 8, 36].includes(index);
    expect(nearestLoaded(10, loaded, 37)).toBe(8);
    expect(nearestLoaded(30, loaded, 37)).toBe(36);
    expect(nearestLoaded(5, () => false, 37)).toBeNull();
  });

  it("trouve tous les fichiers des séquences, et aucun en trop", () => {
    for (const scene of Object.values(SCENES).map(({ name }) => name)) {
      for (const version of ["mobile", "moyen", "grand"] as const) {
        const expected = Array.from({ length: VERSIONS[version].count }, (_, index) =>
          framePath(scene, version, index),
        );
        const found = readdirSync(`public/film/${scene}/${version}`).map(
          (file) => `/film/${scene}/${version}/${file}`,
        );
        expect(found.sort()).toEqual(expected);
      }
    }
  });

  it("donne à chaque image la taille annoncée par sa version", () => {
    for (const { name } of Object.values(SCENES)) {
      for (const version of ["mobile", "moyen", "grand"] as const) {
        const { count, width, height } = VERSIONS[version];
        for (let index = 0; index < count; index += 1) {
          // WebP avec perte : largeur et hauteur sur 14 bits, à partir de l'octet 26.
          const file = readFileSync(`public${framePath(name, version, index)}`);
          expect(file.toString("latin1", 12, 16)).toBe("VP8 ");
          expect([file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]).toEqual([
            width,
            height,
          ]);
        }
      }
    }
  });
});

describe("netteté", () => {
  it("choisit la version selon les pixels réels de l'écran", () => {
    expect(pickVersion({ width: 1440, height: 900 }, 1, false)).toBe("moyen");
    expect(pickVersion({ width: 1440, height: 900 }, 2, false)).toBe("grand");
    expect(pickVersion({ width: 2560, height: 1300 }, 1, false)).toBe("grand");
    expect(pickVersion({ width: 390, height: 844 }, 3, true)).toBe("mobile");
  });

  it("ne dessine jamais plus de pixels que l'image n'en contient", () => {
    const { grand } = VERSIONS;
    expect(canvasSize({ width: 1920, height: 960 }, 2, grand)).toEqual({
      width: 2880,
      height: 1440,
    });
    expect(canvasSize({ width: 1280, height: 720 }, 1, grand)).toEqual({
      width: 1280,
      height: 720,
    });
  });
});

describe("cadrage vertical", () => {
  it("couvre exactement les écrans plus hauts que larges", () => {
    expect(UPRIGHT).toBe("(max-aspect-ratio: 1/1)");
    const { mobile, moyen, grand } = VERSIONS;
    expect(mobile.height).toBeGreaterThan(mobile.width);
    expect(moyen.width / moyen.height).toBe(grand.width / grand.height);
  });
});

describe("recadrage", () => {
  const image = { width: 1440, height: 810 };

  it("remplit toujours la zone, sans décentrer l'image", () => {
    for (const area of [
      { width: 1920, height: 1080 },
      { width: 390, height: 600 },
      { width: 2560, height: 1000 },
    ]) {
      const { x, y, width, height } = coverCrop(image, area);
      expect(width).toBeGreaterThanOrEqual(area.width - 0.001);
      expect(height).toBeGreaterThanOrEqual(area.height - 0.001);
      expect(x + width / 2).toBeCloseTo(area.width / 2);
      expect(y + height / 2).toBeCloseTo(area.height / 2);
    }
  });
});
