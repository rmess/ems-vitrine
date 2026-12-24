"""Bâtiments de la rue. Chacun est construit face à -y, son coin avant gauche en (0, 0)."""
import math
import os
import tempfile

import bpy
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from mathutils import Vector

from briques import FENETRE, LAMPE, MATIERE, VERRE, teinte

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ENDUITS = ["#cbb89c", "#bfa88a", "#d6c7ae", "#a98d73", "#b9a596", "#c4b3a3", "#96806c", "#b08a70", "#ccc3b4"]
BOISERIES = ["#22343a", "#3a2622", "#1f2b24", "#2c2f38", "#4a3a2a", "#51322c"]
VOLETS = ["#5b6a6a", "#6d7a6b", "#7a6a58", "#4c5a66", "#8a8576"]
ZINC, TUILE, PIERRE = teinte("#59606a"), teinte("#7d4a38"), teinte("#cfc4b2")
SOMBRE = teinte("#10151b")


def fenetre(b, at, w, rnd, cadre, precis, volets=None):
    """Remplit une ouverture : vitre, cadre, appui et volets."""
    a0, b0, a1, b1 = w
    b.numero += 1
    b.face([at(a0, b0, 0.15), at(a1, b0, 0.15), at(a1, b1, 0.15), at(a0, b1, 0.15)], SOMBRE, FENETRE, traits=True, numero=rnd.randint(1, 255))
    e = 0.055
    m = (a0 + a1) / 2
    barres = [(a0, b0, a0 + e, b1), (a1 - e, b0, a1, b1), (a0, b1 - e, a1, b1), (a0, b0, a1, b0 + e), (m - e / 2, b0, m + e / 2, b1)]
    if precis:
        t = b0 + (b1 - b0) * 0.68
        barres += [(a0, t, a1, t + 0.035), (a0, b0 + (b1 - b0) * 0.34, a1, b0 + (b1 - b0) * 0.34 + 0.03)]
    for p, q, r, s in barres:
        b.face([at(p, q, 0.11), at(r, q, 0.11), at(r, s, 0.11), at(p, s, 0.11)], cadre)
    if precis:
        coin, fond = at(a0 - 0.08, b0 - 0.07, -0.07), at(a1 + 0.08, b0, 0.02)
        bloc(b, coin, fond, PIERRE)
    if volets:
        l = (a1 - a0) / 2
        for d0 in (a0 - l - 0.03, a1 + 0.03):
            bloc(b, at(d0, b0, -0.05), at(d0 + l, b1, 0.0), volets)
            if precis:
                for k in range(1, 9):
                    v = b0 + (b1 - b0) * k / 9
                    bloc(b, at(d0 + 0.05, v - 0.012, -0.062), at(d0 + l - 0.05, v + 0.012, -0.05), volets)


def bloc(b, p, q, couleur, role=MATIERE, **k):
    lo = [min(i, j) for i, j in zip(p, q)]
    hi = [max(i, j) for i, j in zip(p, q)]
    b.boite(*lo, *hi, couleur, role, dessous=True, **k)


def corniche(b, x0, x1, z, couleur, precis):
    b.boite(x0 - 0.05, -0.16, z, x1 + 0.05, 0.0, z + 0.12, couleur, dessous=True)
    b.boite(x0 - 0.08, -0.28, z + 0.12, x1 + 0.08, 0.0, z + 0.26, couleur, dessous=True, traits=True)
    if precis:
        n = int((x1 - x0) / 0.32)
        for i in range(n):
            x = x0 + (i + 0.3) * (x1 - x0) / n
            b.boite(x, -0.13, z - 0.12, x + 0.13, 0.0, z, couleur, dessous=True)


def cheminee(b, x, y, z, rnd):
    b.boite(x, y, z, x + 0.55, y + 1.1, z + 1.3, teinte("#8a5d49"), traits=True)
    b.boite(x - 0.05, y - 0.05, z + 1.3, x + 0.6, y + 1.15, z + 1.4, PIERRE)
    for i in range(3):
        b.tube((x + 0.27, y + 0.22 + i * 0.33, z + 1.4), (x + 0.27, y + 0.22 + i * 0.33, z + 1.4 + rnd.uniform(0.25, 0.45)), 0.09, TUILE, 0.075, n=8)


def antenne(b, x, y, z):
    gris = teinte("#33373c")
    b.tube((x, y, z), (x, y, z + 2.0), 0.018, gris, n=4)
    for i in range(5):
        l = 0.42 - i * 0.05
        b.tube((x - l, y, z + 1.2 + i * 0.17), (x + l, y, z + 1.2 + i * 0.17), 0.008, gris, n=3)


