"""Petit constructeur de formes : chaque face garde sa couleur, son rôle et ses traits de plan."""
import math

from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

# Rôle d'une face, lu par le site (src/scripts/city/city.ts).
MATIERE, FENETRE, LAMPE, FEUILLE, VERRE, SOL = range(6)


def teinte(code):
    code = code.lstrip("#")
    return tuple(int(code[i : i + 2], 16) / 255 for i in (0, 2, 4))


class Chantier:
    def __init__(self):
        self.faces = []  # (points, couleur, rôle, numéro, finesse)
        self.traits = []  # (a, b)
        self.lampes = []  # (position, puissance)
        self.repere = Matrix.Identity(4)
        self.finesse = 1.0
        self.plan = True
        self.numero = 0

    def poser(self, x, y, z=0.0, quart=0):
        self.repere = Matrix.Translation((x, y, z)) @ Matrix.Rotation(quart * math.pi / 2, 4, "Z")

    def face(self, points, couleur, role=MATIERE, traits=False, numero=0):
        monde = [self.repere @ Vector(p) for p in points]
        self.faces.append((monde, couleur, role, numero, self.finesse))
        if traits and self.plan:
            for i, p in enumerate(monde):
                self.traits.append((p, monde[(i + 1) % len(monde)]))

    def trait(self, a, b):
        if self.plan:
            self.traits.append((self.repere @ Vector(a), self.repere @ Vector(b)))

    def boite(self, x0, y0, z0, x1, y1, z1, couleur, role=MATIERE, traits=None, dessous=False):
        p = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        cotes = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
        if dessous:
            cotes.append((3, 2, 1, 0))
        for c in cotes:
            self.face([p[i] for i in c], couleur, role)
        if traits is None:
            traits = max(x1 - x0, y1 - y0, z1 - z0) > 1.2
        if traits:
            for a, b in ((0, 1), (1, 2), (2, 3), (3, 0), (4, 5), (5, 6), (6, 7), (7, 4), (0, 4), (1, 5), (2, 6), (3, 7)):
                self.trait(p[a], p[b])

    def tube(self, a, b, r0, couleur, r1=None, n=8, role=MATIERE, traits=False):
        a, b = Vector(a), Vector(b)
        r1 = r0 if r1 is None else r1
        axe = (b - a).normalized()
        u = axe.orthogonal().normalized()
        v = axe.cross(u)
        tour = [u * math.cos(2 * math.pi * i / n) + v * math.sin(2 * math.pi * i / n) for i in range(n)]
        for i in range(n):
            j = (i + 1) % n
            self.face([a + tour[i] * r0, a + tour[j] * r0, b + tour[j] * r1, b + tour[i] * r1], couleur, role)
        for centre, r, sens in ((a, r0, -1), (b, r1, 1)):
            if r > 0.02:
                self.face([centre + d * r for d in tour[::sens]], couleur, role, traits=traits)
        if traits:
            self.trait(a, b)

    def profil(self, points, y0, y1, couleur, role=MATIERE, traits=True):
        """Silhouette (x, z), dans le sens inverse des aiguilles d'une montre vue de -y, épaissie en y."""
        for y, sens in ((y0, 1), (y1, -1)):
            for tri in tessellate_polygon([[Vector((x, z, 0)) for x, z in points]]):
                t = [Vector((points[i][0], y, points[i][1])) for i in tri]
                n = (t[1] - t[0]).cross(t[2] - t[0])
                if n.y * sens > 0:
                    t.reverse()
                self.face(t, couleur, role)
        for i, (x, z) in enumerate(points):
            X, Z = points[(i + 1) % len(points)]
            self.face([(x, y1, z), (X, y1, Z), (X, y0, Z), (x, y0, z)][::-1], couleur, role)
            if traits:
                self.trait((x, y0, z), (X, y0, Z))
                self.trait((x, y1, z), (X, y1, Z))
                if i % 3 == 0:
                    self.trait((x, y0, z), (x, y1, z))

    def mur(self, o, u, largeur, hauteur, ouvertures, couleur, retrait=0.16, role=MATIERE):
        """Mur vertical percé. `ouvertures` : (u0, v0, u1, v1)."""
        o, u, z = Vector(o), Vector(u), Vector((0, 0, 1))
        dedans = z.cross(u)  # vers l'intérieur du bâtiment
        at = lambda a, b, d=0.0: o + u * a + z * b + dedans * d
        us = sorted({0.0, largeur, *(v for w in ouvertures for v in (w[0], w[2]))})
        vs = sorted({0.0, hauteur, *(v for w in ouvertures for v in (w[1], w[3]))})
        for b0, b1 in zip(vs, vs[1:]):
            depart = None
            for a0, a1 in [*zip(us, us[1:]), (None, None)]:
                plein = a0 is not None and not any(
                    w[0] <= (a0 + a1) / 2 <= w[2] and w[1] <= (b0 + b1) / 2 <= w[3] for w in ouvertures
                )
                if plein:
                    depart = a0 if depart is None else depart
                    fin = a1
                elif depart is not None:
                    self.face([at(depart, b0), at(fin, b0), at(fin, b1), at(depart, b1)], couleur, role)
                    depart = None
        for a0, b0, a1, b1 in ouvertures:
            for (pa, pb), (qa, qb) in (((a0, b0), (a0, b1)), ((a0, b1), (a1, b1)), ((a1, b1), (a1, b0)), ((a1, b0), (a0, b0))):
                self.face([at(pa, pb), at(pa, pb, retrait), at(qa, qb, retrait), at(qa, qb)], couleur, role)
        coins = [at(0, 0), at(largeur, 0), at(largeur, hauteur), at(0, hauteur)]
        for i, p in enumerate(coins):
            self.trait(p, coins[(i + 1) % 4])
        return at


