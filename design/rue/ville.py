"""Construit la rue, calcule sa lumière et prépare les fichiers du site.

    python design/rue/ville.py apercu <image> [heure 0|1] [vue]     image de contrôle
    python design/rue/ville.py photo <image> <vitrine|colis|telephone> [largeur hauteur rayons]
    python design/rue/ville.py cuire <dossier> [taille] [rayons]    formes et lumière du site (0 : formes)
"""
import gzip
import math
import os
import random
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from briques import FENETRE, FEUILLE, LAMPE, MATIERE, SOL, VERRE, Chantier, arbre, banc, fourgon, reverbere, teinte, velo
from maisons import BOISERIES, boutique, maison

#: Coin avant gauche de la boutique, et sa largeur.
BOUTIQUE = (-1.5, 9.0)
STORES = [("#e6dcc8", "#7d2d22"), ("#d9d2c2", "#2f4a52"), ("#e2d6bd", "#5b6b3a")]


def rangee(b, x0, y, quart, largeurs, rnd, precis=False, boutique_a=None):
    """Aligne des bâtiments mitoyens. `quart` : quarts de tour, 0 = façades vers -y."""
    dx, dy = [(1, 0), (0, 1), (-1, 0), (0, -1)][quart]
    pos = 0.0
    for i, (W, etages, genre) in enumerate(largeurs):
        b.poser(x0 + dx * pos, y + dy * pos, 0, quart)
        if boutique_a == i:
            b.finesse = 2.2
            boutique(b, W, rnd)
        else:
            b.finesse = 1.0 if precis else 0.42
            commerce = None
            if rnd.random() < (0.6 if precis else 0.3):
                commerce = (rnd.choice(BOISERIES), rnd.choice(STORES) if rnd.random() < 0.5 else None)
            maison(b, W, 9.0, etages, genre, rnd, precis, commerce, arriere=True)
        pos += W
    b.poser(0, 0)


def au_hasard(rnd, longueur):
    reste, suite = longueur, []
    while reste > 0.1:
        W = reste if reste < 11 else rnd.choice([6.5, 7.5, 8.5, 9.5])
        suite.append((W, rnd.choice([1, 2, 2, 3]), rnd.choice(["zinc", "tuile", "tuile"])))
        reste -= W
    return suite


