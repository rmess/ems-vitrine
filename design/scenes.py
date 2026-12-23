"""Séquences 3D de l'accueil. Usage : python scenes.py vitrine|coffret|telephone dossier largeur hauteur échantillons t0 t1 ..."""
import math, sys, os
import bpy
from mathutils import Vector

name, out, W, H, SPP = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:6])
times = [float(v) for v in sys.argv[6:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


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


def slab(w, h, d, r, m, edge=0.0):
    """Rectangle à coins ronds (plan XZ), épaisseur selon Y."""
    c = bpy.data.curves.new("s", "CURVE")
    c.dimensions, c.fill_mode, c.extrude = "2D", "BOTH", d / 2 - edge
    c.bevel_depth, c.bevel_resolution, c.offset = edge, 6, -edge
    s = c.splines.new("POLY")
    pts = []
    for k, (cx, cy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(17):
            a = math.pi / 2 * (k + i / 16)
            pts.append((cx * (w / 2 - r) + r * math.cos(a), cy * (h / 2 - r) + r * math.sin(a)))
    s.points.add(len(pts) - 1)
    for p, (x, y) in zip(s.points, pts):
        p.co = (x, y, 0, 1)
    s.use_cyclic_u = True
    o = bpy.data.objects.new("s", c)
    o.rotation_euler = (math.pi / 2, 0, 0)
    sc.collection.objects.link(o)
    c.materials.append(m)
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


def look(eye, at, lens, shift=0.0, up=0.0, f=None):
    cam.location = eye
    d = Vector(at) - Vector(eye)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens, cam.data.shift_x, cam.data.shift_y = lens, shift, up
    cam.data.dof.use_dof = f is not None
    if f:
        cam.data.dof.aperture_fstop, cam.data.dof.focus_distance = f, d.length


world = bpy.data.worlds.new("w")
sc.world = world
if world.node_tree is None:
    world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
WARM, COLD = (1, 0.62, 0.30), (0.42, 0.72, 0.80)


def vitrine():
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.10, 0.22, 0.26, 1), 0.035
    wall = noise(mat((0.030, 0.034, 0.036), 0.7), 3, 0.45, 0.8, bump=0.35)
    asphalt = noise(mat((0.012, 0.013, 0.014), 0.2), 0.55, 0.03, 0.42, bump=0.0, detail=8)
    frame = mat((0.02, 0.02, 0.02), 0.28, 0.9)
    box((60, 40, 0.1), (0, -14, -0.05), asphalt)
    box((60, 1.6, 0.14), (0, 0.2, 0.05), noise(mat((0.03, 0.03, 0.032), 0.4), 1.2, 0.1, 0.5), 0.02)
    # façade percée : baie de 5 × 2.9
    for s, l in [((20, 0.5, 9), (-12.5, 1.2, 4.5)), ((20, 0.5, 9), (12.5, 1.2, 4.5)), ((5, 0.5, 5.5), (0, 1.2, 6.15)), ((5, 0.5, 0.4), (0, 1.2, 0.2))]:
        box(s, l, wall)
    for x in range(-20, 21, 2):
        if abs(x) > 3:
            box((0.05, 0.1, 9), (x, 0.93, 4.5), wall)
    for s, l in [((5.1, 0.12, 0.07), (0, 0.93, 0.42)), ((5.1, 0.12, 0.07), (0, 0.93, 3.4)), ((0.07, 0.12, 3), (-2.5, 0.93, 1.9)), ((0.07, 0.12, 3), (2.5, 0.93, 1.9))]:
        box(s, l, frame, 0.008)
    room = mat((0.42, 0.24, 0.13), 0.7)
    box((5, 3, 0.1), (0, 2.8, 0.38), noise(mat((0.30, 0.17, 0.09), 0.3), 2, 0.16, 0.4, stretch=(1, 9, 1)))
    box((5, 3, 0.1), (0, 2.8, 3.45), mat((0.2, 0.12, 0.08), 0.8))
    for x in (-2.52, 2.52):
        box((0.05, 3, 3.2), (x, 2.8, 1.9), room)
    # rideau plissé
    v, f, n = [], [], 700
    for i in range(n + 1):
        x = -2.5 + 5 * i / n
        a = x * 21 + 0.9 * math.sin(x * 2.3)
        for z in (0.4, 3.42):
            v.append((x, 4.05 + 0.085 * math.sin(a) + 0.03 * math.sin(a * 2 + z), z))
    f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]
    mesh(v, f, mat((0.36, 0.085, 0.035), 0.75, Sheen_Weight=0.5))
    # fauteuil : un ruban continu
    pts = [Vector(p) for p in [(-0.62, 0.05), (0.30, 0.05), (0.78, 0.05), (0.80, 0.50), (0.32, 0.47), (-0.30, 0.36), (-0.52, 0.42), (-0.70, 0.92), (-0.86, 1.36)]]
    ctrl = [pts[0] * 2 - pts[1], *pts, pts[-1] * 2 - pts[-2]]
    line = []
    for i in range(len(ctrl) - 3):  # B-spline uniforme : courbure continue
        p0, p1, p2, p3 = ctrl[i : i + 4]
        for j in range(24):
            u = j / 24
            line.append((p0 * (1 - u) ** 3 + p1 * (3 * u**3 - 6 * u * u + 4) + p2 * (-3 * u**3 + 3 * u * u + 3 * u + 1) + p3 * u**3) / 6)
    pr, w2, t2, r2 = [], 0.40, 0.05, 0.048
    for k, (cx, cy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(9):
            a = math.pi / 2 * (k + i / 8)
            pr.append((cx * (t2 - r2) + r2 * math.cos(a), cy * (w2 - r2) + r2 * math.sin(a)))
    v, f, n = [], [], len(pr)
    for i, q in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        nx, nz = -d.y, d.x
        end = min(i, len(line) - 1 - i) / 5
        k = math.sqrt(1 - (1 - min(end, 1)) ** 2) if end < 1 else 1
        v += [(q.x + nx * o * max(k, 0.05), y * (0.9 + 0.1 * k), q.y + nz * o * max(k, 0.05)) for o, y in pr]
    for i in range(len(line) - 1):
        f += [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for j in range(n)]
    f += [tuple(range(n)), tuple(range((len(line) - 1) * n, len(line) * n))]
    chair = mesh(v, f, noise(mat((0.78, 0.60, 0.40), 0.85, Sheen_Weight=0.4), 160, 0.8, 0.95, bump=0.2))
    chair.location, chair.rotation_euler = (0.2, 2.5, 0.515), (0, 0, math.radians(-28))
    bpy.ops.mesh.primitive_cylinder_add(radius=1.25, depth=0.09, location=(0.2, 2.5, 0.47), vertices=128)
    d = bpy.context.object
    d.data.materials.append(mat((0.5, 0.34, 0.2), 0.45))
    b = d.modifiers.new("b", "BEVEL"); b.width, b.segments = 0.012, 3
    # lampe globe
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.21, location=(-1.35, 2.7, 2.35), segments=48, ring_count=24)
    g = bpy.context.object
    gm = mat((1, 0.8, 0.6), 0.4)
    p = next(n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Emission Color"].default_value, p.inputs["Emission Strength"].default_value = (1, 0.66, 0.36, 1), 9
    g.data.materials.append(gm)
    [setattr(q, "use_smooth", True) for q in g.data.polygons]
    box((0.012, 0.012, 1), (-1.35, 2.7, 3.0), frame)
    light((0.8, 1.7, 3.3), (0.2, 2.6, 0.6), 1.2, 95, WARM, 0.5)
    light((0, 3.6, 3.35), (0, 4.05, 0.4), 4.6, 60, (1, 0.5, 0.2), 0.15)
    light((-14, -10, 9), (0, 0, 1), 5, 260, COLD)
    light((9, -3, 7), (6, 1, 2), 1.5, 50, COLD)

    def step(t):
        e = ease(t)
        look((mix(-3.4, -0.45, e), mix(-13.5, -5.1, e), mix(0.95, 1.28, e)), (mix(0.0, 0.2, e), 2.0, mix(1.75, 1.62, e)), mix(33, 35, e), mix(-0.17, -0.27, e), mix(0.03, 0.0, e))

    return step


def rue():
    """La même rue, vue de l'autre côté, au ras du sol mouillé."""
    vitrine()

    def step(t):
        look((5.6, -10.5, 0.42), (0.6, 1.5, 1.35), 40, -0.16, 0.02)

    return step


def coffret():
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.1, 0.2, 0.24, 1), 0.02
    floor = box((40, 40, 0.1), (0, 0, -0.05), noise(mat((0.012, 0.013, 0.014), 0.3), 9, 0.24, 0.30))
    paper = noise(mat((0.034, 0.036, 0.036), 0.5), 60, 0.42, 0.6, bump=0.08)
    gold = mat((0.9, 0.52, 0.26), 0.22, 1.0)
    inner = mat((0.55, 0.22, 0.09), 0.75)
    a, hh, th = 1.5, 1.05, 0.05
    for s, l in [((a, th, hh), (0, -a / 2, hh / 2)), ((a, th, hh), (0, a / 2, hh / 2)), ((th, a - th, hh), (-a / 2, 0, hh / 2)), ((th, a - th, hh), (a / 2, 0, hh / 2)), ((a, a, th), (0, 0, th / 2))]:
        box(s, l, paper, 0.008)
    i = a / 2 - th / 2 - 0.004
    for s, l in [((2 * i, 0.004, hh - 0.03), (0, -i, hh / 2)), ((2 * i, 0.004, hh - 0.03), (0, i, hh / 2)), ((0.004, 2 * i, hh - 0.03), (-i, 0, hh / 2)), ((0.004, 2 * i, hh - 0.03), (i, 0, hh / 2))]:
        box(s, l, inner)
    box((2 * i, 2 * i, 0.30), (0, 0, 0.2), inner, 0.03)
    lid = bpy.data.objects.new("lid", None)
    sc.collection.objects.link(lid)
    b = a + 0.08
    for s, l in [((b, b, th), (0, 0, 0.15)), ((b, th, 0.32), (0, -b / 2 + th / 2, 0)), ((b, th, 0.32), (0, b / 2 - th / 2, 0)), ((th, b, 0.32), (-b / 2 + th / 2, 0, 0)), ((th, b, 0.32), (b / 2 - th / 2, 0, 0))]:
        o = box(s, l, paper, 0.008)
        o.parent = lid
    box((b + 0.004, 0.13, 0.006), (0, 0, 0.177), gold, 0.002).parent = lid
    for y in (-1, 1):
        box((0.13, 0.006, 0.325), (0, y * (b / 2 + 0.001), 0), gold, 0.002).parent = lid
    box((0.13, b + 0.004, 0.006), (0, 0, 0.18), gold, 0.002).parent = lid
    # flacon
    fl = bpy.data.objects.new("fl", None)
    sc.collection.objects.link(fl)
    glass = mat((1, 0.93, 0.85), 0.0, Transmission_Weight=1.0, IOR=1.48)
    liquid = mat((1, 0.33, 0.05), 0.0, Transmission_Weight=1.0, IOR=1.34)
    for o in (slab(0.62, 0.80, 0.30, 0.09, glass, 0.035), slab(0.48, 0.52, 0.185, 0.05, liquid, 0.02)):
        o.parent = fl
    fl.children[1].location = (0, 0, -0.06)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.085, depth=0.10, location=(0, 0, 0.44), vertices=96)
    n = bpy.context.object; n.data.materials.append(gold); n.parent = fl
    cap = mat((0.012, 0.012, 0.012), 0.12, 0.0, Coat_Weight=1.0)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.14, depth=0.27, location=(0, 0, 0.625), vertices=128)
    k = bpy.context.object; k.data.materials.append(cap); k.parent = fl
    m = k.modifiers.new("b", "BEVEL"); m.width, m.segments = 0.014, 4
    [setattr(q, "use_smooth", True) for q in k.data.polygons]; k.modifiers.new("w", "WEIGHTED_NORMAL")
    glow = light((0, 0, 0.37), (0, 0, 3), 1.25, 0, WARM)
    cold = light((-4.2, 1.0, 2.2), (0, 0, 0.8), 0.8, 130, COLD, 3.0)
    # la lumière froide dessine les arêtes du coffret, sans tache au sol
    lit = bpy.data.collections.new("lit")
    for o in sc.objects:
        if o.type in ("MESH", "CURVE") and o is not floor:
            lit.objects.link(o)
    cold.light_linking.receiver_collection = lit
    light((3.6, 1.6, 2.2), (0, 0, 0.9), 0.7, 170, (1, 0.72, 0.46), 3.0, spread=70)
    light((-1.2, -4.0, 5.2), (0, 0, 0.6), 1.6, 70, (0.85, 0.95, 1), spread=50)
    # contre-jour vu à travers le verre seulement
    halo = light((0, 1.5, 1.4), (0, -6, 2.1), 1.5, 0, (1, 0.60, 0.28), 1.7)
    halo.visible_glossy = halo.visible_diffuse = False

    def step(t):
        o = ease(t, 0.06, 0.8)
        tilt = ease(o, 0.12, 0.9)  # le couvercle s'incline une fois dégagé
        lid.location = (0.10 * tilt, 0.25 * tilt, mix(hh - 0.10, 3.9, o))
        lid.rotation_euler = (math.radians(-17 * tilt), math.radians(11 * tilt), math.radians(9 * tilt))
        r = ease(t, 0.12, 1.0)
        fl.scale = (0.92, 0.92, 0.92)
        fl.location = (0, 0, mix(0.36, 1.40, r))
        fl.rotation_euler = (0, 0, math.radians(mix(-50, 16, r)))
        halo.location.z = fl.location.z
        halo.data.energy = 8 * ease(t, 0.12, 0.5)
        glow.data.energy = 75 * ease(t, 0.05, 0.4)
        e = ease(t)
        look((mix(2.0, 1.1, e), mix(-6.4, -6.0, e), mix(3.0, 2.1, e)), (0, 0, mix(0.62, 1.12, e)), 48, -0.19, 0, None)

    return step


