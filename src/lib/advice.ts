import type { Motif } from "./catalogue";

/** Besoins proposés par le guide de l'accueil, et l'offre qui répond à chacun. */
export const NEEDS = [
  { id: "presenter", label: "Présenter mon activité", offer: "vitrine" },
  { id: "trouver", label: "Être trouvé sur Google", offer: "vitrine" },
  { id: "vendre", label: "Vendre mes produits en ligne", offer: "ecommerce" },
  { id: "commandes", label: "Suivre mes commandes et mon stock", offer: "ecommerce" },
  { id: "notifier", label: "Envoyer des notifications", offer: "mobile" },
  { id: "quotidien", label: "Servir mes clients chaque jour", offer: "mobile" },
] as const satisfies readonly { id: string; label: string; offer: Motif }[];

export interface Advice {
  start: Motif;
  /** Ce qui peut venir ensuite. */
  next: Motif | null;
}

/**
 * Une boutique présente aussi l'activité : elle remplace le site vitrine. Une app complète un site,
 * et passe donc en second dès qu'un autre besoin est coché.
 */
export function advise(chosen: readonly string[]): Advice {
  const wants = new Set(NEEDS.filter(({ id }) => chosen.includes(id)).map(({ offer }) => offer));
  const site = wants.has("ecommerce") ? "ecommerce" : wants.has("vitrine") ? "vitrine" : null;
  if (!wants.has("mobile")) return { start: site ?? "vitrine", next: null };
  return site ? { start: site, next: "mobile" } : { start: "mobile", next: null };
}
