# Scènes 3D

`scenes.py` décrit les séquences de l'accueil (Blender en Python), `ecrans` le contenu des écrans,
et `export.py` convertit les rendus en images pour le site.

```bash
npm install                                  # à la racine, pour photographier les écrans
node design/ecrans/photographier.mjs
pip install bpy==5.3.1 pillow                # Python 3.13
python design/scenes.py rideau rendus/hd 2880 1440 8 0 0.5 1
python design/export.py rendus
```

Arguments de `scenes.py` : scène, dossier de sortie, largeur, hauteur, échantillons, puis les
instants à calculer, de 0 à 1. Une image plus haute que large prend le cadrage vertical.

| Scène     | Offre           | Pièce    | Ce qui se passe                            |
| --------- | --------------- | -------- | ------------------------------------------ |
| `rideau`  | Site vitrine    | Émeraude | Un rideau de velours dévoile un site       |
| `casque`  | Site e-commerce | Grenat   | Un casque sort de l'écran d'une boutique   |
| `duo`     | App mobile      | Saphir   | Un téléphone pliant s'ouvre comme un livre |
| `famille` | (image fixe)    | Émeraude | Les trois objets réunis                    |

`export.py` lit trois dossiers, dont les instants sont régulièrement espacés de 0 à 1 :

| Rendus | Taille      | Images par scène | Devient, dans `public/film/<scène>`     |
| ------ | ----------- | ---------------- | --------------------------------------- |
| `hd`   | 2880 × 1440 | 121              | `grand`, et `moyen` réduit à 1800 × 900 |
| `tel`  | 1080 × 1920 | 61               | `mobile`                                |
| `fam`  | 2400 × 1000 | 1 (instant 1)    | `src/assets/famille.webp`               |

Il remplit aussi `src/assets` avec la dernière image de chaque scène. Les couleurs de fond des pages
(`--emeraude`, `--grenat`, `--saphir` dans `src/styles/global.css`) prolongent celles des pièces.

Les marques Onde, Halo et Sentier sont imaginaires. Le téléphone pliant reprend les proportions d'un
iPhone Duo, sans logo.