def construire():
    rnd = random.Random(11)
    b = Chantier()
    pave, route, dalle = teinte("#8b867e"), teinte("#3b3c40"), teinte("#6f6b66")

    # Sols : de grandes dalles, plus fines devant la boutique.
    def tapis(x0, y0, x1, y1, z, couleur, pas, finesse, traits=False):
        b.finesse = finesse
        nx, ny = max(1, round((x1 - x0) / pas)), max(1, round((y1 - y0) / pas))
        for i in range(nx):
            for j in range(ny):
                a, c = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
                e, f = y0 + (y1 - y0) * j / ny, y0 + (y1 - y0) * (j + 1) / ny
                b.face([(a, e, z), (c, e, z), (c, f, z), (a, f, z)], couleur, SOL, traits=traits)

    tapis(-150, -150, 150, 150, -0.16, route, 30, 0.1)
    tapis(-40, -10, 40, -3, -0.15, route, 8, 0.5)
    b.finesse = 0.6

    def ilot(x0, y0, x1, y1, couleur=pave):
        b.boite(x0, y0, -0.15, x1, y1, -0.001, teinte("#9a958c"), traits=True)
        b.boite(x0 + 0.18, y0 + 0.18, -0.01, x1 - 0.18, y1 - 0.18, 0.0, couleur, SOL)

    ilot(-31, -3, 31, 25, dalle)
    tapis(-14, -2.8, 18, 0.05, 0.004, pave, 4, 1.6)
    ilot(-31, 33, 31, 58, dalle)
    ilot(-52, -80, -39, 60)
    ilot(39, -80, 52, 60)
    ilot(-31, -80, 31, -10, teinte("#7b776f"))
    tapis(-31, -80, 31, -10, 0.004, teinte("#7b776f"), 6, 0.5, traits=True)

    # La rangée de la boutique : bords bas, pour garder du ciel.
    rang = [(8, 2, "tuile"), (6.5, 1, "zinc"), (7.5, 2, "zinc"), (7.0, 1, "tuile"), (BOUTIQUE[1], 1, "zinc"), (6.5, 2, "tuile"), (8.0, 1, "zinc"), (8.0, 2, "zinc")]
    rangee(b, BOUTIQUE[0] - sum(r[0] for r in rang[:4]), 0, 0, rang, rnd, True, boutique_a=4)
    b.finesse = 0.4
    rangee(b, 30, 25, 2, au_hasard(rnd, 60), rnd)
    rangee(b, -30, 33, 0, au_hasard(rnd, 60), rnd)
    rangee(b, 30, 58, 2, au_hasard(rnd, 60), rnd)
    for debut, longueur in ((-50, 38), (-4, 28), (32, 28)):
        rangee(b, -39, debut, 1, au_hasard(rnd, longueur), rnd)
        rangee(b, 39, debut + longueur, 3, au_hasard(rnd, longueur), rnd)

    # Mobilier
    b.finesse = 1.0
    for x in (-22, -9.5, 12.5, 25):
        reverbere(b, x, -2.5, -1)
    b.finesse = 0.5
    for x in (-24, -8, 8, 24):
        reverbere(b, x, 26.0 - 1.2, 1)
    for y in (-40, -26, -12, 4, 18, 36, 50):
        for x, s in ((-38.6, 1), (38.6, -1)):
            b.poser(x, y, 0, 3 if s > 0 else 1)
            reverbere(b, 0, 0, 1)
    b.poser(0, 0)
    for x in (-20, 20):
        reverbere(b, x, -30, 1)
        reverbere(b, x, -14, 1)
    b.finesse = 1.4
    b.poser(9.6, -5.35, -0.15)
    fourgon(b, 0, 0)
    b.poser(-3.6, -0.75)
    velo(b, 0, 0)
    b.poser(0, 0)
    b.finesse = 0.8
    fourgon_couleurs = ["#7d2d22", "#2f4a52", "#c8c2b4", "#22262b"]
    for i, (x, y, q) in enumerate([(-20, -5.4, 0), (-34.5, 8, 1), (34.5, -20, 3), (14, 30, 2), (-12, 28, 0), (36, 40, 1)]):
        b.poser(x, y, -0.15, q)
        fourgon(b, 0, 0, fourgon_couleurs[i % 4])
    b.poser(0, 0)
    for x in (-16, 15, -25, 24.5):
        for y in (-18, -27, -36):
            arbre(b, x + rnd.uniform(-1, 1), y + rnd.uniform(-1, 1), rnd.uniform(6, 8.5), rnd)
    for x in (-27, 29):
        arbre(b, x, -1.6, 6.2, rnd)
    for x in (-24, -4, 14):
        arbre(b, x, 29.5 + 4.6, 5.5, rnd, 400)
    for x in (-12, 11):
        banc(b, x, -16)
        banc(b, x, -24)
    for i in range(9):
        x = -13 + i * 3.4
        if not 2.5 < x < 4.5:
            b.tube((x, -2.75, 0), (x, -2.75, 0.85), 0.05, teinte("#17191c"), n=8)
    return b


# ---------------------------------------------------------------- Dépliage pour la lumière


def deplier(faces, cote):
    """Range chaque face dans une image carrée. Rend les coordonnées, une paire par sommet."""
    tailles, locaux = [], []
    for points, _, role, _, finesse in faces:
        o = points[0]
        n = Vector((0, 0, 0))
        for i in range(1, len(points) - 1):
            n += (points[i] - o).cross(points[i + 1] - o)
        n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
        # Axe horizontal si possible : les faces verticales restent droites.
        u = n.cross(Vector((0, 0, 1)))
        u = u.normalized() if u.length > 1e-3 else Vector((1, 0, 0))
        v = n.cross(u)
        xy = np.array([((p - o).dot(u), (p - o).dot(v)) for p in points])
        xy -= xy.min(0)
        locaux.append(xy)
        tailles.append((*xy.max(0), 0.0 if role in (FEUILLE, LAMPE) else finesse))
    tailles = np.array(tailles)

    def ranger(densite):
        px = np.ceil(np.minimum(tailles[:, :2] * tailles[:, 2:3] * densite, cote / 3)).astype(int)
        px = np.maximum(px, 1) + 2
        ordre = np.argsort(-px[:, 1], kind="stable")
        place = np.zeros((len(px), 2), int)
        x = y = ligne = 0
        for i in ordre:
            w, h = px[i]
            if x + w > cote:
                x, y, ligne = 0, y + ligne, 0
            ligne = max(ligne, h)
            place[i] = x, y
            x += w
            if y + ligne > cote:
                return None
        return px, place

    bas, haut = 0.5, 200.0
    for _ in range(18):
        milieu = (bas + haut) / 2
        if ranger(milieu):
            bas = milieu
        else:
            haut = milieu
    px, place = ranger(bas)
    np.save(os.path.join(sys.argv[2], "places.npy"), np.hstack((place, px)))
    print(f"densité : {bas:.1f} pixels par mètre, {len(faces)} faces")
    uv = []
    for xy, (w, h, _), (pw, ph), (x, y) in zip(locaux, tailles, px, place):
        a = xy / np.maximum((w, h), 1e-6)
        uv.append((np.array((x, y)) + 1 + a * (np.array((pw, ph)) - 2)) / cote)
    return uv


