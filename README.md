# EMS Vitrine

Site d'un studio web et mobile, avec trois offres (site vitrine, site e-commerce, app mobile), construit avec [EmDash](https://emdashcms.com/) et Astro.
Les visiteurs parcourent les offres, remplissent un panier et envoient une demande de
devis. Aucun paiement n'est encaissé en ligne.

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

| Menu                 | Contenu                                                   |
| -------------------- | --------------------------------------------------------- |
| Offres               | Prix, délai, accroche, visuel, ordre                      |
| Questions fréquentes | Questions de l'accueil                                    |
| Pages                | À propos, mentions légales                                |
| Commandes, Messages  | Demandes reçues, suivi du statut, suppression des données |
| Settings             | Nom du site et slogan, affiché en grand sur l'accueil     |

Les tarifs, délais et textes fournis sont des exemples à remplacer.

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
- `src/scripts/film.ts` : fait avancer les séquences de `public/film` avec le défilement. Avec
  « réduire les animations », des images fixes les remplacent et rien n'est téléchargé.
- `src/scripts/film-worker.ts` : charge et dessine ces images à part, pour que la page reste fluide.
- `design` : scènes 3D des séquences et conversion en images (voir `design/README.md`).
- `src/plugins/commandes` : plugin EmDash qui valide et enregistre commandes et messages. Il relit
  les prix dans le CMS et refuse un total qui ne correspond pas.
- `data-studio.db`, `uploads/` et `.env` restent sur votre machine. Sauvegardez-les ensemble.

## Avant une mise en ligne

- Compléter les mentions légales et la durée de conservation des données
- Limiter le nombre de demandes par visiteur sur les deux formulaires
- Brancher l'envoi d'e-mails : aujourd'hui, les demandes sont visibles uniquement dans l'admin
- Ajouter un prestataire de paiement si vous voulez encaisser en ligne