def toit(b, W, D, H, genre, rnd, precis, cadre):
    if genre == "tuile":
        f = D * 0.5 * 0.62
        a, c = -0.35, D + 0.35
        m = D / 2
        b.face([(0, a, H), (W, a, H), (W, m, H + f), (0, m, H + f)], TUILE, traits=True)
        b.face([(W, c, H), (0, c, H), (0, m, H + f), (W, m, H + f)], TUILE, traits=True)
        mur = teinte("#a8927a")
        b.face([(0, D, H), (0, 0, H), (0, m, H + f * 0.98)], mur)
        b.face([(W, 0, H), (W, D, H), (W, m, H + f * 0.98)], mur)
        pas = 0.3 if precis else 0.9
        for i in range(int(W / pas) + 1):
            x = min(i * pas, W - 0.05)
            b.face([(x, a, H + 0.03), (x + 0.07, a, H + 0.03), (x + 0.07, m, H + f + 0.03), (x, m, H + f + 0.03)], teinte("#8f5843"))
        b.boite(0, m - 0.1, H + f - 0.02, W, m + 0.1, H + f + 0.08, TUILE)
        sommet = H + f
        cheminee(b, W * rnd.uniform(0.1, 0.75), D * 0.62, H + f * 0.45, rnd)
    else:
        f, r = 2.3, 0.75
        b.face([(0, 0, H), (W, 0, H), (W, r, H + f), (0, r, H + f)], ZINC, traits=True)
        b.face([(W, D, H), (0, D, H), (0, D - r, H + f), (W, D - r, H + f)], ZINC, traits=True)
        b.face([(0, r, H + f), (W, r, H + f), (W, D / 2, H + f + 0.6), (0, D / 2, H + f + 0.6)], ZINC, traits=True)
        b.face([(W, D - r, H + f), (0, D - r, H + f), (0, D / 2, H + f + 0.6), (W, D / 2, H + f + 0.6)], ZINC, traits=True)
        mur = teinte("#9d8873")
        for x, s in ((0, -1), (W, 1)):
            pts = [(x, 0, H), (x, D, H), (x, D - r, H + f), (x, D / 2, H + f + 0.6), (x, r, H + f)]
            b.face(pts if s > 0 else pts[::-1], mur)
        n = int(W / (0.55 if precis else 1.6))
        for i in range(1, n):
            x = W * i / n
            b.face([(x - 0.02, -0.03, H), (x + 0.02, -0.03, H), (x + 0.02, r - 0.03, H + f), (x - 0.02, r - 0.03, H + f)], teinte("#6b737d"))
        k = max(1, int(W / 2.8))
        for i in range(k):
            x = W * (i + 0.5) / k
            b.boite(x - 0.62, 0.06, H + 0.25, x + 0.62, r + 0.2, H + 1.95, PIERRE, traits=True)
            b.boite(x - 0.72, -0.04, H + 1.95, x + 0.72, r + 0.3, H + 2.07, ZINC, dessous=True)
            at = lambda u, v, d=0.0, x=x: Vector((x - 0.62 + u, 0.055 + d - 0.12, H + 0.25 + v))
            fenetre(b, at, (0.2, 0.18, 1.04, 1.5), rnd, cadre, precis)
        sommet = H + f + 0.6
        cheminee(b, W * rnd.choice((0.02, 0.9)), D * 0.3, sommet - 0.6, rnd)
        cheminee(b, W * rnd.uniform(0.3, 0.6), D * 0.62, sommet - 0.6, rnd)
    if precis or rnd.random() < 0.4:
        antenne(b, W * rnd.uniform(0.2, 0.8), D * 0.55, sommet - 0.2)
    return sommet


def devanture(b, W, H, rnd, couleur, store=None):
    """Rez-de-chaussée d'un commerce fermé."""
    bois = teinte(couleur)
    n = max(2, round((W - 0.9) / 2.1))
    porte = rnd.randrange(n)
    pas = (W - 0.9) / n
    trous = []
    for i in range(n):
        a = 0.45 + i * pas + 0.12
        trous.append((a, 0.12 if i == porte else 0.62, a + pas - 0.24, H - 0.95))
    at = b.mur((0, -0.12, 0), (1, 0, 0), W, H - 0.1, trous, bois, retrait=0.14)
    for w in trous:
        fenetre(b, at, w, rnd, bois, False)
    b.boite(0.2, -0.2, H - 0.78, W - 0.2, -0.12, H - 0.3, tuple(c * 0.7 for c in bois), traits=True, dessous=True)
    b.boite(-0.05, -0.34, H - 0.22, W + 0.05, 0, H - 0.08, bois, dessous=True)
    if store:
        toile(b, 0.35, W - 0.35, H - 0.3, store)