# ---------------------------------------------------------------- Blender


def lineaire(c):
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def vers_blender(b, uv=None):
    """Un seul objet pour les pièces opaques, un autre pour les vitres de la boutique."""
    objets = []
    for verre in (False, True):
        lot = [(f, uv[i] if uv else None) for i, f in enumerate(b.faces) if (f[2] == VERRE) == verre]
        points, polys, k = [], [], 0
        for (p, *_), _uv in lot:
            points += [tuple(v) for v in p]
            polys.append(tuple(range(k, k + len(p))))
            k += len(p)
        m = bpy.data.meshes.new("verre" if verre else "ville")
        m.from_pydata(points, [], polys)
        couleur = m.color_attributes.new("teinte", "FLOAT_COLOR", "CORNER")
        couleur.data.foreach_set("color", [v for (p, c, *_), _uv in lot for _ in p for v in (*lineaire(c), 1)])
        alea = m.attributes.new("numero", "FLOAT", "FACE")
        alea.data.foreach_set("value", [f[3] / 255 for f, _uv in lot])
        m.polygons.foreach_set("material_index", [0 if verre else f[2] for f, _uv in lot])
        if uv:
            calque = m.uv_layers.new(name="lumiere")
            calque.data.foreach_set("uv", np.concatenate([u for _, u in lot]).ravel())
        m.update()
        o = bpy.data.objects.new(m.name, m)
        bpy.context.scene.collection.objects.link(o)
        objets.append(o)
    return objets


def matiere(nom):
    m = bpy.data.materials.new(nom)
    if m.node_tree is None:
        m.use_nodes = True
    t = m.node_tree
    return m, t, next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")


def matieres(nuit, photo):
    liste = []
    for role in range(6):
        m, t, p = matiere(f"role{role}")
        a = t.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "teinte"
        t.links.new(a.outputs["Color"], p.inputs["Base Color"])
        p.inputs["Roughness"].default_value = 0.85
        if role == LAMPE:
            t.links.new(a.outputs["Color"], p.inputs["Emission Color"])
            p.inputs["Emission Strength"].default_value = 14 if photo else 0
        if role == SOL and photo:
            n = t.nodes.new("ShaderNodeTexNoise")
            n.inputs["Scale"].default_value = 0.9
            n.inputs["Detail"].default_value = 8
            r = t.nodes.new("ShaderNodeMapRange")
            r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.35, 0.65
            r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = 0.12, 0.6
            c = t.nodes.new("ShaderNodeTexCoord")
            t.links.new(c.outputs["Object"], n.inputs["Vector"])
            t.links.new(n.outputs[0], r.inputs[0])
            t.links.new(r.outputs[0], p.inputs["Roughness"])
        if role == FENETRE:
            p.inputs["Roughness"].default_value = 0.04 if photo else 0.6
            n = t.nodes.new("ShaderNodeAttribute")
            n.attribute_name = "numero"
            s = t.nodes.new("ShaderNodeMath")
            s.operation = "GREATER_THAN"
            s.inputs[1].default_value = 0.58 if nuit else 0.95
            k = t.nodes.new("ShaderNodeMath")
            k.operation = "MULTIPLY"
            k.inputs[1].default_value = 1.6 if nuit else 0.7
            t.links.new(n.outputs["Fac"], s.inputs[0])
            t.links.new(s.outputs[0], k.inputs[0])
            t.links.new(k.outputs[0], p.inputs["Emission Strength"])
            p.inputs["Emission Color"].default_value = (1.0, 0.55, 0.22, 1)
        if role == VERRE:
            p.inputs["Base Color"].default_value = (1, 1, 1, 1)
            p.inputs["Transmission Weight"].default_value = 1
            p.inputs["Roughness"].default_value = 0.0
            p.inputs["IOR"].default_value = 1.1
        liste.append(m)
    return liste


