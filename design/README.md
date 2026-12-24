# La rue

La rue de l'accueil est construite en Python avec Blender. Sa lumière, au crépuscule et la nuit, est
calculée une fois pour toutes, puis affichée en direct par le navigateur.

```bash
pip install bpy==5.3.1 fonttools brotli pillow opencv-python-headless   # Python 3.13
npm install                                                             # polices et navigateur

python design/rue/ville.py cuire rendus 4096 64      # formes et lumière, environ 1 h sur 4 cœurs
python design/rue/lumiere.py rendus src/assets/city  # images légères
cp rendus/ville.bin src/assets/city/
node design/affiches.mjs                             # images fixes de l'accueil et des étapes

node design/rue/telephone.mjs                        # écran du téléphone
python design/rue/ville.py photo colis.png colis 1800 1125 96
```

| Fichier      | Contenu                                                                   |
| ------------ | ------------------------------------------------------------------------- |
| `briques.py` | Formes de base, mobilier de rue, arbres, véhicules                        |
| `maisons.py` | Façades, toits, devantures, et la boutique avec son intérieur             |
| `ville.py`   | Plan du quartier, éclairage, calcul, photos `vitrine` `colis` `telephone` |
| `lumiere.py` | Nettoyage et codage de la lumière                                         |

La moindre modification des formes demande de recalculer la lumière : les deux fichiers vont
ensemble. Pour un essai rapide, `cuire rendus 2048 16`.

Maison Halo est une enseigne imaginaire. Les photos des offres sont enregistrées en WebP dans
`src/assets/offres`, sous le nom de leur offre.