def toile(b, x0, x1, z, couleurs, saillie=1.25):
    """Store rayé et ses festons."""
    n = max(4, round((x1 - x0) / 0.34))
    for i in range(n):
        a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        t = teinte(couleurs[i % 2])
        haut, bas = (-0.16, z), (-0.16 - saillie, z - 0.62)
        b.face([(a, bas[0], bas[1]), (c, bas[0], bas[1]), (c, haut[0], haut[1]), (a, haut[0], haut[1])], t)
        b.face([(a, haut[0], haut[1] - 0.02), (c, haut[0], haut[1] - 0.02), (c, bas[0], bas[1] - 0.02), (a, bas[0], bas[1] - 0.02)], t)
        m = (a + c) / 2
        b.face([(a, bas[0], bas[1]), (a, bas[0], bas[1] - 0.16), (m, bas[0], bas[1] - 0.24), (c, bas[0], bas[1] - 0.16), (c, bas[0], bas[1])], t)
    b.trait((x0, -0.16, z), (x1, -0.16, z))
    b.trait((x0, -0.16 - saillie, z - 0.62), (x1, -0.16 - saillie, z - 0.62))
    for x in (x0, x1):
        b.trait((x, -0.16, z), (x, -0.16 - saillie, z - 0.62))


def maison(b, W, D, etages, genre, rnd, precis=False, commerce=None, arriere=True, rdc=3.5):
    enduit = teinte(rnd.choice(ENDUITS))
    cadre = teinte(rnd.choice(["#e4dfd4", "#d8d2c5", "#3a3f42"]))
    volets = teinte(rnd.choice(VOLETS)) if rnd.random() < 0.55 else None
    h = 2.95
    H = rdc + etages * h
    baies = max(2, round(W / 2.5))
    pas = W / baies
    lf = min(1.05, pas * 0.42)

    def trous(bas):
        t = []
        for i in range(baies):
            c = pas * (i + 0.5)
            for e in range(etages):
                z = rdc + e * h + 0.75
                t.append((c - lf / 2, z - bas, c + lf / 2, z + 1.75 - bas))
        return t

    if commerce:
        devanture(b, W, rdc, rnd, commerce[0], commerce[1])
        base = rdc - 0.1
        t = trous(base)
    else:
        base = 0
        t = trous(0)
        porte = rnd.randrange(baies)
        for i in range(baies):
            c = pas * (i + 0.5)
            t.append((c - 0.55, 0.1, c + 0.55, 2.5) if i == porte else (c - lf / 2, 0.95, c + lf / 2, 2.65))
    if etages or not commerce:
        at = b.mur((0, 0, base), (1, 0, 0), W, H - base, t, enduit)
        for w in t:
            fenetre(b, at, w, rnd, cadre, precis, volets if w[1] + base > rdc else None)
    b.boite(-0.02, -0.1, rdc - 0.08, W + 0.02, 0, rdc + 0.1, PIERRE, dessous=True)
    corniche(b, 0, W, H - 0.26, PIERRE, precis)
    b.mur((W, 0, 0), (0, 1, 0), D, H, [], enduit)
    b.mur((0, D, 0), (0, -1, 0), D, H, [], enduit)
    if arriere:
        dos = trous(0)
        at = b.mur((W, D, 0), (-1, 0, 0), W, H, dos, enduit)
        for w in dos:
            fenetre(b, at, w, rnd, cadre, False)
    if precis:
        b.tube((0.12, -0.08, 0.1), (0.12, -0.08, H - 0.3), 0.045, teinte("#4b4f55"), n=6)
    return toit(b, W, D, H, genre, rnd, precis, cadre)