def arbre(b, x, y, h, rnd, feuilles=2300):
    vert = [teinte(c) for c in ("#3d4a24", "#4c5a2a", "#33401f", "#5b6630")]
    ecorce = teinte("#4a3b2e")
    b.tube((x, y, 0), (x + 0.1, y, h * 0.42), 0.17, ecorce, 0.12)
    masses = []
    for i in range(6):
        a = i * 2.4 + rnd.random()
        r = h * rnd.uniform(0.1, 0.24)
        c = Vector((x + r * math.cos(a), y + r * math.sin(a), h * rnd.uniform(0.55, 0.86)))
        b.tube((x + 0.1, y, h * 0.4), c, 0.08, ecorce, 0.03, n=5, traits=True)
        masses.append((c, h * rnd.uniform(0.14, 0.22)))
    for _ in range(feuilles):
        c, r = rnd.choice(masses)
        d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.8))).normalized() * r * rnd.uniform(0.55, 1.1)
        p = c + d
        u = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        v = u.orthogonal().normalized()
        t = rnd.uniform(0.06, 0.15)
        b.face([p - u * t, p - v * t * 0.7, p + u * t, p + v * t * 0.7], rnd.choice(vert), FEUILLE)
        if rnd.random() < 0.09:
            b.trait(p, p + u * 0.05)


def reverbere(b, x, y, sens=1):
    noir = teinte("#17191c")
    b.tube((x, y, 0), (x, y, 0.7), 0.11, noir, 0.08)
    b.tube((x, y, 0.7), (x, y, 4.6), 0.055, noir, 0.04, traits=True)
    b.tube((x, y, 4.5), (x, y + sens * 0.7, 4.85), 0.03, noir)
    b.boite(x - 0.13, y + sens * 0.7 - 0.13, 4.45, x + 0.13, y + sens * 0.7 + 0.13, 4.8, teinte("#ffd9a0"), LAMPE, dessous=True)
    b.boite(x - 0.18, y + sens * 0.7 - 0.18, 4.8, x + 0.18, y + sens * 0.7 + 0.18, 4.9, noir)
    b.lampes.append((b.repere @ Vector((x, y + sens * 0.7, 4.3)), 1.0))


