"""Export the eight cat collection pieces against the shipped master rest pose."""
import importlib.util
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("cat_pipeline", Path(__file__).with_name("cat-pipeline.py"))
pipeline = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pipeline)
art = pipeline.costume
TAU = math.tau
OUT = pipeline.OUTPUT / "collection"

PAJAMAS = {
    "star-pajamas": ("#73A8DE", "#5285BD", "#B9D9F4", "#FFDB83", "#F9E8AA"),
    "moon-pajamas": ("#AD96CE", "#806BB0", "#DBC9EF", "#FCDBAD", "#F6E6CE"),
}
RAINCOATS = {
    "honey-raincoat": ("#F5BD55", "#E5A040", "#FFE3A0", "#9E6F3D", "#DA8E3E"),
    "sage-raincoat": ("#6A9C83", "#47785D", "#DAE3AD", "#46644D", "#D9AF63"),
}
SAILORS = {
    "navy-sailor": ("#FFF2D6", "#284C77", "#3B6289", "#B54E45", "#FEF6E5"),
    "coral-sailor": ("#FFF4DC", "#B75E52", "#D88B75", "#4A7060", "#FFF1D7"),
}
PACKS = {
    "moss-backpack": ("#79964F", "#446549", "#ADD071", "#E5B55B", "#C17949"),
    "cream-backpack": ("#DFBD88", "#8E6548", "#F0D7AE", "#C5755A", "#6C9276"),
}


def lerp(a, b, u):
    return a + (b - a) * u


# The table stops below the jaw and inside the upper arm roots. Sleeves cover the shoulder junction.
TORSO = [
    (.195, .168, .122, .14), (.225, .196, .138, .154), (.257, .211, .156, .178),
    (.286, .213, .165, .181), (.319, .207, .167, .167), (.360, .201, .164, .159),
    (.404, .195, .159, .147), (.448, .186, .152, .134), (.482, .178, .146, .129),
    (.514, .162, .138, .120), (.538, .143, .122, .111), (.551, .126, .120, .105),
]


def torso(angle, z, ease=0):
    for low, high in zip(TORSO, TORSO[1:]):
        if z <= high[0]:
            break
    u = max(0, min(1, (z - low[0]) / (high[0] - low[0])))
    x, front, back = [lerp(low[i], high[i], u) for i in (1, 2, 3)]
    sine, cosine = math.sin(angle), math.cos(angle)
    exponent = .88
    return Vector((math.copysign(abs(sine) ** exponent, sine) * (x + ease),
                   -.073 - math.copysign(abs(cosine) ** exponent, cosine) * ((front if cosine >= 0 else back) + ease), z))


def chest(angle, height, ease, bounds):
    """Fit the front panel to the body and blend into the shoulder pattern."""
    pattern = torso(angle, height)
    front = abs(math.remainder(angle, TAU))
    fitted = 1 - pipeline.blend(.78, 1.17, front)
    if fitted:
        ray = Vector((math.sin(angle), -math.cos(angle), 0))
        hit, _, _, _ = bounds.ray_cast(Vector((0, -.073, height)), ray, .32)
        if hit is not None:
            pattern = pattern.lerp(hit, fitted)
    return pattern + torso(angle, height, ease) - torso(angle, height), pattern


def radial(height, angle, ease, bvh, anchor, style):
    if style == "arm":
        ray = Vector((0, -math.cos(angle), math.sin(angle)))
        origin = Vector((height * anchor, -.066, .498))
        limit = .10
    else:
        ray = Vector((anchor * math.sin(angle), -math.cos(angle), 0))
        origin = Vector((anchor * .112, -.073, height))
        limit = .13
    hit, _, _, distance = bvh.ray_cast(origin, ray, limit)
    if hit is None:
        distance = .068 if style == "arm" else .088
    # The opening and cuff retain a round silhouette at the shoulder/hip junction.
    target = min(limit, distance) + ease
    return origin + ray * target, origin + ray * distance


def part(surface, width, rows, sample, material, depth=.006):
    surface.grid(width, rows, lambda u, v: sample(u, v, 0), material,
                 (lambda u, v: sample(u, v, -depth)) if depth else None)


def petal(surface, center, outline, skin, color):
    start = len(surface.verts)
    surface.verts.extend([center, *outline])
    surface.samples.extend([skin] * (len(outline) + 1))
    for i in range(len(outline)):
        surface.face((start, start + 1 + i, start + 1 + (i + 1) % len(outline)), color)