def lumieres(b, nuit):
    sc = bpy.context.scene
    monde = bpy.data.worlds.new("ciel")
    sc.world = monde
    if monde.node_tree is None:
        monde.use_nodes = True
    t = monde.node_tree
    fond = next(n for n in t.nodes if n.type == "BACKGROUND")
    c, sep, r = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeSeparateXYZ"), t.nodes.new("ShaderNodeValToRGB")
    t.links.new(c.outputs["Generated"], sep.inputs[0])
    t.links.new(sep.outputs["Z"], r.inputs[0])
    t.links.new(r.outputs[0], fond.inputs[0])
    if nuit:
        etapes = [(0.0, "#16263f"), (0.3, "#0d1a30"), (1.0, "#070d1b")]
        force = 0.55
    else:
        etapes = [(0.0, "#f09a4e"), (0.08, "#f0ae69"), (0.24, "#dcb7a2"), (0.5, "#a9acc2"), (1.0, "#6f83aa")]
        force = 0.62
    e = r.color_ramp.elements
    while len(e) < len(etapes):
        e.new(0.5)
    for k, (pos, code) in zip(e, etapes):
        k.position, k.color = pos, (*lineaire(teinte(code)), 1)
    fond.inputs[1].default_value = force

    def lampe(genre, position, energie, couleur, taille=0.1):
        d = bpy.data.lights.new(genre, genre)
        d.energy, d.color = energie, couleur
        if genre == "SUN":
            d.angle = taille
        else:
            d.shadow_soft_size = taille
        o = bpy.data.objects.new(genre, d)
        o.location = position
        sc.collection.objects.link(o)
        return o

    if not nuit:
        # Soleil bas, derrière la rue et sur la droite.
        s = lampe("SUN", (0, 0, 0), 3.4, (1.0, 0.52, 0.22), 0.03)
        s.rotation_euler = Vector((-0.6, -0.78, -0.2)).to_track_quat("-Z", "Y").to_euler()
    for position, force in b.lampes:
        dedans = force < 1
        if dedans:
            lampe("POINT", position, 95 if nuit else 80, (1.0, 0.62, 0.30), 0.12)
        elif nuit:
            lampe("POINT", position, 260, (1.0, 0.60, 0.28), 0.12)


def cuire(b, dossier, cote, rayons):
    """Enregistre les formes, et la lumière reçue par chaque face au crépuscule puis la nuit."""
    os.makedirs(dossier, exist_ok=True)
    uv = deplier(b.faces, cote)
    ville, _ = vers_blender(b, uv)
    ecrire_formes(b, uv, os.path.join(dossier, "ville.bin"))
    if rayons == 0:
        return
    bpy.context.view_layer.objects.active = ville
    ville.select_set(True)
    cycles(rayons)
    for nuit, nom in ((False, "soir"), (True, "nuit")):
        for o in [o for o in bpy.data.objects if o.type == "LIGHT"]:
            bpy.data.objects.remove(o)
        ville.data.materials.clear()
        image = bpy.data.images.new(nom, cote, cote, float_buffer=True, alpha=False)
        for m in matieres(nuit, False):
            n = m.node_tree.nodes.new("ShaderNodeTexImage")
            n.image = image
            m.node_tree.nodes.active = n
            ville.data.materials.append(m)
        lumieres(b, nuit)
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=2, use_clear=True)
        px = np.empty(cote * cote * 4, np.float32)
        image.pixels.foreach_get(px)
        np.save(os.path.join(dossier, f"{nom}.npy"), px.reshape(cote, cote, 4)[:, :, :3].astype(np.float16))
        print(nom, "moyenne", px.mean(), "99,9 %", np.percentile(px, 99.9), flush=True)


