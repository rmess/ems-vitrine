# Scènes 3D

`scenes.py` décrit les trois séquences de l'accueil et la rue de fin de page (Blender en Python).
`export.py` convertit ses rendus en images pour le site.

```bash
pip install bpy==5.3.1 pillow opencv-python-headless    # Python 3.13
cd design
python scenes.py coffret rendus 2560 1440 12 0 0.5 1
python export.py rendus
```

Arguments de `scenes.py` : scène (`vitrine`, `coffret`, `telephone`, `rue`), dossier de sortie,
largeur, hauteur, échantillons, puis les instants à calculer, de 0 à 1.

`export.py` attend des rendus de 2560 × 1440 :

- 145 par séquence, aux instants 0, 1/144, 2/144… jusqu'à 1, arrondis à quatre décimales. Pour
  `vitrine`, une image sur deux suffit : les autres sont calculées à partir de leurs voisines.
- la `rue` à l'instant 1, avec 24 échantillons.

Il remplit `src/assets` et, pour chaque séquence, trois dossiers de `public/film/<scène>` :

| Dossier  | Taille      | Images |
| -------- | ----------- | ------ |
| `grand`  | 2560 × 1440 | 145    |
| `moyen`  | 1600 × 900  | 145    |
| `mobile` | 1080 × 1080 | 73     |

L'écran du téléphone vient de `ecran.html`, photographié en `ecran.png` à côté du script. Il utilise
`fauteuil.webp`, un recadrage de la scène `vitrine`.
