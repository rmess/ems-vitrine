import { describe, expect, it } from "vitest";
import {
  addToCart,
  countItems,
  MAX_LINES,
  MAX_QUANTITY,
  parseCart,
  setQuantity,
  summarize,
} from "../../src/lib/cart";
import { eurosToCents, formatCents } from "../../src/lib/money";

describe("parseCart", () => {
  it.each([null, "", "pas du json", "[]", "null", "12"])(
    "renvoie un panier vide pour %j",
    (raw) => {
      expect(parseCart(raw)).toEqual({});
    },
  );

  it("écarte les lignes invalides et borne les quantités", () => {
    const raw = JSON.stringify({ ok: 2, trop: 999, zero: 0, moins: -3, texte: "4", "<b>": 1 });
    expect(parseCart(raw)).toEqual({ ok: 2, trop: MAX_QUANTITY });
  });

  it("ne garde pas plus de lignes que le serveur n'en accepte", () => {
    const raw = JSON.stringify(
      Object.fromEntries(Array.from({ length: MAX_LINES + 5 }, (_, i) => [`offre-${i}`, 1])),
    );
    expect(Object.keys(parseCart(raw))).toHaveLength(MAX_LINES);
  });
});

describe("modification du panier", () => {
  it("cumule les ajouts sans modifier le panier d'origine", () => {
    const cart = { cours: 1 };
    expect(addToCart(cart, "cours", 2)).toEqual({ cours: 3 });
    expect(cart).toEqual({ cours: 1 });
  });

  it("plafonne la quantité et retire la ligne à zéro", () => {
    expect(addToCart({ cours: MAX_QUANTITY }, "cours")).toEqual({ cours: MAX_QUANTITY });
    expect(setQuantity({ cours: 1, pain: 2 }, "cours", 0)).toEqual({ pain: 2 });
  });

  it("refuse une ligne de trop mais accepte de modifier une ligne existante", () => {
    const full = Object.fromEntries(Array.from({ length: MAX_LINES }, (_, i) => [`o-${i}`, 1]));
    expect(addToCart(full, "nouvelle")).toBe(full);
    expect(addToCart(full, "o-0")["o-0"]).toBe(2);
  });

  it("compte tous les articles", () => {
    expect(countItems({ a: 2, b: 3 })).toBe(5);
  });
});

describe("summarize", () => {
  it("calcule les totaux et signale les offres retirées", () => {
    const catalogue = [{ slug: "pain", title: "Pain", priceCents: 5550 }];
    expect(summarize({ pain: 2, disparue: 1 }, catalogue)).toEqual({
      lines: [{ slug: "pain", title: "Pain", priceCents: 5550, quantity: 2, totalCents: 11100 }],
      unavailable: ["disparue"],
      count: 2,
      totalCents: 11100,
    });
  });
});

describe("montants", () => {
  it("convertit sans erreur d'arrondi", () => {
    expect(eurosToCents(19.99)).toBe(1999);
    expect(eurosToCents(0.1 + 0.2)).toBe(30);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])("refuse le prix %s", (price) => {
    expect(() => eurosToCents(price)).toThrow(RangeError);
  });

  it("affiche les euros au format français", () => {
    expect(formatCents(120050).replace(/\s/gu, " ")).toBe("1 200,50 €");
  });
});
