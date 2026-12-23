import { getEmDashCollection, getEmDashReferences } from "emdash";
import type { Activite, Offre } from "../../emdash-env";
import type { CatalogueOffer } from "./cart";
import { eurosToCents } from "./money";

export type Motif = Activite["motif"];

export interface Offer extends CatalogueOffer {
  id: string;
  summary: string;
  unit: string;
  duration: string | undefined;
  place: string | undefined;
  featured: boolean;
  activity: { slug: string; title: string; motif: Motif } | undefined;
}

const PAGE_LIMIT = 100;

export async function listActivities() {
  const { entries, error } = await getEmDashCollection("activites", {
    orderBy: { ordre: "asc" },
    limit: PAGE_LIMIT,
  });
  if (error) throw error;
  return entries;
}

export function toOffer(data: Offre, activity: Activite | undefined): Offer | undefined {
  if (!data.slug) return undefined;
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    summary: data.resume,
    priceCents: eurosToCents(data.prix),
    unit: data.unite,
    duration: data.duree,
    place: data.lieu,
    featured: data.vedette ?? false,
    activity: activity?.slug
      ? { slug: activity.slug, title: activity.title, motif: activity.motif }
      : undefined,
  };
}

export async function getActivityOf(offerId: string): Promise<Activite | undefined> {
  const { entries, error } = await getEmDashReferences<Activite>("offres", offerId, "activite", {
    limit: 1,
  });
  if (error) throw error;
  return entries[0]?.data;
}

/** Toutes les offres publiées, y compris au-delà de la première page de résultats. */
export async function listOffers(): Promise<Offer[]> {
  const offers: Offer[] = [];
  let cursor: string | undefined;
  do {
    const page = await getEmDashCollection("offres", {
      orderBy: { title: "asc" },
      limit: PAGE_LIMIT,
      ...(cursor ? { cursor } : {}),
    });
    if (page.error) throw page.error;
    // EmDash ne charge pas les références d'une liste : une petite requête par offre.
    const activities = await Promise.all(page.entries.map(({ data }) => getActivityOf(data.id)));
    page.entries.forEach(({ data }, index) => {
      const offer = toOffer(data, activities[index]);
      if (offer) offers.push(offer);
    });
    cursor = page.nextCursor;
  } while (cursor);
  return offers;
}
