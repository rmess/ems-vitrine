"""Nettoie la lumière calculée et l'enregistre en images légères : python lumiere.py <dossier> <sortie>"""
import sys

import cv2
import numpy as np
from PIL import Image

# À garder identiques dans src/scripts/city/materials.ts.
MAXIMUM, PUISSANCE = 4.0, 2.6

dossier, sortie = sys.argv[1:3]
places = np.load(f"{dossier}/places.npy")


def lisser(code):
    """Retire le grain du calcul, face par face pour ne pas mélanger deux surfaces."""
    propre = code.copy()
    for x, y, w, h in places:
        if min(w, h) < 6:
            continue
        zone = code[y + 1 : y + h - 1, x + 1 : x + w - 1]
        net = cv2.medianBlur(zone.copy(), 3)
        net = cv2.bilateralFilter(net, 9, 0.05, 3.0, borderType=cv2.BORDER_REPLICATE)
        propre[y : y + h, x : x + w] = cv2.copyMakeBorder(net, 1, 1, 1, 1, cv2.BORDER_REPLICATE)
    return propre


for nom in ("soir", "nuit"):
    lumiere = np.load(f"{dossier}/{nom}.npy").astype(np.float32)
    code = np.clip(lumiere / MAXIMUM, 0, 1) ** (1 / PUISSANCE)
    code = lisser(code.astype(np.float32))
    image = Image.fromarray((code * 255 + 0.5).astype(np.uint8))
    image.save(f"{sortie}/{nom}.webp", quality=88, method=6)
    image.resize((2048, 2048), Image.Resampling.BOX).save(f"{sortie}/{nom}-petit.webp", quality=86, method=6)
