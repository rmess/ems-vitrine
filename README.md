# EMS Vitrine

Site d'un studio web et mobile, avec trois offres (site vitrine, site e-commerce, app mobile), construit avec [EmDash](https://emdashcms.com/) et Astro.
Les visiteurs parcourent les offres et décrivent leur projet dans un formulaire. Le site n'affiche
aucun prix.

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

## Essayer sur un téléphone

Le téléphone et l'ordinateur doivent être sur le même Wi-Fi.

```bash
npm run phone
```

La commande compile le site et affiche l'adresse à ouvrir sur le téléphone. Ctrl + C pour arrêter.

## Modifier le contenu

Tout se fait dans l'administration :

| Menu                 | Contenu                                               |
| -------------------- | ----------------------------------------------------- |
| Offres               | Nom, accroche, délai, visuel, ordre                   |
| Questions fréquentes | Questions de l'accueil                                |
| Pages                | À propos, mentions légales                            |
| Messages             | Demandes reçues, suppression des données              |
| Settings             | Nom du site et slogan, affiché en grand sur l'accueil |

Les délais et textes fournis sont des exemples à remplacer.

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
- `src/lib` : lecture des offres, calculs de la scène 3D
- `src/scripts/journey.ts` : relie la scène 3D au défilement, à la souris et au choix de couleur.
- `src/scripts/scene` : la scène elle-même (Three.js). `shapes.ts` construit les formes, `objects.ts`
  les assemble, `materials.ts` dessine les deux versions, plan et réel, et `tracks.ts` règle les
  trajets. Elle suppose les trois offres dans leur ordre d'origine ; sinon, ou sans carte graphique,
  ou avec « réduire les animations », des images fixes prennent sa place.
- `design` : maquettes affichées sur les objets et images fixes (voir `design/README.md`).
- `src/plugins/messages` : plugin EmDash qui valide et enregistre les messages du formulaire.
- `data-epure.db`, `uploads/` et `.env` restent sur votre machine. Sauvegardez-les ensemble.

## Avant une mise en ligne

- Compléter les mentions légales et la durée de conservation des données
- Limiter le nombre de demandes par visiteur sur le formulaire
- Brancher l'envoi d'e-mails : aujourd'hui, les demandes sont visibles uniquement dans l'admin