def button(surface, center, size, skin, color):
    points = [center + Vector((size * math.sin(TAU * i / 16), 0, size * math.cos(TAU * i / 16))) for i in range(16)]
    petal(surface, center, points, skin, color)


def moon(surface, a, z, size, radius, color):
    def patch(u, v, extra):
        t = lerp(.015, math.pi - .015, v)
        span = math.sin(t)
        x = size * lerp(-span, -.33 * span + .22 * span**2, u)
        h = z + size * math.cos(t)
        return torso(a + x / radius, h, .018 + extra), torso(a + x / radius, h, -.012)
    part(surface, 3, 16, patch, color, 0)


def outfit(name, colors, kind, bvh):
    surface = art.Surface([art.paint(name + " " + label, color, .67 if kind == "rain" else .87)
                          for label, color in zip(("cloth", "seams", "trim", "hardware", "detail"), colors)])
    bottom, cuff = {"pajama": (.23, .10), "rain": (.22, 0), "sailor": (.245, .133)}[kind]

    def shirt(u, v, extra):
        a = TAU * (u - .5)
        hem = bottom + (.08 if kind == "rain" else .05) * max(0, -math.cos(a)) ** 5
        collar = .55 - .033 * max(0, math.cos(a)) ** 4
        z = lerp(hem, collar, v)
        if kind == "sailor":
            front = max(0, math.cos(a)) ** 2
            ease = .013 - front * lerp(.002, .009, pipeline.blend(.76, 1, v))
            return chest(a, z, ease + extra, bvh)
        return torso(a, z, .013 + extra), torso(a, z, -.012)

    part(surface, 64, 20, shirt, 0)
    for lo, hi, color in [(0, .045, 1), (.962, 1, 2)]:
        part(surface, 64, 2, lambda u, v, extra, lo=lo, hi=hi: shirt(u, lerp(lo, hi, v), extra + .003), color, 0)
    for side in (-1, 1):
        length = {"pajama": .326, "rain": .357, "sailor": .273}[kind]
        def sleeve(u, v, extra):
            root_ease = .026
            ease = lerp(root_ease, .018, pipeline.blend(0, .58, v)) if kind == "sailor" else lerp(root_ease, .018, v)
            start = .119
            return radial(lerp(start, length, v), TAU * (1-u if side == 1 else u), ease + extra, bvh, side, "arm")
        part(surface, 36, 12, sleeve, 0)
        for lo, hi, color in ([(.69, .74, 1), (.86, .925, 1), (.95, 1, 2)] if kind == "sailor" else [(.88, 1, 2)]):
            part(surface, 36, 2, lambda u, v, e, lo=lo, hi=hi: sleeve(u, lerp(lo, hi, v), e + .004), color, 0)

    if cuff:
        def waist(u, v, extra):
            a = TAU * (u - .5)
            back = max(0, -math.cos(a)) ** 5
            z = lerp(.174 + .100 * back, bottom + .03 + .047 * back, v)
            if kind == "sailor":
                return chest(a, z, lerp(.022, -.004, pipeline.blend(.6, 1, v)) + extra, bvh)
            return torso(a, z, lerp(.015, .005, v) + extra), torso(a, z, -.014)
        part(surface, 60, 12, waist, 1 if kind == "sailor" else 0)
        for side in (-1, 1):
            def leg(u, v, extra):
                return radial(lerp(cuff, .217, v), TAU * (1-u if side == -1 else u), .016 + .005 * v + extra, bvh, side, "leg")
            part(surface, 36, 12, leg, 1 if kind == "sailor" else 0)
            part(surface, 36, 2, lambda u, v, e: leg(u, v * .15, e + .004), 2 if kind == "pajama" else 1, 0)

    if kind != "sailor":
        def placket(u, v, extra):
            z = lerp(bottom + .023, .521, v)
            a = (u - .5) * .24
            return torso(a, z, .021 + extra), torso(a, z, -.012)
        part(surface, 6, 14, placket, 1 if kind == "rain" else 2, 0)
        for z in (.294, .349, .405, .46, .502):
            button(surface, torso(0, z, .026), .0085 if kind == "rain" else .0064, torso(0, z, -.012), 3)

    if kind == "pajama":
        symbol = "star" if name == "star-pajamas" else "moon"
        # Surface-following applique around the front and shoulders, away from the placket.
        for i, (a, z) in enumerate([(-.58,.29),(.65,.305),(-.48,.372),(.58,.384),(-.95,.41),
                                    (.88,.446),(-.42,.467),(.44,.486),(-.93,.327),(1,.348)]):
            size = .011 + .004 * (i % 3)
            center = torso(a, z, .016)
            r = math.hypot(center.x, center.y + .073)
            outline = []
            if symbol == "moon" and i % 3 != 1:
                moon(surface, a, z, size * 1.25, r, 3)
                continue
            for j in range(10):
                t = TAU * j / 10
                f = 1 if j % 2 == 0 else .46
                outline.append(torso(a + math.sin(t) * size * f / r, z + math.cos(t) * size * f, .017))
            petal(surface, center, outline, torso(a, z, -.012), 3 if i % 2 else 4)
        pocket(surface, .64, .414, .26, .061, 1, 2)
    if kind == "rain":
        for a in (-.66, .66):
            pocket(surface, a, .304, .43, .068, 4, 2)
        hood(surface)
    if kind == "sailor":
        sailor_collar(surface, bvh)
    return surface.mesh(name), surface.samples


