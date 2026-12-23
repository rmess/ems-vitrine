import { z } from "zod";
import { MAX_LINES, MAX_QUANTITY } from "../../lib/cart";
import { eurosToCents } from "../../lib/money";

export const ORDER_STATUSES = ["nouvelle", "confirmée", "terminée", "annulée"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const name = z
  .string()
  .trim()
  .min(2, "Indiquez votre nom (2 caractères minimum).")
  .max(120, "Ce nom est trop long (120 caractères maximum).");
const email = z
  .string()
  .trim()
  .max(254, "Cette adresse e-mail est trop longue.")
  .pipe(z.email("Indiquez une adresse e-mail valide, par exemple nom@exemple.fr."));
const phone = z
  .string()
  .trim()
  .max(30, "Ce numéro est trop long.")
  .regex(/^(?:\+?[\d\s().-]{6,})?$/, "Indiquez un numéro de téléphone valide, ou laissez vide.")
  .default("");
/** Champ piège, invisible pour les visiteurs : seul un robot le remplit. */
const trap = z.string().max(0).default("");

export const orderInput = z.object({
  /** Générée par le navigateur : renvoyer la même demande ne crée pas de doublon. */
  requestId: z.uuid(),
  name,
  email,
  phone,
  note: z.string().trim().max(2000, "Ce message dépasse 2000 caractères.").default(""),
  website: trap,
  expectedTotalCents: z.int().nonnegative(),
  items: z
    .array(
      z.object({
        slug: z.string().min(1).max(200),
        quantity: z.int().min(1).max(MAX_QUANTITY),
      }),
    )
    .min(1, "Votre panier est vide.")
    .max(MAX_LINES)
    .refine((items) => new Set(items.map((item) => item.slug)).size === items.length, {
      message: "Une offre apparaît deux fois dans le panier.",
    }),
});
export type OrderInput = z.infer<typeof orderInput>;

export const messageInput = z.object({
  requestId: z.uuid(),
  name,
  email,
  message: z
    .string()
    .trim()
    .min(10, "Décrivez votre demande en quelques mots (10 caractères minimum).")
    .max(5000, "Ce message dépasse 5000 caractères."),
  website: trap,
});
export type MessageInput = z.infer<typeof messageInput>;

export interface OrderLine {
  slug: string;
  title: string;
  quantity: number;
  unitCents: number;
}

export interface Order {
  reference: string;
  status: OrderStatus;
  createdAt: string;
  name: string;
  email: string;
  phone: string;
  note: string;
  lines: OrderLine[];
  totalCents: number;
}

export interface Message {
  createdAt: string;
  name: string;
  email: string;
  message: string;
}

/** Offre publiée, telle que lue dans le CMS. */
export interface PublishedOffer {
  slug: string;
  title: string;
  priceEuros: number;
}

export type OrderResult =
  | { ok: true; order: Order }
  | { ok: false; reason: "unavailable"; slugs: string[] }
  | { ok: false; reason: "price-changed"; totalCents: number };

export function orderReference(requestId: string): string {
  return `EMS-${requestId.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

/**
 * Construit la commande à partir des prix du CMS. Le total envoyé par le
 * navigateur sert uniquement à vérifier que le client a vu le bon montant.
 */
export function buildOrder(
  input: OrderInput,
  offers: readonly PublishedOffer[],
  now: Date,
): OrderResult {
  const bySlug = new Map(offers.map((offer) => [offer.slug, offer]));
  const slugs = input.items.map((item) => item.slug).filter((slug) => !bySlug.has(slug));
  if (slugs.length > 0) return { ok: false, reason: "unavailable", slugs };

  const lines = input.items.flatMap((item): OrderLine[] => {
    const offer = bySlug.get(item.slug);
    if (!offer) return [];
    return [
      {
        slug: offer.slug,
        title: offer.title,
        quantity: item.quantity,
        unitCents: eurosToCents(offer.priceEuros),
      },
    ];
  });
  const totalCents = lines.reduce((sum, line) => sum + line.unitCents * line.quantity, 0);
  if (totalCents !== input.expectedTotalCents) {
    return { ok: false, reason: "price-changed", totalCents };
  }

  return {
    ok: true,
    order: {
      reference: orderReference(input.requestId),
      status: "nouvelle",
      createdAt: now.toISOString(),
      name: input.name,
      email: input.email,
      phone: input.phone,
      note: input.note,
      lines,
      totalCents,
    },
  };
}
