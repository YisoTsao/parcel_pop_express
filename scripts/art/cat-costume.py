"""Authored postage apron and cabin furniture in the game's forest-post palette."""
import math

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau
PINE = "#356550"
MOSS = "#739460"
LINEN = "#F8DEB4"
GOLD = "#D9A853"


def paint(name, srgb, roughness=.84):
    mat = bpy.data.materials.new(name)
    r, g, b = [int(srgb[i:i+2], 16) / 255 for i in (1, 3, 5)]
    mat.diffuse_color = (*[c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in (r, g, b)], 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = mat.diffuse_color
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


class Surface:
    def __init__(self, materials):
        self.verts, self.faces, self.palette, self.samples = [], [], [], []
        self.materials = materials

    def grid(self, width, height, sampler, mat, inner=None):
        start = len(self.verts)
        layers = (sampler,) if inner is None else (sampler, inner)
        for sample in layers:
            for j in range(height + 1):
                for i in range(width + 1):
                    p, skin_sample = sample(i / width, j / height)
                    self.verts.append(p)
                    self.samples.append(skin_sample)
        row = width + 1
        layer = row * (height + 1)
        for j in range(height):
            for i in range(width):
                a = start + j * row + i
                self.face((a, a+1, a+row+1, a+row), mat)
                if inner:
                    b = a + layer
                    self.face((b+row, b+row+1, b+1, b), mat)
        if inner:
            edge = [start + i for i in range(row)]
            edge += [start + j * row + width for j in range(1, height + 1)]
            edge += [start + height * row + i for i in range(width - 1, -1, -1)]
            edge += [start + j * row for j in range(height - 1, 0, -1)]
            for a, b in zip(edge, edge[1:] + edge[:1]):
                self.face((b, a, a+layer, b+layer), mat)

    def face(self, verts, color):
        self.faces.append(verts)
        self.palette.append(color)

    def mesh(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        for mat in self.materials:
            mesh.materials.append(mat)
        for poly, index in zip(mesh.polygons, self.palette):
            poly.material_index = index
            poly.use_smooth = True
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def apron(body):
    bvh = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices[:] for p in body.data.polygons])
    mats = [
        paint("Forest twill", "#244B35"), paint("Folded moss binding", "#59734A"),
        paint("Saddle thread", LINEN), paint("Brass rivet", GOLD, .42),
    ]
    fabric = Surface(mats)

    def shell(angle, height, ease):
        ray = Vector((math.sin(angle), -math.cos(angle), 0))
        hit, _, _, _ = bvh.ray_cast(Vector((0, -.073, height)), ray, .315)
        if hit is None:
            raise ValueError(f"Apron has no fitting surface at {angle:.3f}/{height:.3f}")
        return hit + ray * ease, hit

    def panel(u, v, ease):
        a = (2 * u - 1) * (1.35 - .34 * v)
        lower = .261 + .035 * (2 * u - 1) ** 6
        upper = .475 - .049 * (2 * u - 1) ** 4
        return shell(a, lower + (upper - lower) * v, ease)

    fabric.grid(36, 20, lambda u, v: panel(u, v, .022), 0, lambda u, v: panel(u, v, .011))
    for lo, hi, color in [(0, .049, 1), (.941, 1, 1), (.318, .35, 1)]:
        fabric.grid(36, 3, lambda u, v, lo=lo, hi=hi: panel(u, lo + (hi - lo) * v, .024), color)
    for lo, hi in [(0, .034), (.966, 1)]:
        fabric.grid(3, 20, lambda u, v, lo=lo, hi=hi: panel(lo + (hi - lo) * u, v, .025), 1)
    # A functional-looking envelope pocket with a flap, brass pin and running stitches.
    def pocket(u, v, ease):
        return shell((2 * u - 1) * (.38 + .12 * v), .303 + .083 * v + .010 * (2 * u - 1) ** 6, ease)

    fabric.grid(12, 5, lambda u, v: pocket(u, v, .034 + .008 * math.sin(math.pi * u) * math.sin(math.pi * v)),
                1, lambda u, v: pocket(u, v, .023))
    fabric.grid(12, 3, lambda u, v: pocket(u, .75 + .25 * v - .15 * math.sin(math.pi * u) * (1 - v), .046), 0)
    for i in range(13):
        fabric.grid(1, 1, lambda u, v, i=i: pocket(.037 + .071 * i + .036 * u, .145 + .016 * v, .043), 2)
    for side in (-1, 1):
        def strap(u, v, thickness):
            offset = u - .5
            front, _ = shell(side * (.48 + .20 * offset), .437, .023)
            rear, _ = shell(side * (2.38 - .21 * offset), .413, .024)
            rise = math.sin(math.pi * v)
            point = front.lerp(rear, v)
            point.x = point.x * (1 - rise) + side * (.154 + .040 * offset) * rise
            point.z += .156 * rise**.72 + thickness
            skin = Vector((side * min(abs(point.x), .125), point.y, point.z))
            return point, skin

        fabric.grid(8, 26, lambda u, v: strap(u, v, .005), 1, lambda u, v: strap(u, v, -.003))
    # The waist tie joins the bib to both shoulder straps at the back.
    fabric.grid(64, 4, lambda u, v: shell(math.tau * u, .401 + .022 * v, .022), 1,
                lambda u, v: shell(math.tau * u, .401 + .022 * v, .014))
    def button(u, v):
        angle = TAU * (1 - u)
        return shell(.068 * v * math.cos(angle), .365 + .015 * v * math.sin(angle), .051 - .004 * v**2)
    fabric.grid(18, 4, button, 3)
    return fabric.mesh("PostOfficeApron"), fabric.samples