def pocket(surface, angle, low, width, height, color, trim):
    def cloth(u, v, extra):
        a = angle + (u - .5) * width * (.75 + .25 * v)
        z = low + height * v + .008 * (2 * u - 1) ** 4
        return torso(a, z, .031 + extra), torso(a, z, -.01)
    part(surface, 10, 6, cloth, color)
    part(surface, 10, 2, lambda u, v, e: cloth(u, .82 + v * .18, e + .004), trim, 0)


def sailor_collar(surface, bounds):
    for side in (-1, 1):
        def flap(u, v, extra):
            u = 1 - u if side == -1 else u
            a = side * lerp(.015 + .63 * v, 2.83, u)
            upper = .527 + .019 * pipeline.blend(.65, 1.25, abs(a))
            z = lerp(.412 + .103 * math.sin(u * math.pi) - .077 * u**5, upper, v)
            ease = lerp(.024, .013, pipeline.blend(.67, 1, v) * max(0, math.cos(a)) ** 2)
            return chest(a, z, ease + extra, bounds)
        part(surface, 35, 10, flap, 1)
        for low, high in ((.06, .135), (.22, .27)):
            part(surface, 35, 2, lambda u, v, e: flap(u, lerp(low, high, v), e + .003), 4, 0)
    z = .42
    center, skin = chest(0, z, .036, bounds)
    for side in (-1, 1):
        for outline in [
            [(0,0),(.043,.024),(.05,-.002),(.021,-.009)],
            [(0,0),(.012,-.048),(.029,-.038),(.017,-.012)],
        ]:
            petal(surface, center, [center + Vector((side * x, -.005, dz)) for x, dz in outline], skin, 3)
    button(surface, center + Vector((0, -.009, 0)), .012, skin, 3)


HOOD_PROFILE = [
    # Height, width, front depth, back depth, half-angle of the face opening.
    (.535,.133,.105,.123,1.60), (.573,.175,.133,.154,1.37),
    (.620,.259,.181,.216,1.26), (.675,.307,.224,.246,1.28),
    (.735,.325,.241,.260,1.23), (.802,.319,.229,.253,1.10),
    (.875,.314,.218,.242,.91), (.933,.309,.205,.227,.72),
    (.978,.281,.181,.200,.54), (1.014,.228,.156,.165,.40),
    (1.041,.150,.111,.118,.25), (1.058,.057,.050,.057,.10),
    (1.063,.004,.005,.006,.02),
]


def hood(surface):
    # An even hood volume clears the eyes, whiskers and ear tips. Only the base follows the neck.
    def shell(u, v, extra):
        z = lerp(HOOD_PROFILE[0][0], HOOD_PROFILE[-1][0], v)
        for low, high in zip(HOOD_PROFILE, HOOD_PROFILE[1:]):
            if z <= high[0]:
                break
        t = max(0, min(1, (z - low[0]) / (high[0] - low[0])))
        x, front, back, gap = [lerp(low[i], high[i], t) for i in (1, 2, 3, 4)]
        a = lerp(gap, TAU - gap, u)
        sine, cosine = math.sin(a), math.cos(a)
        depth = front if cosine >= 0 else back
        p = Vector((max(.003, x + extra) * sine, -.072 - max(.003, depth + extra) * cosine, z))
        head = max(.08, min(1, .08 + v * 5.1))
        return p, {"Head": head, "Neck": 1 - head}

    part(surface, 64, 40, shell, 0, .010)
    for low, high in ((0, .023), (.977, 1)):
        part(surface, 3, 40, lambda u, v, e: shell(lerp(low, high, u), v, e + .005), 2, 0)