def telephone():
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.1, 0.2, 0.24, 1), 0.02
    ph = bpy.data.objects.new("ph", None)
    sc.collection.objects.link(ph)
    metal = noise(mat((0.62, 0.42, 0.28), 0.25, 1.0), 40, 0.25, 0.28)
    front = mat((0.004, 0.004, 0.005), 0.03, Coat_Weight=1.0)
    back = mat((0.10, 0.055, 0.035), 0.38, 0.5, Coat_Weight=0.4, Coat_Roughness=0.3)
    parts = [slab(1.44, 2.98, 0.155, 0.235, metal, 0.03), slab(1.40, 2.94, 0.161, 0.215, front, 0.004)]
    bk = slab(1.40, 2.94, 0.02, 0.215, back, 0.004); bk.location = (0, 0.075, 0); parts.append(bk)
    for z, h in ((0.62, 0.34), (0.2, 0.34)):
        parts.append(box((0.02, 0.05, h), (-0.722, 0, z), metal, 0.008))
    parts.append(box((0.02, 0.05, 0.5), (0.722, 0, 0.4), metal, 0.008))
    parts.append(slab(0.62, 0.62, 0.05, 0.16, back, 0.012)); parts[-1].location = (0.32, 0.095, 1.02)
    for x, z in ((0.18, 1.16), (0.46, 1.16), (0.18, 0.88)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.05, location=(x, 0.125, z), rotation=(math.pi / 2, 0, 0), vertices=96)
        l = bpy.context.object; l.data.materials.append(metal); parts.append(l)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.098, depth=0.054, location=(x, 0.125, z), rotation=(math.pi / 2, 0, 0), vertices=96)
        l = bpy.context.object; l.data.materials.append(front); parts.append(l)
    # écran
    sm = bpy.data.materials.new("e")
    if sm.node_tree is None:
        sm.use_nodes = True
    t = sm.node_tree
    p = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value, p.inputs["Roughness"].default_value = (0, 0, 0, 1), 0.04
    if os.path.exists("ecran.png"):
        im = t.nodes.new("ShaderNodeTexImage"); im.image = bpy.data.images.load(os.path.abspath("ecran.png"))
        t.links.new(im.outputs[0], p.inputs["Emission Color"])
    w, h, r = 1.33, 2.87, 0.185
    v = []
    for k, (cx, cy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(17):
            a = math.pi / 2 * (k + i / 16)
            v.append((cx * (w / 2 - r) + r * math.cos(a), -0.0815, cy * (h / 2 - r) + r * math.sin(a)))
    s = mesh(v, [tuple(reversed(range(len(v))))], sm, False)
    uv = s.data.uv_layers.new()
    for l in s.data.loops:
        q = v[l.vertex_index]
        uv.data[l.index].uv = (q[0] / w + 0.5, q[2] / h + 0.5)
    parts.append(s)
    for o in parts:
        o.parent = ph
    # les contre-jours dessinent les tranches ; le verre ne les reflète pas, sinon un rectangle blanc le traverse
    edges = bpy.data.collections.new("tranches")
    for o in parts:
        if o not in (parts[1], s):
            edges.objects.link(o)
    for o in (
        light((-3.6, 1.6, 1.4), (0, 0, 0), 0.8, 190, COLD, 4.5),
        light((3.4, 1.8, 1.2), (0, 0, 0), 0.8, 210, (1, 0.62, 0.34), 4.5),
    ):
        o.light_linking.receiver_collection = edges
    # ces deux lumières éclairent sans se refléter en bandes sur l'écran
    for o in (
        light((-2.6, -5.2, 0.6), (0, 0, 0), 0.6, 95, (1, 0.86, 0.72), 12.0),
        light((3.2, -5.0, 0.4), (0, 0, 0), 0.4, 60, COLD, 12.0),
    ):
        o.visible_glossy = False
    light((0, 3.5, 5), (0, 0, 0), 3, 60, WARM, 0.6)

    def step(t):
        e = ease(t)
        ph.rotation_euler = (math.radians(mix(-6, -3, e)), math.radians(mix(-9, 5, e)), math.radians(mix(-152, 24, e)))
        ph.location = (0, 0, mix(-0.05, 0.05, e))
        p.inputs["Emission Strength"].default_value = 1.15 * ease(t, 0.42, 0.72)
        look((0.2, mix(-9.6, -8.7, e), mix(0.5, 0.3, e)), (0, 0, -0.05), 50, -0.19, 0, None)

    return step


step = {"vitrine": vitrine, "rue": rue, "coffret": coffret, "telephone": telephone}[name]()
sc.render.engine = "CYCLES"
cy = sc.cycles
cy.device, cy.samples, cy.use_denoising, cy.denoiser = "CPU", SPP, True, "OPENIMAGEDENOISE"
cy.use_adaptive_sampling, cy.adaptive_threshold = True, 0.03
cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 10, 3, 4, 10
cy.caustics_refractive = cy.caustics_reflective = False
cy.sample_clamp_indirect, cy.blur_glossy = 4, 0.5
sc.render.use_persistent_data = True
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = {"vitrine": 0.4, "rue": 0.4, "coffret": 0.3, "telephone": 0.3}[name]
sc.render.image_settings.file_format = "PNG"
os.makedirs(out, exist_ok=True)
for t in times:
    f = os.path.abspath(f"{out}/{name}-{round(t * 1000):04d}.png")
    if os.path.exists(f):
        continue
    step(t)
    sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    print("ok", f, flush=True)
