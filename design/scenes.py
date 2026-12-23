"""Séquences 3D de l'accueil.

Usage : python scenes.py rideau|casque|duo|famille dossier largeur hauteur échantillons t0 t1 ...
Une image plus haute que large prend le cadrage vertical, pour les téléphones.
"""
import math, sys, os
import bpy
import numpy as np
from mathutils import Vector

name, out, W, H, SPP = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:6])
times = [float(v) for v in sys.argv[6:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
TALL = H > W
HERE = os.path.dirname(os.path.abspath(__file__))


def mix(a, b, t):
    return a + (b - a) * t


def ease(t, a=0.0, b=1.0):
    t = min(max((t - a) / (b - a), 0), 1)
    return t * t * (3 - 2 * t)


def mat(color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, **kw):
    m = bpy.data.materials.new("m")
    if m.node_tree is None:
        m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    for k, v in kw.items():
        p.inputs[k.replace("_", " ")].default_value = v
    return m


def noise(m, scale, lo, hi, target="Roughness", stretch=(1, 1, 1), detail=6, bump=0.0):
    t = m.node_tree
    p = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    c, mp = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeMapping")
    n, r = t.nodes.new("ShaderNodeTexNoise"), t.nodes.new("ShaderNodeMapRange")
    mp.inputs["Scale"].default_value = stretch
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.35, 0.65
    r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = lo, hi
    t.links.new(c.outputs["Object"], mp.inputs["Vector"])
    t.links.new(mp.outputs["Vector"], n.inputs["Vector"])
    t.links.new(n.outputs[0], r.inputs["Value"])
    if target:
        t.links.new(r.outputs[0], p.inputs[target])
    if bump:
        b = t.nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = bump
        b.inputs["Distance"].default_value = 0.02
        t.links.new(n.outputs[0], b.inputs["Height"])
        t.links.new(b.outputs[0], p.inputs["Normal"])
    return m


def box(size, loc=(0, 0, 0), m=None, bevel=0.0, seg=4, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = bevel, seg
        for f in o.data.polygons:
            f.use_smooth = True
        o.modifiers.new("n", "WEIGHTED_NORMAL")
    if m:
        o.data.materials.append(m)
    return o


def outline(w, h, radii):
    """Contour d'un rectangle centré. Rayons : haut droit, haut gauche, bas gauche, bas droit."""
    points = []
    for k, ((cx, cy), r) in enumerate(zip([(1, 1), (-1, 1), (-1, -1), (1, -1)], radii)):
        for i in range(25):
            a = math.pi / 2 * (k + i / 24)
            points.append((cx * (w / 2 - r) + r * math.cos(a), cy * (h / 2 - r) + r * math.sin(a)))
    return points


def slab(w, h, d, r, m, edge=0.0, loc=(0, 0, 0), parent=None):
    """Plaque à coins ronds (plan XZ), épaisseur selon Y."""
    c = bpy.data.curves.new("s", "CURVE")
    c.dimensions, c.fill_mode, c.extrude = "2D", "BOTH", d / 2 - edge
    c.bevel_depth, c.bevel_resolution, c.offset = edge, 6, -edge
    s = c.splines.new("POLY")
    pts = outline(w, h, r if isinstance(r, tuple) else (r,) * 4)
    s.points.add(len(pts) - 1)
    for p, (x, y) in zip(s.points, pts):
        p.co = (x, y, 0, 1)
    s.use_cyclic_u = True
    o = bpy.data.objects.new("s", c)
    o.rotation_euler, o.location, o.parent = (math.pi / 2, 0, 0), loc, parent
    sc.collection.objects.link(o)
    c.materials.append(m)
    return o


def display(image, gloss=0.08):
    """Matière d'écran : l'image brille d'elle-même, à sa couleur exacte."""
    m = mat((0, 0, 0), gloss, Specular_IOR_Level=0.0)
    t = m.node_tree
    p = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    im = t.nodes.new("ShaderNodeTexImage")
    im.image = bpy.data.images.load(os.path.join(HERE, "ecrans", image))
    t.links.new(im.outputs[0], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 1
    return m, p.inputs["Emission Strength"]


def panel(w, h, r, m, loc, parent, u=(0, 1), back=False):
    """Écran plat tourné vers -Y, ou vers +Y si `back`. `u` : part horizontale de l'image."""
    side = -1 if back else 1
    pts = outline(w, h, r if isinstance(r, tuple) else (r,) * 4)
    verts = [(x, 0, z) for x, z in pts]
    ring = range(len(verts))
    o = mesh(verts, [tuple(reversed(ring)) if back else tuple(ring)], m, False)
    uv = o.data.uv_layers.new()
    for l in o.data.loops:
        x, _, z = verts[l.vertex_index]
        uv.data[l.index].uv = (u[0] + (u[1] - u[0]) * (side * x / w + 0.5), z / h + 0.5)
    o.location, o.parent = loc, parent
    return o


def pivot(loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new("p", None)
    o.location, o.parent = loc, parent
    sc.collection.objects.link(o)
    return o


def mesh(verts, faces, m, smooth=True):
    d = bpy.data.meshes.new("g")
    d.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("g", d)
    sc.collection.objects.link(o)
    d.materials.append(m)
    for f in d.polygons:
        f.use_smooth = smooth
    return o


def light(loc, target, size, power, color, sy=None, spread=180):
    l = bpy.data.lights.new("l", "AREA")
    l.energy, l.color, l.spread = power, color, math.radians(spread)
    l.shape, l.size, l.size_y = "RECTANGLE", size, sy or size
    o = bpy.data.objects.new("l", l)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    sc.collection.objects.link(o)
    return o


cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
sc.collection.objects.link(cam)
sc.camera = cam


def look(eye, at, lens, up=0.0, tall=None):
    """`up` décale le cadre vers le haut : le sujet descend et laisse la place au titre.
    `tall` : focale et décalage du cadrage vertical."""
    if TALL and tall:
        lens, up = tall
    elif not TALL:
        # les focales sont données pour du 16/9 : même hauteur de champ dans un format plus large
        lens, up = lens * 16 * H / (9 * W), up * 16 * H / (9 * W)
    cam.location = eye
    cam.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    cam.data.sensor_fit, cam.data.lens, cam.data.shift_y = "HORIZONTAL", lens, up


world = bpy.data.worlds.new("w")
sc.world = world
if world.node_tree is None:
    world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")


def studio(level):
    bg.inputs[0].default_value, bg.inputs[1].default_value = (1, 1, 1, 1), level


# Laques des trois pièces, et métal commun aux objets.
EMERAUDE, GRENAT, SAPHIR = (0.0012, 0.030, 0.019), (0.052, 0.0012, 0.0055), (0.0035, 0.0095, 0.050)
CHAMPAGNE = (0.80, 0.62, 0.42)


def room(color, wash, z=0.0, depth=2.6):
    """Une pièce laquée : mur cannelé éclairé d'en haut, sol brillant qui reflète l'objet."""
    pitch, count, n = 0.17, 90, 10
    verts, half = [], pitch * count / 2
    for i in range(count * n + 1):
        x = i * pitch / n - half
        y = depth + 0.055 * abs(math.sin(math.pi * i / n)) ** 0.7
        verts += [(x, y, z), (x, y, z + 16)]
    faces = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(count * n)]
    mesh(verts, faces, mat(color, 0.42, Specular_IOR_Level=0.10))
    lacquer = mat(tuple(c * 0.55 for c in color), 0.16, Specular_IOR_Level=0.5)
    box((30, 24, 0.02), (0, -8, z - 0.01), noise(lacquer, 1.4, 0.13, 0.20))
    for x in (-1.6, 1.6):
        light((x, depth - 2.2, z + 9), (x * 0.4, depth, z + 1.2), 2.2, wash, (1, 0.93, 0.84), 0.4)


def frame(m, parent=None):
    """Écran de vitrine : une lame de métal champagne, sans marque ni clavier."""
    slab(3.42, 2.54, 0.07, 0.06, mat(CHAMPAGNE, 0.22, 1.0), 0.012, (0, 0.036, 0), parent)
    slab(3.36, 2.48, 0.006, 0.045, mat((0.002, 0.002, 0.003), 0.12, Specular_IOR_Level=0.12), parent=parent)
    panel(3.30, 3.30 * 1000 / 1366, 0.03, m, (0, -0.0045, 0), parent)


def curtain(side, m):
    """Un pan de velours. La fonction rendue place ses plis selon l'ouverture."""
    nu, nz, top = 800, 32, 6.5
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nz))
    faces = [
        (j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i)
        for j in range(nz - 1)
        for i in range(nu - 1)
    ]
    o = mesh([(0, 0, 0)] * (nu * nz), faces, m)
    seed = 0.0 if side > 0 else 1.7
    phase = 2 * np.pi * 10 * u + 1.1 * np.sin(2 * np.pi * 1.7 * u + seed) + 0.7 * np.sin(2 * np.pi * 3.1 * u + 2 * seed)
    phase += 0.35 * np.sin(2.2 * v + 5 * u + seed)
    size = 0.72 + 0.28 * np.sin(2 * np.pi * 2.3 * u + 1.3 + seed)

    def place(t):
        # le bas de l'étoffe suit le haut avec un léger retard
        k = np.clip((t - 0.06 * (1 - v)) / 0.94, 0, 1)
        k = k * k * k * (k * (6 * k - 15) + 10)
        inner, outer = -0.10 + 2.72 * k, 4.6
        deep = (0.13 + 0.06 * k) * size * (1.25 - 0.45 * v)
        x = inner + (outer - inner) * u - 0.42 * deep * np.sin(2 * phase)
        y = deep * np.sin(phase)
        y -= 0.10 * (1 - v) ** 3
        co = np.stack([side * x, -1.5 + (0.07 if side > 0 else 0) + y, v * top - 0.03], -1)
        o.data.vertices.foreach_set("co", co.astype(np.float32).ravel())
        o.data.update()

    return place


def velvet(color):
    m = mat(color, 0.62, Specular_IOR_Level=0.15, Sheen_Weight=0.7, Sheen_Roughness=0.35)
    next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Sheen Tint"].default_value = (0.10, 0.55, 0.38, 1)
    return m


def rideau():
    """Un rideau de velours s'écarte et dévoile une vitrine : le site."""
    studio(0.02)
    room(EMERAUDE, 620)
    m, glow = display("site.png")
    screen = pivot((0, 0, 1.31))
    frame(m, screen)
    fabric = velvet((0.0016, 0.046, 0.029))
    halves = [curtain(side, fabric) for side in (-1, 1)]
    light((-6.5, -4.2, 4.5), (0, -1.5, 1.6), 1.2, 620, (1, 0.93, 0.82), 4)
    light((6, -4, 3), (0.5, -1.5, 1.5), 1, 110, (0.86, 1, 0.95), 4)
    light((0, -5, 6), (0, 0, 1.4), 2.5, 90, (1, 0.95, 0.88), 1)

    def step(t):
        o = ease(t, 0, 0.8)
        for place in halves:
            place(min(max((t - 0.02) / 0.80, 0), 1))
        glow.default_value = mix(0.25, 1, ease(t, 0.12, 0.5))
        look((0, -13, mix(1.55, 1.9, o)), (0, 0, 1.35), mix(58, 63, o), 0.082, (mix(88, 100, o), 0.08))

    return step


def tube(points, radius, m, parent):
    c = bpy.data.curves.new("t", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = "3D", radius, 8, True
    s = c.splines.new("POLY")
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (*q, 1)
    s.use_smooth = True
    o = bpy.data.objects.new("t", c)
    o.parent = parent
    sc.collection.objects.link(o)
    c.materials.append(m)
    return o


def ribbon(path, width, thick, m, parent):
    """Bande bombée le long d'un arc : (x, z, nx, nz) pour chaque point."""
    n, verts = 20, []
    for x, z, nx, nz in path:
        for k in range(n):
            a = 2 * math.pi * k / n
            y = math.copysign(abs(math.cos(a)) ** 0.55, math.cos(a)) * width / 2
            e = math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)) * thick / 2
            verts.append((x + nx * e, y, z + nz * e))
    faces = [
        (i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k)
        for i in range(len(path) - 1)
        for k in range(n)
    ]
    faces += [tuple(range(n)), tuple(reversed(range(len(verts) - n, len(verts))))]
    o = mesh(verts, faces, m)
    o.parent = parent
    return o


def ring(w, h, tubes, m, parent, loc):
    """Coussin : boudin ovale dans le plan XZ."""
    n, k, verts = 96, 28, []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        cx = math.copysign(abs(c) ** 0.85, c) * w / 2
        cz = math.copysign(abs(s) ** 0.85, s) * h / 2
        for j in range(k):
            b = 2 * math.pi * j / k
            verts.append((cx + c * tubes * math.cos(b), tubes * 1.05 * math.sin(b), cz + s * tubes * math.cos(b)))
    faces = [
        (i * k + j, i * k + (j + 1) % k, (i + 1) % n * k + (j + 1) % k, (i + 1) % n * k + j)
        for i in range(n)
        for j in range(k)
    ]
    o = mesh(verts, faces, m)
    o.location, o.parent = loc, parent
    return o


def headset():
    """Casque en cuir grenat et métal champagne."""
    steel = mat(CHAMPAGNE, 0.16, 1.0)
    shell = noise(mat((0.15, 0.006, 0.016), 0.42, Coat_Weight=0.25, Coat_Roughness=0.3), 160, 0.36, 0.48, bump=0.10)
    fabric = noise(mat((0.075, 0.004, 0.010), 0.8, Sheen_Weight=0.3), 90, 0.7, 0.9, bump=0.3)
    phones = pivot()
    for side in (-1, 1):
        cup = pivot((side * 0.66, 0, 0), phones)
        cup.rotation_euler = (0, 0, side * math.pi / 2)
        # après rotation, -Y local regarde vers l'extérieur du casque
        slab(0.80, 1.02, 0.27, 0.36, shell, 0.10, (0, -0.10, 0), cup)
        slab(0.52, 0.74, 0.02, 0.25, shell, 0.008, (0, -0.238, 0), cup)
        slab(0.74, 0.96, 0.05, 0.34, steel, 0.02, (0, 0.045, 0), cup)
        ring(0.50, 0.70, 0.115, fabric, cup, (0, 0.13, 0))
        slab(0.52, 0.74, 0.02, 0.25, mat((0.03, 0.03, 0.03), 0.9), loc=(0, 0.08, 0), parent=cup)
        bow = [math.radians(a) for a in range(-36, 1, 3)]
        tube([(side * 0.80 * math.cos(a), 0, 0.86 + 0.68 * math.sin(a)) for a in bow], 0.026, steel, phones)
    arc = []
    for i in range(65):
        a = math.radians(mix(-8, 188, i / 64))
        arc.append((0.80 * math.cos(a), 0.86 + 0.68 * math.sin(a), math.cos(a), math.sin(a)))
    ribbon(arc, 0.30, 0.075, shell, phones)
    inner = [(0.93 * x, 0.86 + 0.925 * (z - 0.86), nx, nz) for x, z, nx, nz in arc[12:-12]]
    ribbon(inner, 0.25, 0.07, fabric, phones)
    return phones


def casque():
    """Un casque sort de l'écran d'une boutique en ligne."""
    studio(0.05)
    room(GRENAT, 430)
    m, _ = display("boutique.png")
    tab = pivot((0, 0, 1.31))
    frame(m, tab)
    phones = headset()
    light((-4.5, -5, 6), (0, 0, 1), 1.4, 330, (1, 0.94, 0.86), 3)
    light((5, -2, 3), (0.5, -1, 1), 0.7, 170, (1, 0.90, 0.84), 4)
    light((0, -1, 6), (0.4, -1, 1), 3, 130, (1, 0.95, 0.9), 1)

    def step(t):
        o = ease(t, 0, 0.85)
        # Au départ le casque est à plat, comme une photo sur la page. Il prend
        # du volume en avançant, sans jamais passer derrière l'écran.
        relief = ease(t, 0, 0.5)
        size = mix(0.70, mix(0.86, 1.0, o), relief)
        phones.location = (
            mix(0, 0.80, o),
            mix(-0.06, mix(0.10, -1.5, o), relief) - 0.9 * relief * (1 - relief),
            mix(1.12, mix(1.22, 0.80, o), relief),
        )
        phones.scale = (size, size * mix(0.03, 1, relief), size)
        phones.rotation_euler = (math.radians(mix(0, -4, o)), 0, math.radians(mix(0, 38, ease(t, 0.1, 1))))
        tab.rotation_euler = (0, 0, math.radians(mix(0, -9, o)))
        look((0, -13, mix(1.9, 2.4, o)), (0, 0, 1.3), 63, 0.082, (100, 0.08))

    return step


PHONE = 1.646, 2.356, 0.104  # moitié d'un iPhone Duo : 2 unités pour 10 cm


def phone():
    """Téléphone pliant. Rend le pivot et la fonction qui l'ouvre, de 0 à 1."""
    w, h, d = PHONE
    titanium = mat(CHAMPAGNE, 0.20, 1.0)
    back = mat((0.012, 0.022, 0.075), 0.30, 0.2, Coat_Weight=0.5, Coat_Roughness=0.15)
    glass = mat((0.002, 0.002, 0.003), 0.08)
    root = pivot()
    right, left = pivot(parent=root), pivot(parent=root)
    outer, inner = 0.17, 0.015
    inside, glow_in = display("app-dedans.png")
    outside, glow_out = display("app-dehors.png")
    bezel = 0.045
    for half, side, u in ((right, 1, (0.5, 1)), (left, -1, (0, 0.5))):
        round_ = (outer, inner, inner, outer) if side == 1 else (inner, outer, outer, inner)
        cx = side * w / 2
        slab(w - 0.006, h, d, round_, titanium, 0.034, (cx, d / 2 + 0.001, 0), half)
        lip = tuple(max(r - 0.02, 0.004) for r in round_)
        slab(w - 0.02, h - 0.04, 0.004, lip, glass, loc=(cx, 0.001, 0), parent=half)
        lit = tuple(max(r - bezel, 0.002) for r in round_)
        panel(w - bezel, h - 2 * bezel, lit, inside, (side * (w - bezel) / 2, -0.0025, 0), half, u)
        slab(w - 0.05, h - 0.05, 0.004, lip, back if side == 1 else glass, loc=(cx, d + 0.001, 0), parent=half)
    # écran extérieur, au dos de la moitié gauche
    lit = tuple(max(r - 0.05, 0.03) for r in (outer, 0.08, 0.08, outer))
    panel(w - 0.13, h - 0.11, lit, outside, (-w / 2 - 0.005, d + 0.0045, 0), left, back=True)
    for z in (0.90, 0.48):
        for r, y, m in ((0.17, 0.05, titanium), (0.145, 0.056, glass)):
            bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=0.06, location=(w - 0.30, d + y - 0.02, z), rotation=(math.pi / 2, 0, 0), vertices=96)
            bpy.context.object.data.materials.append(m)
            bpy.context.object.parent = right
    slab(0.02, 0.34, 0.05, 0.01, titanium, 0.006, (w + 0.001, d / 2, 0.42), right)
    # charnière : demi-cylindre toujours tourné vers l'extérieur du pli
    spine, n, verts = pivot(parent=root), 24, []
    for z in (-h / 2 + 0.03, h / 2 - 0.03):
        verts += [(d * math.cos(math.pi * i / n), d * math.sin(math.pi * i / n), z) for i in range(n + 1)]
    faces = [(i, i + 1, i + n + 2, i + n + 1) for i in range(n)]
    faces += [tuple(reversed(range(n + 1))), tuple(range(n + 1, 2 * n + 2))]
    mesh(verts, faces, mat(tuple(c * 0.7 for c in CHAMPAGNE), 0.34, 1.0)).parent = spine

    # contre-jours : ils dessinent les tranches sans se refléter dans les écrans
    edges = bpy.data.collections.new("tranches")
    for o in [root, *root.children_recursive]:
        if o.type in ("MESH", "CURVE") and o.active_material not in (inside, outside, glass):
            edges.objects.link(o)

    def unfold(o):
        angle = mix(math.pi, 0, o)
        left.rotation_euler = (0, 0, angle)
        spine.rotation_euler = (0, 0, angle / 2)
        glow_in.default_value = ease(o, 0.12, 0.6)
        glow_out.default_value = 1 - ease(o, 0.35, 0.6)

    return root, unfold, edges


