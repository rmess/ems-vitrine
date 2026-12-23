# Scènes 3D

`scenes.py` décrit les trois séquences de l'accueil (Blender en Python), `ecrans` le contenu des
écrans, et `export.py` convertit les rendus en images pour le site.

```bash
npm install                                  # à la racine, pour photographier les écrans
node design/ecrans/photographier.mjs
pip install bpy==5.3.1 pillow numpy          # Python 3.13
python design/scenes.py duo rendus 2560 1440 12 0 0.5 1
python design/export.py rendus
```

Arguments de `scenes.py` : scène, dossier de sortie, largeur, hauteur, échantillons, puis les
instants à calculer, de 0 à 1.

| Scène        | Offre           | Fond    |
| ------------ | --------------- | ------- |
| `ordinateur` | Site vitrine    | #f5f5f7 |
| `casque`     | Site e-commerce | #ffffff |
| `duo`        | App mobile      | #000000 |

`export.py` attend 145 rendus de 2560 × 1440 par scène, aux instants 0, 1/144, 2/144… jusqu'à 1,
arrondis à quatre décimales. Leur fond est transparent : l'export pose la couleur exacte de la page,
la même que dans `src/styles/global.css`. Il remplit `src/assets` et, pour chaque séquence, trois
dossiers de `public/film/<scène>` :

| Dossier  | Taille      | Images |
| -------- | ----------- | ------ |
| `grand`  | 2560 × 1440 | 145    |
| `moyen`  | 1600 × 900  | 145    |
| `mobile` | 1080 × 1080 | 73     |

Les marques Onde, Halo et Sentier sont imaginaires. Le téléphone pliant reprend les proportions d'un
iPhone Duo, sans logo.