def fourgon(b, x, y, couleur="#e8e4da"):
    """Petit fourgon de livraison, tourné vers +x."""
    c, vitre, noir = teinte(couleur), teinte("#141a20"), teinte("#101113")
    corps = [(0.05, 0.42), (4.35, 0.42), (4.5, 0.6), (4.46, 1.05), (3.7, 1.25), (3.05, 2.02), (2.85, 2.12), (0.15, 2.16), (0.0, 2.0), (0.0, 0.5)]
    b.profil([(x + a, z) for a, z in corps], y, y + 1.72, c)
    for cote, d in ((y, -0.006), (y + 1.72, 0.006)):
        q = [(2.42, 1.22), (3.52, 1.22), (3.0, 1.9), (2.42, 1.9)]
        pts = [(x + a, cote + d, z) for a, z in q]
        b.face(pts if d < 0 else pts[::-1], vitre, FENETRE, numero=0)
        for a in (0.35, 2.32, 3.62):
            b.boite(x + a, cote + min(d, 0), 0.55, x + a + 0.012, cote + max(d, 0), 2.0 if a < 3 else 1.2, noir)
        b.boite(x + 0.1, cote + min(d, 0) * 3, 0.42, x + 4.4, cote + max(d, 0) * 3, 0.52, noir)
    b.face([(x + 3.68, y + 0.12, 1.285), (x + 3.68, y + 1.6, 1.285), (x + 3.07, y + 1.52, 2.01), (x + 3.07, y + 0.2, 2.01)], vitre, FENETRE)
    for yy in (y + 0.14, y + 1.36):
        b.boite(x + 4.42, yy, 0.72, x + 4.5, yy + 0.22, 0.88, teinte("#fff1d0"), LAMPE)
        b.boite(x - 0.03, yy, 0.8, x + 0.01, yy + 0.2, 1.05, teinte("#a3160f"))
    for cx in (0.95, 3.6):
        for cy in (y - 0.02, y + 1.52):
            b.tube((x + cx, cy, 0.34), (x + cx, cy + 0.22, 0.34), 0.34, noir, n=20, traits=True)
            b.tube((x + cx, cy - 0.01, 0.34), (x + cx, cy + 0.23, 0.34), 0.19, teinte("#8d8f92"), n=14)


def velo(b, x, y, couleur="#1c3f4a"):
    noir, c = teinte("#141516"), teinte(couleur)
    P = lambda a, z: (x + a, y, z)
    for cx in (0, 1.02):
        n = 18
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            b.tube(P(cx + 0.33 * math.cos(a0), 0.34 + 0.33 * math.sin(a0)), P(cx + 0.33 * math.cos(a1), 0.34 + 0.33 * math.sin(a1)), 0.016, noir, n=4)
        for i in range(6):
            a = math.pi * i / 6
            b.tube(P(cx - 0.32 * math.cos(a), 0.34 - 0.32 * math.sin(a)), P(cx + 0.32 * math.cos(a), 0.34 + 0.32 * math.sin(a)), 0.003, noir, n=3)
    for q in ((0, 0.34, 0.42, 0.3), (0, 0.34, 0.3, 0.78), (0.42, 0.3, 0.28, 0.86), (0.42, 0.3, 0.86, 0.72), (0.31, 0.75, 0.84, 0.8), (1.02, 0.34, 0.82, 0.92)):
        b.tube(P(*q[:2]), P(*q[2:]), 0.018, c, n=6, traits=True)
    b.boite(x + 0.16, y - 0.05, 0.86, x + 0.42, y + 0.05, 0.9, noir)
    b.tube((x + 0.78, y - 0.24, 0.95), (x + 0.78, y + 0.24, 0.95), 0.014, noir, n=5)
    b.boite(x + 0.84, y - 0.17, 0.72, x + 1.14, y + 0.17, 0.92, teinte("#7a5a37"))


def banc(b, x, y):
    bois, noir = teinte("#6b4a2e"), teinte("#17191c")
    for i in range(4):
        b.boite(x, y + i * 0.11, 0.42, x + 1.8, y + i * 0.11 + 0.09, 0.46, bois)
        b.boite(x, y + 0.46, 0.52 + i * 0.1, x + 1.8, y + 0.49, 0.6 + i * 0.1, bois)
    for a in (0.15, 1.6):
        b.boite(x + a, y, 0, x + a + 0.05, y + 0.48, 0.42, noir)