def ecrire_formes(b, uv, chemin):
    """Fichier compact : en-tête, sommets de chaque face, sommets, traits, lampes. Mètres × 200."""
    ordre = sorted(range(len(b.faces)), key=lambda i: b.faces[i][2] == VERRE)
    opaques = sum(f[2] != VERRE for f in b.faces)
    tailles, sommets = bytearray(), bytearray()
    for i in ordre:
        points, couleur, role, numero, _ = b.faces[i]
        tailles.append(len(points))
        rvb = [round(v * 255) for v in couleur]
        for p, (u, v) in zip(points, uv[i]):
            sommets += struct.pack("<3h2B4B2H", *(round(c * 200) for c in (p.x, p.z, -p.y)), role, numero, *rvb, 0, round(u * 65535), round(v * 65535))
    traits = bytearray()
    for p, q in b.traits:
        traits += struct.pack("<6h", *(round(c * 200) for v in (p, q) for c in (v.x, v.z, -v.y)))
    while len(tailles) % 4:
        tailles.append(0)
    halos = b"".join(struct.pack("<4h", *(round(v * 200) for v in (p.x, p.z, -p.y, f))) for p, f in b.lampes)
    tete = struct.pack("<6I", len(b.faces), opaques, len(sommets) // 16, len(b.traits), len(b.lampes), 0)
    with open(chemin, "wb") as f:
        f.write(gzip.compress(tete + bytes(tailles) + bytes(sommets) + bytes(traits) + halos, 9))
    print("formes :", os.path.getsize(chemin) // 1024, "Ko")


VUES = {
    "face": ((5.0, -62, 2.2), (5.0, 0, 5.4), 26),
    "haut": ((-30, -40, 24), (6, 6, 1), 34),
    "ciel": ((-34, -58, 52), (2, 12, 0), 36),
    "vitrine": ((-2.6, -10.5, 1.55), (3.6, 0, 2.35), 38),
    "colis": ((17.6, -10.6, 1.5), (8.6, -2.2, 1.55), 34),
}

#: Photos des offres : œil, point visé, champ, distance de netteté, ouverture.
PHOTOS = {
    "vitrine": ((-5.2, -11.5, 1.35), (3.2, 0, 2.75), 37, None, 0),
    "colis": ((9.9, -7.4, 0.75), (5.7, -1.3, 1.05), 34, 5.6, 0.05),
    "telephone": ((3.2, -7.2, 1.5), (3.0, 0, 1.75), 32, 1.42, 0.045),
}


def colis(b, rnd):
    """Des commandes prêtes à partir, sur le trottoir."""
    carton, bande, papier = teinte("#b58a5a"), teinte("#d9b98a"), teinte("#f2ede2")
    piles = [(5.3, -2.1, 0.62, 0.5, 0.42, 0.0), (5.42, -2.05, 0.46, 0.4, 0.3, 0.42), (5.5, -2.0, 0.34, 0.3, 0.2, 0.72),
             (6.2, -1.75, 0.5, 0.42, 0.36, 0.0), (6.26, -1.7, 0.4, 0.34, 0.26, 0.36), (4.65, -1.95, 0.44, 0.36, 0.24, 0.0)]
    for x, y, l, p, h, z in piles:
        z += 0.012
        b.boite(x, y, z, x + l, y + p, z + h - 0.004, carton)
        m = y + p / 2
        b.boite(x - 0.002, m - 0.03, z, x + l + 0.002, m + 0.03, z + h, bande)
        b.boite(x + l * 0.12, y - 0.002, z + h * 0.35, x + l * 0.5, y, z + h * 0.78, papier)
        for k in range(3):
            v = z + h * (0.45 + k * 0.1)
            b.boite(x + l * 0.16, y - 0.003, v, x + l * rnd.uniform(0.32, 0.46), y - 0.002, v + 0.008, teinte("#3a3a3a"))


def telephone():
    """Téléphone au premier plan, écran allumé."""
    L, H, E = 0.33, 0.7, 0.032
    oeil = Vector(PHOTOS["telephone"][0])
    support = bpy.data.objects.new("telephone", None)
    support.location = oeil + Vector((0.0, 1.46, 0.02))
    support.rotation_euler = (math.radians(4), math.radians(-6), math.radians(-20))
    bpy.context.scene.collection.objects.link(support)

    def plaque(nom, l, h, e, r, y, m):
        c = bpy.data.curves.new(nom, "CURVE")
        c.dimensions, c.fill_mode, c.extrude = "2D", "BOTH", e / 2
        c.bevel_depth, c.bevel_resolution = min(0.006, e / 3), 4
        s = c.splines.new("POLY")
        pts = []
        for k, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(13):
                a = (k + i / 12) * math.pi / 2
                pts.append((sx * (l / 2 - r) + r * math.cos(a), sz * (h / 2 - r) + r * math.sin(a)))
        s.points.add(len(pts) - 1)
        for p, (u, v) in zip(s.points, pts):
            p.co = (u, v, 0, 1)
        s.use_cyclic_u = True
        o = bpy.data.objects.new(nom, c)
        c.materials.append(m)
        o.rotation_euler = (math.pi / 2, 0, 0)
        o.location = (0, y, 0)
        o.parent = support
        bpy.context.scene.collection.objects.link(o)

    metal, _, p = matiere("metal")
    p.inputs["Base Color"].default_value = (0.06, 0.07, 0.08, 1)
    p.inputs["Metallic"].default_value, p.inputs["Roughness"].default_value = 1, 0.25
    verre, _, p = matiere("verre")
    p.inputs["Base Color"].default_value = (0.002, 0.002, 0.002, 1)
    p.inputs["Roughness"].default_value = 0.05
    plaque("corps", L, H, E, 0.055, 0, metal)
    plaque("face", L - 0.008, H - 0.008, 0.006, 0.051, -E / 2 - 0.004, verre)

    ecran, t, p = matiere("ecran")
    image = t.nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "telephone.png"))
    p.inputs["Base Color"].default_value = (0, 0, 0, 1)
    p.inputs["Roughness"].default_value = 0.06
    t.links.new(image.outputs["Color"], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 0.85
    l, h, r = L - 0.026, H - 0.026, 0.042
    bm = [(0.0, 0.0)]
    for k, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        bm += [(sx * (l / 2 - r) + r * math.cos((k + i / 12) * math.pi / 2), sz * (h / 2 - r) + r * math.sin((k + i / 12) * math.pi / 2)) for i in range(13)]
    m = bpy.data.meshes.new("ecran")
    n = len(bm) - 1
    m.from_pydata([(x, -E / 2 - 0.0092, z) for x, z in bm], [], [(0, i + 1, (i + 1) % n + 1) for i in range(n)])
    calque = m.uv_layers.new()
    for boucle in m.loops:
        x, z = bm[boucle.vertex_index]
        calque.data[boucle.index].uv = (x / l + 0.5, z / h + 0.5)
    m.materials.append(ecran)
    o = bpy.data.objects.new("ecran", m)
    o.parent = support
    bpy.context.scene.collection.objects.link(o)


def camera(reglage, L, H):
    sc = bpy.context.scene
    oeil, but, champ, *flou = reglage
    d = bpy.data.cameras.new("c")
    d.sensor_fit = "VERTICAL"
    d.angle = math.radians(champ)
    if flou and flou[0]:
        d.dof.use_dof, d.dof.focus_distance = True, flou[0]
        d.dof.aperture_fstop = d.lens / 1000 / (2 * flou[1])
    o = bpy.data.objects.new("c", d)
    o.location = oeil
    o.rotation_euler = (Vector(but) - Vector(oeil)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    sc.camera = o
    sc.render.resolution_x, sc.render.resolution_y = L, H
    return d


def cycles(rayons):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = rayons
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.max_bounces = 5
    sc.cycles.diffuse_bounces = 3
    sc.cycles.sample_clamp_indirect = 4
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "AgX"


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    b = construire()
    print("faces", len(b.faces), "traits", len(b.traits), "lampes", len(b.lampes))
    if sys.argv[1] in ("apercu", "photo"):
        photo = sys.argv[1] == "photo"
        nuit = not photo and len(sys.argv) > 3 and sys.argv[3] == "1"
        vue = sys.argv[3] if photo else sys.argv[4] if len(sys.argv) > 4 else "face"
        L, H, rayons = (int(v) for v in (sys.argv[4 if photo else 5 :][:3] or (960, 600, 24)))
        if vue == "colis":
            colis(b, random.Random(3))
        if vue == "telephone":
            telephone()
        ville, verre = vers_blender(b)
        m = matieres(nuit, True)
        for x in m:
            ville.data.materials.append(x)
        verre.data.materials.append(m[VERRE])
        lumieres(b, nuit)
        camera((PHOTOS if photo else VUES)[vue], L, H)
        cycles(rayons)
        bpy.context.scene.view_settings.exposure = 0.5
        bpy.context.scene.render.filepath = sys.argv[2]
        bpy.ops.render.render(write_still=True)
    else:
        cote, rayons = (int(v) for v in (sys.argv[3:5] or (4096, 192)))
        cuire(b, sys.argv[2], cote, rayons)
