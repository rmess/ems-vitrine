"""Convertit les rendus de scenes.py en images pour le site.

    pip install pillow numpy
    python design/export.py <dossier des rendus>

Attend 145 images 2560 x 1440 par scène, à fond transparent, aux instants i / 144.
"""

import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RENDERS = Path(sys.argv[1])
SITE = Path(__file__).resolve().parent.parent
WIDTH, HEIGHT, LAST = 2560, 1440, 144
# Les mêmes couleurs que --grey, --white et --black dans src/styles/global.css.
SCENES = {"ordinateur": (245, 245, 247), "casque": (255, 255, 255), "duo": (0, 0, 0)}


def fade(size, start, end):
    """1 au centre, 0 aux bords : l'ombre au sol s'éteint avant la fin de l'image."""
    x = np.abs(np.linspace(-1, 1, size))
    k = np.clip((end - x) / (end - start), 0, 1)
    return k * k * (3 - 2 * k)


# Colonnes : l'objet tient entre 22 % et 78 % de la largeur. Lignes : il s'arrête à 95 %.
SHADOW = fade(WIDTH, 0.56, 0.74)[None, :] * np.where(
    np.arange(HEIGHT) < HEIGHT / 2, 1, fade(HEIGHT, 0.915, 0.995)
)[:, None]


def load(scene, index):
    path = RENDERS / f"{scene}-{round(round(index / LAST, 4) * 1000):04d}.png"
    image = Image.open(path).convert("RGBA")
    if image.size != (WIDTH, HEIGHT):
        raise ValueError(f"{path} : {image.size}")
    pixels = np.asarray(image, dtype=np.float32)
    # L'objet est opaque ; ce qui ne l'est pas est de l'ombre, sauf son contour, loin des bords.
    alpha = pixels[..., 3] / 255
    pixels = pixels.copy()
    pixels[..., 3] = 255 * np.where(alpha < 0.97, alpha * SHADOW, alpha)
    return Image.fromarray(np.round(pixels).astype(np.uint8), "RGBA")


def flatten(image, scene):
    """Pose l'image sur le fond exact de la page."""
    page = Image.new("RGBA", image.size, (*SCENES[scene], 255))
    page.alpha_composite(image)
    return page.convert("RGB")


def save(image, path, size, quality):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.resize(size, Image.Resampling.LANCZOS).save(path, quality=quality, method=6)


def export(job):
    scene, index = job
    image = flatten(load(scene, index), scene)
    film = SITE / "public" / "film" / scene
    save(image, film / "grand" / f"{index:03d}.webp", (WIDTH, HEIGHT), 86)
    save(image, film / "moyen" / f"{index:03d}.webp", (1600, 900), 86)
    if index % 2 == 0:
        left = (WIDTH - HEIGHT) // 2
        square = image.crop((left, 0, left + HEIGHT, HEIGHT))
        save(square, film / "mobile" / f"{index // 2:03d}.webp", (1080, 1080), 82)
    if index == LAST:
        assets = SITE / "src" / "assets"
        save(image, assets / f"{scene}.webp", (WIDTH, HEIGHT), 88)
        save(image, assets / f"{scene}-petit.webp", (960, 540), 84)


def family():
    """Les trois appareils côte à côte, sur le gris des tuiles."""
    width, height = 2200, 860
    group = Image.new("RGBA", (width, height), (*SCENES["ordinateur"], 255))
    # scène, échelle, centre horizontal, ligne du bas
    for scene, scale, center, floor in (
        ("ordinateur", 0.8, 0.5, 0.88),
        ("casque", 0.47, 0.18, 0.94),
        ("duo", 0.4, 0.82, 0.94),
    ):
        image = load(scene, LAST)
        solid = image.getchannel("A").point(lambda a: 255 if a > 250 else 0).getbbox()
        image = image.resize((round(WIDTH * scale), round(HEIGHT * scale)), Image.Resampling.LANCZOS)
        left, _, right, bottom = (value * scale for value in solid)
        place = (round(width * center - (left + right) / 2), round(height * floor - bottom))
        if scene == "duo":
            # Rendu sans sol : on lui dessine une ombre de contact.
            shadow = Image.new("RGBA", group.size)
            y = height * floor
            x = width * center
            half = (right - left) * 0.48
            ImageDraw.Draw(shadow).ellipse((x - half, y - 9, x + half, y + 14), fill=(0, 0, 0, 120))
            group.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(11)))
        layer = Image.new("RGBA", group.size)
        layer.paste(image, place)
        group.alpha_composite(layer)
    save(group.convert("RGB"), SITE / "src" / "assets" / "famille.webp", group.size, 88)


if __name__ == "__main__":
    family()
    with ProcessPoolExecutor(4) as pool:
        list(pool.map(export, [(scene, index) for scene in SCENES for index in range(LAST + 1)]))
