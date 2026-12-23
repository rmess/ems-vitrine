"""Convertit les rendus de scenes.py en images pour le site.

    pip install pillow opencv-python-headless
    python design/export.py <dossier des rendus>

Attend 145 images 2560 x 1440 par scène, aux instants i / 144. Pour la vitrine, un simple
travelling, les images impaires peuvent manquer : elles sont calculées à partir des voisines.
"""

import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

RENDERS = Path(sys.argv[1])
SITE = Path(__file__).resolve().parent.parent
FOCUS = {"vitrine": 0.73, "coffret": 0.69, "telephone": 0.69}


def render(scene, index):
    return RENDERS / f"{scene}-{round(round(index / 144, 4) * 1000):04d}.png"


def between(a, b):
    """Image à mi-chemin de deux autres, par estimation du mouvement."""
    gray = [cv2.cvtColor(image, cv2.COLOR_RGB2GRAY) for image in (a, b)]
    flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    height, width = gray[0].shape
    x, y = np.meshgrid(np.arange(width, dtype=np.float32), np.arange(height, dtype=np.float32))
    halves = []
    for image, start, end in ((a, 0, 1), (b, 1, 0)):
        move = flow.calc(gray[start], gray[end], None) / 2
        halves.append(
            cv2.remap(
                image,
                x - move[..., 0],
                y - move[..., 1],
                cv2.INTER_CUBIC,
                borderMode=cv2.BORDER_REPLICATE,
            ).astype(np.float32)
        )
    return np.clip((halves[0] + halves[1]) / 2, 0, 255).astype(np.uint8)


def load(scene, index):
    path = render(scene, index)
    if path.exists():
        return Image.open(path).convert("RGB")
    if scene != "vitrine" or index % 2 == 0:
        raise FileNotFoundError(path)
    neighbours = [np.asarray(load(scene, index + step)) for step in (-1, 1)]
    return Image.fromarray(between(*neighbours))


def square(image, focus):
    """Carré centré sur le sujet, pour les écrans étroits."""
    width, height = image.size
    left = min(max(round(width * focus - height / 2), 0), width - height)
    return image.crop((left, 0, left + height, height))


def save(image, path, size, quality):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.resize(size, Image.Resampling.LANCZOS).save(path, quality=quality, method=6)


def export(job):
    scene, index = job
    image = load(scene, index)
    if image.size != (2560, 1440):
        raise ValueError(f"{render(scene, index)} : {image.size}")
    film = SITE / "public" / "film" / scene
    save(image, film / "grand" / f"{index:03d}.webp", (2560, 1440), 86)
    save(image, film / "moyen" / f"{index:03d}.webp", (1600, 900), 86)
    if index % 2 == 0:
        path = film / "mobile" / f"{index // 2:03d}.webp"
        save(square(image, FOCUS[scene]), path, (1080, 1080), 82)
    if index == 144:
        assets = SITE / "src" / "assets"
        save(image, assets / f"{scene}.webp", (2560, 1440), 86)
        save(image, assets / f"{scene}-petit.webp", (960, 540), 84)


with ThreadPoolExecutor(4) as pool:
    list(pool.map(export, [(scene, index) for scene in FOCUS for index in range(145)]))
save(Image.open(RENDERS / "rue-1000.png").convert("RGB"), SITE / "src/assets/rue.webp", (2560, 1440), 86)