def rim(edges):
    """Contre-jours réservés aux tranches du téléphone."""
    for o in (
        light((-5, 1.6, 1.5), (0, 0, 0), 1.2, 420, (1, 0.95, 0.88), 6),
        light((5, 1.6, 1.5), (0, 0, 0), 1.2, 420, (1, 0.95, 0.88), 6),
        light((0, 1.5, 5), (0, 0, 0), 5, 200, (1, 1, 1), 1),
        light((-3.5, -6, 2), (0, 0, 0), 2, 130, (1, 0.96, 0.9), 5),
        light((3.5, -6, -1), (0, 0, 0), 1, 60, (1, 0.96, 0.9), 5),
    ):
        o.light_linking.receiver_collection = edges


def duo():
    """Un téléphone pliant s'ouvre comme un livre."""
    studio(0.0)
    w, h, _ = PHONE
    room(SAPHIR, 640, -h / 2 - 0.02)
    root, unfold, edges = phone()
    rim(edges)

    def step(t):
        o = ease(t, 0.16, 0.86)
        unfold(o)
        root.location = (mix(-w / 2, 0, o), 0, 0)
        root.rotation_euler = (0, 0, math.radians(mix(mix(26, -20, ease(t, 0, 0.45)), 0, ease(t, 0.4, 1))))
        # à demi ouvert, le volet avance vers la caméra : on recule pour qu'il reste sous le titre
        back = 1 - 0.13 * math.sin(math.pi * ease(t, 0.12, 0.9))
        look((0, -13, mix(0.6, 0.4, t)), (0, 0, 0), mix(66, 65, t) * back, 0.082, (103 * back, 0.08))

    return step