def enseigne(b, texte, x, y, z, hauteur, couleur):
    """Lettres peintes, tirées de la police du site."""
    police = tempfile.mkstemp(suffix=".ttf")[1]
    source = TTFont(os.path.join(RACINE, "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"))
    source.flavor = None
    instantiateVariableFont(source, {"wght": 560}).save(police)
    courbe = bpy.data.curves.new("enseigne", "FONT")
    courbe.body, courbe.size = texte, hauteur * 1.35
    courbe.font = bpy.data.fonts.load(police)
    courbe.align_x, courbe.align_y, courbe.space_character = "CENTER", "CENTER", 1.35
    objet = bpy.data.objects.new("enseigne", courbe)
    bpy.context.scene.collection.objects.link(objet)
    forme = objet.to_mesh()
    forme.calc_loop_triangles()
    for tri in forme.loop_triangles:
        p = [forme.vertices[i].co for i in tri.vertices]
        b.face([(x + v.x, y, z + v.y) for v in p], couleur)
    for arete in forme.edges:
        if sum(arete.key == k for f in forme.polygons for k in f.edge_keys) == 1:
            u, v = (forme.vertices[i].co for i in arete.vertices)
            b.trait((x + u.x, y, z + u.y), (x + v.x, y, z + v.y))
    bpy.data.objects.remove(objet)
    os.remove(police)


