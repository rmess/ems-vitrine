# Scènes 3D

`scenes.py` décrit les trois séquences de l'accueil et la rue de fin de page (Blender en Python).

```bash
pip install bpy==5.3.1                 # Python 3.13
python scenes.py coffret images 1440 810 32 0 0.5 1
```

Arguments : scène (`vitrine`, `coffret`, `telephone`, `rue`), dossier de sortie, largeur, hauteur,
échantillons, puis les instants à calculer, de 0 à 1. Le site attend 37 images par séquence, en WebP,
dans `public/film/<scène>` (1440 px) et une sur deux dans `public/film/<scène>-mobile` (960 px).

L'écran du téléphone vient de `ecran.html`, photographié en `ecran.png` à côté du script. Il utilise
`fauteuil.webp`, un recadrage de la scène `vitrine`.
