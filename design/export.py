"""Convertit les rendus de scenes.py en images pour le site.

    pip install pillow
    python design/export.py <dossier des rendus>

Le dossier contient `hd` (121 images 2880 x 1440 par scène), `tel` (61 images 1080 x 1920 par
scène) et `fam` (l'image de groupe).
"""

import shutil
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

RENDERS = Path(sys.argv[1])
SITE = Path(__file__).resolve().parent.parent
ASSETS = SITE / "src" / "assets"
SCENES = ("rideau", "casque", "duo")
WIDE, TALL = ("hd", 121, (2880, 1440)), ("tel", 61, (1080, 1920))


def load(scene, index, version):
    folder, count, size = version
    path = RENDERS / folder / f"{scene}-{round(round(index / (count - 1), 4) * 1000):04d}.png"
    image = Image.open(path).convert("RGB")
    if image.size != size:
        raise ValueError(f"{path} : {image.size}")
    return image


def save(image, path, size=None, quality=86):
    path.parent.mkdir(parents=True, exist_ok=True)
    if size and size != image.size:
        image = image.resize(size, Image.Resampling.LANCZOS)
    image.save(path, quality=quality, method=6)


def export(job):
    scene, index, version = job
    image = load(scene, index, version)
    film = SITE / "public" / "film" / scene
    last = index == version[1] - 1
    if version == TALL:
        save(image, film / "mobile" / f"{index:03d}.webp", quality=84)
        if last:
            save(image, ASSETS / f"{scene}-haut.webp", quality=88)
        return
    save(image, film / "grand" / f"{index:03d}.webp")
    save(image, film / "moyen" / f"{index:03d}.webp", (1800, 900))
    if last:
        save(image, ASSETS / f"{scene}.webp", quality=88)
        save(image, ASSETS / f"{scene}-petit.webp", (1200, 600))


if __name__ == "__main__":
    # Aucune image d'une séquence précédente ne doit rester.
    shutil.rmtree(SITE / "public" / "film", ignore_errors=True)
    save(Image.open(RENDERS / "fam" / "famille-1000.png").convert("RGB"), ASSETS / "famille.webp", quality=88)
    jobs = [(scene, index, version) for version in (WIDE, TALL) for scene in SCENES for index in range(version[1])]
    with ProcessPoolExecutor(4) as pool:
        list(pool.map(export, jobs))
