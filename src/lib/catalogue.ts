import { getEmDashCollection } from "emdash";
import type { Offre } from "../../emdash-env";

export type Motif = Offre["motif"];

export interface Offer {
  id: string;
  slug: string;
  title: string;
  hook: string;
  summary: string;
  motif: Motif;
  duration: string | undefined;
}

const PAGE_LIMIT = 100;

export function toOffer(data: Offre): Offer | undefined {
  if (!data.slug) return undefined;
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    hook: data.accroche,
    summary: data.resume,
    motif: data.motif,
    duration: data.duree,
  };
}

/** Toutes les offres publiées, y compris au-delà de la première page de résultats. */
export async function listOffers(): Promise<Offer[]> {
  const offers: Offer[] = [];
  let cursor: string | undefined;
  do {
    const page = await getEmDashCollection("offres", {
      orderBy: { ordre: "asc" },
      limit: PAGE_LIMIT,
      ...(cursor ? { cursor } : {}),
    });
    if (page.error) throw page.error;
    for (const { data } of page.entries) {
      const offer = toOffer(data);
      if (offer) offers.push(offer);
    }
    cursor = page.nextCursor;
  } while (cursor);
  return offers;
}