def famille():
    """Les trois objets réunis, pour une image fixe très large."""
    studio(0.03)
    room(EMERAUDE, 620)
    m, _ = display("site.png")
    frame(m, pivot((0, 0.6, 1.31)))
    phones = headset()
    phones.location, phones.scale = (-2.75, -0.7, 0.45), (0.86,) * 3
    phones.rotation_euler = (0, 0, math.radians(-32))
    root, unfold, edges = phone()
    unfold(1)
    root.location, root.scale = (2.85, -0.5, 0.80), (0.67,) * 3
    root.rotation_euler = (0, 0, math.radians(-14))
    rim(edges)
    light((-5, -5, 5.5), (-1, 0, 1), 1.6, 420, (1, 0.94, 0.86), 3)
    light((0, -2, 6), (0, -0.5, 1), 5, 160, (1, 0.95, 0.9), 1)
    return lambda t: look((0, -13, 2.2), (0, 0, 1.45), 59.4, 0.04)


step = {"rideau": rideau, "casque": casque, "duo": duo, "famille": famille}[name]()
sc.render.engine = "CYCLES"
cy = sc.cycles
cy.device, cy.samples, cy.use_denoising, cy.denoiser = "CPU", SPP, True, "OPENIMAGEDENOISE"
cy.use_adaptive_sampling, cy.adaptive_threshold = True, 0.1
cy.adaptive_min_samples = 3
cy.denoising_quality, cy.denoising_prefilter = "BALANCED", "FAST"
cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 2, 1, 2, 0
cy.caustics_refractive = cy.caustics_reflective = False
cy.sample_clamp_indirect, cy.blur_glossy = 4, 0.5
sc.render.use_persistent_data = True
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.view_settings.view_transform = "Standard"
sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGB"
os.makedirs(out, exist_ok=True)
for t in times:
    f = os.path.abspath(f"{out}/{name}-{round(t * 1000):04d}.png")
    if os.path.exists(f):
        continue
    step(t)
    sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    print("ok", f, flush=True)