def box(name, size, location, mat, radius):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = obj.modifiers.new("Rounded seams", "BEVEL")
    bevel.width, bevel.segments = radius, 4
    normal = obj.modifiers.new("Smooth fabric normals", "WEIGHTED_NORMAL")
    normal.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    bpy.ops.object.modifier_apply(modifier=normal.name)
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def strap(name, points, width, mat):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 8
    data.bevel_depth = width
    data.bevel_resolution = 3
    data.use_fill_caps = True
    path = data.splines.new("BEZIER")
    path.bezier_points.add(len(points) - 1)
    for knot, coordinate in zip(path.bezier_points, points):
        knot.co = coordinate
        knot.handle_left_type = knot.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.data.materials.append(mat)
    return obj


def backpack(name, colors):
    m = [art.paint(name + " " + label, color, .53 if i == 3 else .83)
         for i, (label, color) in enumerate(zip(("canvas","binding","flap","hardware","patch"), colors))]
    objects = [
        box("Padded back", (.29,.085,.31), (0,.072,-.047), m[1], .036),
        box("Main canvas", (.32,.165,.33), (0,.133,-.05), m[0], .073),
        box("Front pocket", (.235,.07,.139), (0,.216,-.104), m[2], .029),
        box("Pocket lid", (.252,.062,.043), (0,.244,-.052), m[0], .018),
        box("Roll top", (.305,.144,.072), (0,.152,.098), m[2], .033),
        strap("Carry handle", [(-.065,.098,.099),(-.041,.113,.155),(.041,.113,.155),(.065,.098,.099)], .014, m[1]),
        strap("Zip cord", [(-.111,.236,.063),(0,.239,.061),(.112,.235,.063)], .005, m[1]),
    ]
    for side in (-1, 1):
        x = side * .111
        objects.extend([
            strap("Padded shoulder loop", [(x,.095,.089),(x,.057,.112),(x,-.035,.108),
                 (x*1.12,-.109,.07),(x*1.18,-.139,-.015),(x*1.26,-.09,-.101),(x,.082,-.173)], .019, m[1]),
            box("Pocket stitches", (.018,.014,.050), (side*.07,.272,-.054), m[4], .005),
            box("Metal buckle", (.025,.017,.026), (side*.07,.282,-.048), m[3], .005),
        ])
    if name == "cream-backpack":
        objects.append(box("Contrast lower panel", (.285,.127,.075), (0,.151,-.186), m[4], .034))
    else:
        objects.append(box("Trail patch", (.075,.016,.039), (0,.226,.026), m[4], .007))
    return pipeline.bake_palette(objects, name)


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    pipeline.reset()
    body = pipeline.import_mesh(pipeline.BODY)
    pipeline.normalize(body)
    rig = pipeline.armature()
    bvh = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices[:] for p in body.data.polygons])
    for collection, kind in ((PAJAMAS, "pajama"), (RAINCOATS, "rain"), (SAILORS, "sailor")):
        for name, palette in collection.items():
            obj, samples = outfit(name, palette, kind, bvh)
            pipeline.bake_palette([obj], name)
            pipeline.bind(obj, rig, (p if isinstance(p, dict) else pipeline.weights(p) for p in samples))
            pipeline.export(OUT / (name + ".glb"), [rig, obj])
            bpy.data.objects.remove(obj, do_unlink=True)
    for name, palette in PACKS.items():
        obj = backpack(name, palette)
        # Blender's active input has a transform. Bake it exactly once so Socket_Back is the origin.
        world = obj.matrix_world.copy()
        obj.data.transform(world)
        obj.matrix_world = Matrix.Identity(4)
        pipeline.export(OUT / (name + ".glb"), [obj])
        bpy.data.objects.remove(obj, do_unlink=True)


if __name__ == "__main__":
    build()