def revolved(name, center, rings, materials, sides=48, exponent=1):
    shape = Surface(materials)
    for rx, ry, z, _ in rings:
        for i in range(sides):
            t = TAU * i / sides
            def arc(x):
                return math.copysign(abs(x) ** exponent, x)
            shape.verts.append((center[0] + rx * arc(math.cos(t)), center[1] + ry * arc(math.sin(t)), z + center[2]))
    for j in range(len(rings) - 1):
        for i in range(sides):
            a = j * sides + i
            b = j * sides + (i + 1) % sides
            shape.face((a, b, b + sides, a + sides), rings[j][3])
    shape.face(tuple(range(sides-1, -1, -1)), rings[0][3])
    shape.face(tuple(range((len(rings)-1)*sides, len(rings)*sides)), rings[-1][3])
    return shape.mesh(name)


def cabin():
    moss = paint("Bed moss canvas", MOSS)
    dark = paint("Bed forest cloth", PINE)
    thread = paint("Piping and linen", LINEN)
    ceramic = paint("Cream slip glaze", "#EBCC99", .43)
    brick = paint("Postal red glaze", "#AC5945", .45)
    food = paint("Toasted cat biscuits", "#A96F43")
    bed = revolved("SleepMat", (-.50, -.035, 0), [
        (.36, .57, -.032, 1), (.41, .61, -.014, 1), (.435, .633, .026, 2),
        (.428, .626, .037, 1), (.407, .608, .052, 0), (.37, .555, .061, 0),
    ], [moss, dark, thread], exponent=.53)
    pillow = revolved("Bolster", (-.5, -.215, .054), [
        (.167, .072, 0, 2), (.193, .091, .010, 2), (.195, .089, .018, 0),
        (.173, .075, .024, 0), (.11, .045, .028, 0),
    ], [thread, dark, moss], sides=36, exponent=.66)
    bowl = revolved("FoodBowl", (.63, -.53, 0), [
        (.113, .106, .003, 1), (.131, .123, .013, 1), (.159, .148, .097, 1),
        (.161, .15, .109, 0), (.155, .145, .117, 0), (.144, .134, .111, 0),
        (.138, .131, .096, 0), (.093, .087, .038, 0),
    ], [ceramic, brick])
    kibble = Surface([food])
    for i in range(15):
        angle = i * 2.4
        radius = .082 * math.sqrt(i / 14)
        x, y = .63 + radius * math.cos(angle), -.53 + radius * math.sin(angle) * .9
        start = len(kibble.verts)
        for level, r in [(.04, .015), (.062 + .007 * math.sin(i), .013)]:
            for k in range(5):
                t = angle + k * TAU / 5
                kibble.verts.append((x + r * math.cos(t), y + r * math.sin(t), level))
        for j in range(5):
            n = (j + 1) % 5
            kibble.face((start+j, start+n, start+n+5, start+j+5), 0)
        kibble.face(tuple(range(start+5, start+10)), 0)
    return [bed, pillow, bowl, kibble.mesh("Kibble")]


def courier_cap(socket):
    dark = paint("Cap forest canvas", "#31563E")
    rib = paint("Cap brim and piping", "#273F2E")
    gold = paint("Embroidered postal paw", "#EDC679")
    crown = revolved("CanvasCrown", (0, -.072, 0), [
        (.149, .171, .889, 1), (.172, .189, .891, 1), (.177, .197, .902, 1),
        (.183, .202, .915, 0), (.186, .202, .932, 0), (.184, .198, .948, 0),
        (.177, .190, .969, 0), (.167, .178, .985, 0), (.148, .157, 1.003, 0),
        (.124, .130, 1.017, 0), (.096, .10, 1.027, 0), (.065, .068, 1.033, 0),
        (.034, .035, 1.036, 0), (.010, .010, 1.037, 0),
    ], [dark, rib], sides=96)
    brim = Surface([rib])

    def bill(u, v, bottom=False):
        a = 2.82 * (u - .5)
        reach = max(0, math.cos(a / 1.42 * math.pi / 2)) ** .63
        return (Vector((
            math.sin(a) * (.175 + .045 * v * reach),
            -.072 - math.cos(a) * (.188 + .105 * v * reach),
            .902 - .015 * (u * 2 - 1)**2 - .027 * (v * reach)**1.22 - (.009 if bottom else 0),
        )), None)
    brim.grid(60, 10, bill, 0, lambda u, v: bill(u, v, True))
    # Embroidered yarn sits slightly proud of the front panel.
    paw = Surface([gold])
    for x, h, rx, rz in [
        (0, .947, .022, .014), (-.024, .962, .008, .010), (-.009, .974, .008, .01),
        (.009, .974, .008, .01), (.024, .962, .008, .01),
    ]:
        start = len(paw.verts)
        def stitch(px, pz, offset=0):
            return (px, -.271 + (pz - .948) * .39 + px**2 * 2.3 - offset, pz)
        paw.verts.append(stitch(x, h, .0036))
        for i in range(24):
            a = TAU * i / 24
            paw.verts.append(stitch(x + math.cos(a) * rx, h + math.sin(a) * rz))
        for i in range(24):
            paw.face((start, start + 1 + i, start + 1 + ((i + 1) % 24)), 0)
    parts = [crown, brim.mesh("BoundBrim"), paw.mesh("PawEmbroidery")]
    # Socket rest coordinates become the model origin. All axes match the master.
    from mathutils import Matrix
    for part in parts:
        part.data.transform(Matrix.Translation(-Vector(socket)))
    return parts
