# Images de la scène 3D

La scène est calculée en direct par le navigateur. Seules ses images sont préparées ici.

```bash
node design/photographier.mjs   # écrans des objets, depuis design/ecrans → src/assets/scene
node design/affiches.mjs        # images fixes de chaque offre → src/assets/affiches
```

Relancez les deux après avoir changé une maquette, et la seconde après avoir changé un objet, une
matière ou un trajet dans `src/scripts/scene`.

Dans `site.html`, chaque élément `data-layer` devient une plaque de la page qui s'assemble. Sa place
est enregistrée dans `src/assets/scene/site.json`.

Les marques Onde, Halo et Sentier sont imaginaires.
