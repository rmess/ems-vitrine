export const MAX_QUANTITY = 20;
export const MAX_LINES = 50;

/** Le panier ne retient que des quantités : titres et prix viennent toujours du CMS. */
export type Cart = Readonly<Record<string, number>>;

export interface CatalogueOffer {
  slug: string;
  title: string;
  priceCents: number;
}

export interface CartLine extends CatalogueOffer {
  quantity: number;
  totalCents: number;
}

export interface CartSummary {
  lines: CartLine[];
  /** Offres présentes dans le panier mais retirées du catalogue. */
  unavailable: string[];
  count: number;
  totalCents: number;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function clampQuantity(quantity: number): number {
  return Math.min(MAX_QUANTITY, Math.max(0, Math.trunc(quantity)));
}

/** Relit un panier enregistré en ignorant tout ce qui n'a pas la forme attendue. */
export function parseCart(raw: string | null): Cart {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};

  const entries = Object.entries(value as Record<string, unknown>)
    .filter(
      (entry): entry is [string, number] =>
        SLUG_PATTERN.test(entry[0]) && Number.isFinite(entry[1]),
    )
    .map(([slug, quantity]) => [slug, clampQuantity(quantity)] as const)
    .filter(([, quantity]) => quantity > 0)
    .slice(0, MAX_LINES);
  return Object.fromEntries(entries);
}

export function setQuantity(cart: Cart, slug: string, quantity: number): Cart {
  const next = clampQuantity(quantity);
  if (next === 0) {
    return Object.fromEntries(Object.entries(cart).filter(([key]) => key !== slug));
  }
  if (!(slug in cart) && Object.keys(cart).length >= MAX_LINES) return cart;
  return { ...cart, [slug]: next };
}

export function addToCart(cart: Cart, slug: string, quantity = 1): Cart {
  return setQuantity(cart, slug, (cart[slug] ?? 0) + quantity);
}

export function countItems(cart: Cart): number {
  return Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
}

export function summarize(cart: Cart, catalogue: readonly CatalogueOffer[]): CartSummary {
  const bySlug = new Map(catalogue.map((offer) => [offer.slug, offer]));
  const lines: CartLine[] = [];
  const unavailable: string[] = [];

  for (const [slug, quantity] of Object.entries(cart)) {
    const offer = bySlug.get(slug);
    if (offer) lines.push({ ...offer, quantity, totalCents: offer.priceCents * quantity });
    else unavailable.push(slug);
  }
  return {
    lines,
    unavailable,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    totalCents: lines.reduce((sum, line) => sum + line.totalCents, 0),
  };
}
