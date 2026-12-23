import { z } from "zod";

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

export const messageInput = z.object({
  /** Générée par le navigateur : renvoyer le même message ne crée pas de doublon. */
  requestId: z.uuid(),
  name,
  email,
  /** Offre choisie dans le formulaire, vide si le visiteur hésite. */
  offer: z.string().trim().max(200).default(""),
  message: z
    .string()
    .trim()
    .min(10, "Décrivez votre demande en quelques mots (10 caractères minimum).")
    .max(5000, "Ce message dépasse 5000 caractères."),
  /** Champ piège, invisible pour les visiteurs : seul un robot le remplit. */
  website: z.string().max(0).default(""),
});

export interface Message {
  createdAt: string;
  name: string;
  email: string;
  offer: string;
  message: string;
}
