import { describe, expect, it } from "vitest";
import { SHAPES, TILE_COUNT, type Tile } from "../../src/lib/shapes";
import { drop, lerpTile, phase, place } from "../../src/scripts/matter/motion";

describe("formes", () => {
  it.each(Object.entries(SHAPES))("%s : sept tuiles séparées et dans le cadre", (_name, tiles) => {
    expect(tiles).toHaveLength(TILE_COUNT);
    tiles.forEach(([x, y, w, h, r], index) => {
      expect(Math.abs(x) + w).toBeLessThanOrEqual(1.001);
      expect(Math.abs(y) + h).toBeLessThanOrEqual(1.001);
      expect(r).toBeLessThanOrEqual(Math.min(w, h) + 0.001);
      for (const [x2, y2, w2, h2] of tiles.slice(index + 1)) {
        const apart = Math.abs(x - x2) >= w + w2 || Math.abs(y - y2) >= h + h2;
        expect(apart).toBe(true);
      }
    });
  });
});

describe("phase", () => {
  it("reste stable autour d'une section et se transforme entre deux", () => {
    expect(phase(1.1, 4)).toEqual({ from: 1, to: 2, mix: 0 });
    expect(phase(1.5, 4)).toEqual({ from: 1, to: 2, mix: 0.5 });
    expect(phase(1.9, 4)).toEqual({ from: 1, to: 2, mix: 1 });
  });

  it("borne le début et la fin", () => {
    expect(phase(-2, 4)).toEqual({ from: 0, to: 1, mix: 0 });
    expect(phase(9, 4)).toEqual({ from: 3, to: 3, mix: 0 });
  });
});

describe("placement", () => {
  const tile: Tile = [0, 0, 0.5, 0.25, 0.1];

  it("met la forme à droite sur grand écran, au centre sur mobile", () => {
    expect(place(tile, { width: 1400, height: 800 })[0]).toBeGreaterThan(900);
    expect(place(tile, { width: 390, height: 700 })[0]).toBe(195);
  });

  it("interpole toutes les mesures", () => {
    expect(lerpTile([0, 0, 0, 0, 0], [2, 4, 6, 8, 10], 0.5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("écarte les gouttes du pointeur", () => {
    const stage = { width: 1400, height: 800 };
    const [x, y] = drop(0, 0, stage, null);
    const pointer = { x: x - 20, y };
    expect(drop(0, 0, stage, pointer)[0]).toBeGreaterThan(x);
    expect(drop(0, 0, stage, pointer)[1]).toBeCloseTo(y);
  });
});
