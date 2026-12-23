# EMS Vitrine

Site vitrine et boutique multi-activités, construit avec [EmDash](https://emdashcms.com/) et Astro.
Les visiteurs parcourent les activités, remplissent un panier et envoient une demande de
réservation. Aucun paiement n'est encaissé en ligne.

## Démarrer en local

Il faut Node.js 22.23.4 ou plus récent (24 conseillé).

```bash
npm install
npm run setup   # crée .env et le contenu d'exemple
npm run dev
```

- Site : <http://localhost:4321>
- Administration : <http://localhost:4321/_emdash/admin>. La première visite crée votre compte
  administrateur avec une clé d'accès (Touch ID, par exemple).

## Modifier le contenu

Tout se fait dans l'administration :

| Menu                | Contenu                                                              |
| ------------------- | -------------------------------------------------------------------- |
| Activités           | Nom, présentation, ordre, affiche ou photo                           |
| Offres              | Prix, unité, durée, lieu, activité liée, mise en avant sur l'accueil |
| Pages               | À propos, mentions légales                                           |
| Commandes, Messages | Demandes reçues, suivi du statut, suppression des données            |
| Settings            | Nom du site et slogan, affiché en grand sur l'accueil                |

Les activités, tarifs et textes fournis sont des exemples à remplacer.

## Commandes utiles

| Commande           | Rôle                                          |
| ------------------ | --------------------------------------------- |
| `npm run check`    | Lint, types, tests unitaires et compilation   |
| `npm run test:e2e` | Tests navigateur, sur une base séparée        |
| `npm run format`   | Mise en forme du code                         |
| `npm start`        | Lance la version compilée par `npm run build` |

Pour les tests navigateur, installez Chromium une fois : `npx playwright install chromium`.

## Organisation

- `seed/seed.json` : modèle de contenu et exemples, appliqués une seule fois à une base neuve
- `src/lib` : panier, montants, lecture du catalogue
- `src/plugins/commandes` : plugin EmDash qui valide et enregistre commandes et messages. Il relit
  les prix dans le CMS et refuse un total qui ne correspond pas.
- `data.db`, `uploads/` et `.env` restent sur votre machine. Sauvegardez-les ensemble.

## Avant une mise en ligne

- Compléter les mentions légales et la durée de conservation des données
- Limiter le nombre de demandes par visiteur sur les deux formulaires
- Brancher l'envoi d'e-mails : aujourd'hui, les demandes sont visibles uniquement dans l'admin
- Ajouter un prestataire de paiement si vous voulez encaisser en ligne