def boutique(b, W, rnd):
    """La boutique de l'accueil : vitrine éclairée, intérieur visible, un étage sous les toits."""
    H, D = 3.7, 9.0
    vert, creme, laiton = teinte("#1d3a3a"), teinte("#efe6d4"), teinte("#b98d45")
    # Vitrine, porte, vitrine.
    trous = [(0.55, 0.62, 3.55, H - 1.02), (3.95, 0.14, 5.05, H - 1.02), (5.45, 0.62, W - 0.55, H - 1.02)]
    at = b.mur((0, -0.12, 0), (1, 0, 0), W, H - 0.1, trous, vert, retrait=0.16)
    for a0, z0, a1, z1 in trous:
        b.face([at(a0, z0, 0.1), at(a1, z0, 0.1), at(a1, z1, 0.1), at(a0, z1, 0.1)], creme, VERRE)
        e = 0.05
        barres = [(a0, z0, a0 + e, z1), (a1 - e, z0, a1, z1), (a0, z1 - e, a1, z1), (a0, z0, a1, z0 + e), (a0, z1 - 0.5, a1, z1 - 0.46)]
        if a1 - a0 > 2:
            for k in (1, 2):
                m = a0 + (a1 - a0) * k / 3
                barres.append((m - e / 2, z0, m + e / 2, z1))
        for p, q, r, s in barres:
            bloc(b, at(p, q, 0.05), at(r, s, 0.12), vert)
        for p, q in (((a0, z0), (a1, z0)), ((a0, z1), (a1, z1)), ((a0, z0), (a0, z1)), ((a1, z0), (a1, z1))):
            b.trait(at(*p), at(*q))
    b.boite(4.0, -0.06, 0.14, 5.0, 0.0, 0.95, vert)
    b.tube((4.88, -0.13, 1.0), (4.88, -0.13, 1.5), 0.018, laiton, n=6)
    for a, c in ((0.62, 3.48), (5.52, W - 0.62)):
        b.boite(a, -0.16, 0.16, c, -0.12, 0.52, tuple(v * 1.35 for v in vert))
    for x in (0.0, 3.6, 5.1, W - 0.45):
        b.boite(x + 0.08, -0.2, 0.0, x + 0.38, -0.12, H - 0.9, tuple(v * 1.2 for v in vert), traits=True)
    # Enseigne
    b.boite(0.15, -0.24, H - 0.86, W - 0.15, -0.12, H - 0.28, tuple(v * 0.75 for v in vert), traits=True, dessous=True)
    b.boite(-0.06, -0.42, H - 0.2, W + 0.06, 0.0, H - 0.04, vert, dessous=True, traits=True)
    toile(b, 0.45, 3.65, H - 0.88, ("#efe3cc", "#c9742f"), 1.1)
    toile(b, 5.35, W - 0.45, H - 0.88, ("#efe3cc", "#c9742f"), 1.1)
    enseigne(b, "MAISON HALO", W / 2, -0.25, H - 0.57, 0.3, creme)
    for x in (1.2, 3.0, 6.0, 7.8):
        b.tube((x, -0.24, H - 0.2), (x, -0.62, H - 0.12), 0.015, laiton, n=5)
        b.tube((x, -0.62, H - 0.12), (x, -0.55, H - 0.3), 0.03, laiton, 0.09, n=10)
        b.boite(x - 0.04, -0.6, H - 0.32, x + 0.04, -0.52, H - 0.3, teinte("#ffe2b0"), LAMPE, dessous=True)

    # Intérieur
    x0, x1, y0, y1, z0, z1 = 0.25, W - 0.25, 0.05, 6.0, 0.12, H - 0.45
    mur, sol = teinte("#e9d9bf"), teinte("#8a6240")
    b.plan = False
    b.face([(x0, y1, z0), (x0, y0, z0), (x1, y0, z0), (x1, y1, z0)][::-1], sol)
    b.face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)][::-1], mur)
    b.face([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], mur)
    b.face([(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], mur)
    b.face([(x1, y1, z0), (x1, y0, z0), (x1, y0, z1), (x1, y1, z1)], mur)
    b.plan = True
    bois = teinte("#6e4a2c")
    objets = [teinte(c) for c in ("#c9742f", "#e5dccb", "#1d3a3a", "#a33a24", "#d8a848", "#6f8a86", "#f0ebe0", "#2c2f38")]
    for k in range(5):
        z = z0 + 0.45 + k * 0.5
        b.boite(x0 + 0.3, y1 - 0.42, z, x1 - 0.3, y1 - 0.02, z + 0.04, bois, dessous=True, traits=k % 2 == 0)
        x = x0 + 0.4
        while x < x1 - 0.7:
            l = rnd.uniform(0.12, 0.34)
            t = rnd.uniform(0.14, 0.4)
            c = rnd.choice(objets)
            if rnd.random() < 0.45:
                b.tube((x + l / 2, y1 - 0.22, z + 0.04), (x + l / 2, y1 - 0.22, z + 0.04 + t), l * 0.42, c, l * rnd.uniform(0.2, 0.45), n=12)
            else:
                b.boite(x, y1 - 0.38, z + 0.04, x + l, y1 - 0.1, z + 0.04 + t, c)
            x += l + rnd.uniform(0.04, 0.16)
    for i in range(6):
        x = x0 + 0.3 + (x1 - x0 - 0.64) * i / 5
        b.boite(x, y1 - 0.42, z0, x + 0.04, y1 - 0.38, z1 - 0.3, bois)
    b.boite(3.2, 3.3, z0, 6.3, 3.9, z0 + 0.95, bois, traits=True)
    b.boite(3.1, 3.2, z0 + 0.95, 6.4, 4.0, z0 + 1.02, creme)
    # Présentation derrière les vitres
    for a, c in ((0.7, 3.4), (5.6, W - 0.7)):
        b.boite(a, 0.12, z0, c, 0.95, 0.66, bois)
        for k in range(6):
            x = a + 0.2 + (c - a - 0.4) * k / 5.5
            t, r, y = rnd.uniform(0.18, 0.62), rnd.uniform(0.07, 0.14), rnd.uniform(0.35, 0.75)
            if k % 3 == 1:
                b.boite(x - 0.13, y - 0.12, 0.66, x + 0.13, y + 0.12, 0.66 + t, rnd.choice(objets))
            else:
                b.tube((x, y, 0.66), (x, y, 0.66 + t * 0.6), r * 0.7, c2 := rnd.choice(objets), r, n=14)
                b.tube((x, y, 0.66 + t * 0.6), (x, y, 0.66 + t), r, c2, r * 0.35, n=14)
    for x, y in ((1.4, 1.3), (3.0, 2.0), (4.6, 1.5), (6.2, 2.1), (7.7, 1.3)):
        b.tube((x, y, z1), (x, y, z1 - 0.62), 0.008, SOMBRE, n=3)
        b.tube((x, y, z1 - 0.62), (x, y, z1 - 0.84), 0.05, laiton, 0.2, n=14)
        b.tube((x, y, z1 - 0.93), (x, y, z1 - 0.8), 0.09, teinte("#ffe2b0"), 0.09, n=10, role=LAMPE)
        b.lampes.append((b.repere @ Vector((x, y, z1 - 1.05)), 0.55))

    # Étage et toit
    enduit = teinte("#cdbb9f")
    cadre = teinte("#e8e2d6")
    haut = 2.95
    t = [(c - 0.55, 0.72, c + 0.55, 2.5) for c in (1.5, W / 2, W - 1.5)]
    at = b.mur((0, 0, H - 0.1), (1, 0, 0), W, haut + 0.1, t, enduit)
    for w in t:
        fenetre(b, at, w, rnd, cadre, True, teinte("#4a6464"))
    T = H + haut
    corniche(b, 0, W, T - 0.26, PIERRE, True)
    b.mur((W, 0, 0), (0, 1, 0), D, T, [], enduit)
    b.mur((0, D, 0), (0, -1, 0), D, T, [], enduit)
    b.mur((W, D, 0), (-1, 0, 0), W, T, [], enduit)
    toit(b, W, D, T, "zinc", rnd, True, cadre)
