"""Author and export the illustrated six-piece winter set on the production cat rig."""
import argparse
import importlib.util
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("coat", Path(__file__).with_name("cat-winter-coat.py"))
coat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(coat)
pipeline, art, shapes = coat.pipeline, coat.art, coat.collection
torso, part, lerp, TAU = shapes.torso, shapes.part, shapes.lerp, math.tau
FIELD, EDGE, CREAM, SOFT, ACCENT, LEAF, WOOD = range(7)
PIECES = [
    ("reindeer-knit", "Reindeer Knit", "reindeer", ("#F1DCB5", "#AE392D", "#F3DCB5", "#E8CDA0", "#AC382E", "#657452", "#996548")),
    ("alpine-puffer", "Alpine Puffer", "puffer", ("#6093BD", "#497294", "#F5E4C9", "#82A8C2", "#DCE8EC", "#427584", "#8E6647")),
    ("vanilla-sherpa", "Vanilla Sherpa", "sherpa", ("#EAD0A7", "#D8AE7D", "#FFE7C0", "#F3D9AD", "#D3A978", "#657452", "#AC7751")),
    ("daisy-knit", "Daisy Knit", "daisy", ("#294675", "#23355F", "#F1D9AE", "#3C5B81", "#B94335", "#739174", "#E1AC53")),
    ("scarlet-duffle", "Scarlet Duffle", "duffle", ("#A63730", "#782B28", "#F7DCB3", "#BD4E41", "#E9B977", "#657452", "#906038")),
]
HONEY = "honey-snowflake-coat"


def fabric_normal(kind):
    size = 128
    image = bpy.data.images.new("Winter " + kind + " normal", width=size, height=size, alpha=False)
    image.colorspace_settings.name = "Non-Color"

    def height(u, v):
        if kind == "knit":
            return .52 * math.cos(TAU * (4 * u + .24 * math.cos(TAU * 4 * v))) + .18 * math.cos(TAU * 8 * v)
        if kind == "fleece":
            return (.34 * math.sin(TAU * (11 * u + 9 * v)) * math.sin(TAU * (7 * u - 12 * v))
                    + .22 * math.sin(TAU * (19 * u - 5 * v)) * math.cos(TAU * (3 * u + 17 * v)))
        return .16 * math.cos(TAU * (18 * u + 12 * v)) + .11 * math.cos(TAU * (14 * u - 16 * v))

    steps = []
    for y in range(size):
        for x in range(size):
            u, v = x / size, y / size
            sx = height(u - 1 / size, v) - height(u + 1 / size, v)
            sy = height(u, v - 1 / size) - height(u, v + 1 / size)
            n = Vector((sx * .85, sy * .85, 1)).normalized()
            steps.extend((n.x * .5 + .5, n.y * .5 + .5, n.z * .5 + .5, 1))
    image.pixels.foreach_set(steps)
    image.pack()
    return image


def textile(obj, materials, dyed_color=None):
    # Store UVs and a packed tangent-space normal so the same cloth reads in Blender and glTF.
    mesh = obj.data
    uv = mesh.uv_layers.new(name="Fabric UV")
    for face in mesh.polygons:
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        horizontal, vertical = ((1, 2), (0, 2), (0, 1))[axis]
        for index in face.loop_indices:
            p = mesh.vertices[mesh.loops[index].vertex_index].co
            uv.data[index].uv = (p[horizontal] * 10, p[vertical] * 10)
    for mat, kind in zip(mesh.materials, materials, strict=True):
        if kind is None:
            continue
        nodes = mat.node_tree.nodes
        shader = nodes["Principled BSDF"]
        for link in list(shader.inputs["Normal"].links):
            mat.node_tree.links.remove(link)
        source = nodes.new("ShaderNodeTexImage")
        source.image = kind
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = .7
        color = dyed_color or mat.diffuse_color[:3]
        shader.inputs["Sheen Tint"].default_value = (*[.04 + .4 * channel for channel in color], 1)
        shader.inputs["Sheen Weight"].default_value = .13
        shader.inputs["Sheen Roughness"].default_value = .72
        shader.inputs["Specular IOR Level"].default_value = .22
        mat.node_tree.links.new(source.outputs["Color"], normal.inputs["Color"])
        mat.node_tree.links.new(normal.outputs["Normal"], shader.inputs["Normal"])


def trace(surface, sample, points, material, radius=.0034):
    for (x, z), (x1, z1) in zip(points, points[1:]):
        coat.tube(surface, lambda t: sample(lerp(x, x1, t), lerp(z, z1, t)), radius, material, 4, 7)


def snowflake(surface, sample, x, z, size, material=CREAM):
    for ray in range(6):
        a = TAU * ray / 6
        dx, dz = math.sin(a) * size, math.cos(a) * size
        trace(surface, sample, [(x, z), (x + dx, z + dz)], material)
        for hand in (-1, 1):
            t = a + math.pi / 3 * hand
            trace(surface, sample, [(x + dx * .56, z + dz * .56),
                                     (x + dx * .56 + size * .36 * math.sin(t),
                                      z + dz * .56 + size * .36 * math.cos(t))], material, .0025)


def patch(surface, sample, outline, material):
    skin = [sample(*p) for p in outline]
    base = len(surface.verts)
    surface.verts.extend(p for p, _ in skin)
    surface.samples.extend(w for _, w in skin)
    surface.face(tuple(range(base, base + len(skin))), material)


def winter_piece(name, style, palette, body_bounds):
    materials = [art.paint(f"{name} {label}", c, roughness) for label, c, roughness in zip(
        ("cloth", "binding", "cream trim", "panels", "decoration", "leaf", "fasteners"),
        palette, (.91, .88, .92, .9, .83, .85, .63), strict=True)]
    s = art.Surface(materials)
    knit = style in {"reindeer", "daisy"}
    puffer = style == "puffer"
    bottom = .234 if knit else .205

    def hem_and_neck(a):
        back = max(0, -math.cos(a))
        low = bottom + (.062 if knit else .097) * back**6 + coat.SIDE_HEM_LIFT * coat.paw_clearance(a)
        high = (.532 if style in {"sherpa", "duffle"} else .553) - .026 * max(0, math.cos(a))**3
        return low, high

    def shell(a, t, extra=0):
        low, high = hem_and_neck(a)
        z = lerp(low, high, t)
        volume = .020 + .025 * (1 - t)**1.7 + .008 * math.sin(math.pi * t)
        if puffer:
            volume += .025 * abs(math.sin(4 * math.pi * t))**.75
        volume *= 1 - .78 * coat.paw_clearance(a)
        return torso(a, z, volume + extra), torso(a, z, -.012)

    def wrapped(u, v, extra):
        return shell(TAU * u, v, extra)

    coat.wrapped_shell(s, 72, 40 if puffer else 26, wrapped, FIELD, .009)
    part(s, 72, 5, lambda u, v, extra: wrapped(u, v * (.135 if knit else .045),
         extra + .004 + (.003 * math.cos(TAU * u * 56) if knit else 0)), EDGE, 0)
    if puffer:
        for base in (.245, .493, .741):
            part(s, 72, 2, lambda u, v, e, base=base: wrapped(u, base + .012 * v, e + .0014), EDGE, 0)

    def chest(x, z, extra=.006):
        a = x / .225
        low, high = hem_and_neck(a)
        t = (z - low) / (high - low)
        return shell(a, min(.99, max(.035, t)), extra)

    for side in (-1, 1):
        length = coat.SLEEVE_END - (.014 if knit else 0)
        def arm(u, v, extra):
            a = TAU * (1 - u if side == 1 else u)
            bulk = .015 + (.014 if puffer else .010) * math.sin(math.pi * v)
            if puffer:
                bulk += .007 * abs(math.sin(TAU * v))
            return shapes.radial(lerp(.117, length, v), a, bulk + extra, body_bounds, side, "arm")

        part(s, 36, 17, arm, FIELD, .008)
        cuff = EDGE if knit or puffer else CREAM
        part(s, 48, 7, lambda u, v, e: arm(u, .82 + .19 * v,
             e + .007 + .005 * math.sin(math.pi * v) + (.002 * math.cos(TAU * u * 24) if knit else 0)), cuff, .006)
        if style == "reindeer":
            for offset in (.38, .58, .70):
                part(s, 36, 2, lambda u, v, e, offset=offset: arm(u, offset + .044 * v + .027 * math.cos(TAU * u * 5), e + .003), ACCENT, 0)
        if style == "daisy":
            sample = lambda x, z: arm(.50 - side * (.39 + 1.65 * z), .43 + 4 * x, .006)
            snowflake(s, sample, 0, 0, .025)
        if not knit and not puffer:
            def pouch(u, v, extra):
                x = side * .088 + (u - .5) * (.070 + .022 * v)
                return chest(x, .232 + .093 * v + .013 * (2 * u - 1)**4, extra + .017)
            part(s, 14, 12, pouch, SOFT, .008)
            part(s, 20, 6, lambda u, v, e: pouch(u, .72 + .28 * v, e + .005), CREAM, .007)
            if style == "duffle":
                point, skin = pouch(.5, .60, .009)
                coat.rounded_detail(s, point, (.011, .007, .011), skin, WOOD)
        if puffer:
            trace(s, lambda x, z: chest(x, z, .012), [(side * .090, .325), (side * .125, .297)], CREAM, .009)

    # Ribbed turtleneck, padded standing collar or a folded shearling collar.
    def collar(u, v):
        a = TAU * u
        front = max(0, math.cos(a))**5
        if knit:
            rib = .0036 * math.cos(36 * a)
            p = Vector(((.137 + .016 * math.cos(TAU * v) + rib) * math.sin(a),
                        -.073 - (.124 + .015 * math.cos(TAU * v) + rib) * math.cos(a),
                        .548 + .027 * math.sin(TAU * v) - .021 * front))
        else:
            size = .036 if puffer else .043
            radius = .148 if puffer else .158
            folded = 0 if puffer else max(0, -math.cos(a))**2
            p = Vector(((radius + size * math.cos(TAU * v)) * math.sin(a),
                        -.073 - (.137 + size * math.cos(TAU * v)) * math.cos(a) + .049 * folded,
                        .547 + size * .73 * math.sin(TAU * v) - (.034 if puffer else .058) * front - .039 * folded))
        return p, {"Neck": .55, "Chest": .45}

    s.grid(96, 16, collar, (CREAM if style in {"reindeer", "sherpa", "duffle"} else FIELD))

    if knit:
        color = ACCENT if style == "reindeer" else CREAM
        for z in ((.292, .457) if style == "reindeer" else (.306,)):
            for x in range(-9, 9):
                start = x * .021
                trace(s, chest, [(start, z), (start + .0105, z + .011), (start + .021, z)], color, .0037)
        if style == "reindeer":
            snowflake(s, chest, 0, .376, .035, ACCENT)
            for side in (-1, 1):
                def deer(x, z):
                    return side * (.110 + x), z
                outline = [(-.054,.366),(-.039,.390),(.012,.395),(.025,.404),(.015,.422),(.035,.429),
                           (.049,.414),(.045,.403),(.032,.397),(.033,.374),(.046,.350),(.031,.344),
                           (.019,.357),(.005,.376),(-.024,.373),(-.029,.347),(-.044,.347),(-.039,.371)]
                patch(s, chest, [deer(*p) for p in outline], ACCENT)
                for horn in (((.025,.418),(.011,.447),(.001,.454)), ((.032,.421),(.039,.453)),
                             ((.016,.438),(.001,.442)), ((.035,.439),(.050,.447))):
                    trace(s, chest, [deer(*p) for p in horn], ACCENT, .0037)
        else:
            center, skin = chest(0, .400)
            for ray in range(8):
                a = TAU * ray / 8
                p, skin = chest(math.sin(a) * .025, .400 + math.cos(a) * .025)
                coat.rounded_detail(s, p, (.010, .004, .020), skin, CREAM, rotation=a)
            center, skin = chest(0, .4, .009)
            coat.rounded_detail(s, center, (.012, .006, .012), skin, WOOD)
            for hand in (-1, 1):
                trace(s, chest, [(hand * .041, .341), (hand * .096, .351), (hand * .142, .388)], LEAF)
                for x,z in ((.075,.355), (.102,.365), (.123,.379)):
                    trace(s, chest, [(hand*x,z),(hand*(x-.008),z+.014)], LEAF, .004)
                for x,z in ((.11,.394),(.134,.407),(.151,.397)):
                    p, skin = chest(hand*x,z)
                    coat.rounded_detail(s, p, (.009, .005, .009), skin, ACCENT)
    if puffer:
        trace(s, lambda x, z: chest(x, z, .011), [(0, .219), (0, .522)], CREAM, .0064)
        for z in [.230 + i * .010 for i in range(29)]:
            trace(s, lambda x, z: chest(x, z, .012), [(-.006,z),(.006,z)], ACCENT, .002)
        for side in (-1, 1):
            snowflake(s, chest, side * .083, .441, .029)
            for x,z in ((.055,.294),(.110,.313),(.172,.285)):
                patch(s, chest, [(side*(x-.042), .247), (side*x, z), (side*(x+.038), .247)], SOFT)
                patch(s, lambda a,b: chest(a,b,.009), [(side*(x-.014),z-.013),(side*x,z),(side*(x+.013),z-.017)], CREAM)
            for x,z in ((.089,.247),(.141,.25),(.182,.247)):
                for raise_by in (0, .009, .017):
                    patch(s, lambda a,b: chest(a,b,.012), [(side*(x-.013),z+raise_by),(side*x,z+raise_by+.020),(side*(x+.013),z+raise_by)], LEAF)
        snowflake(s, lambda x,z: chest(x,z,.020), 0, .478, .016)
    if style == "duffle":
        for z in (.286,.369,.452):
            for y in (-.004,.004):
                trace(s, lambda x,b: chest(x,b,.013), [(-.049,z+y),(.049,z+y)], CREAM, .0045)
            for x in (-.055,.055):
                p, skin = chest(x,z,.013)
                coat.rounded_detail(s,p,(.012,.008,.014),skin,ACCENT)
            trace(s, lambda x,b: chest(x,b,.021), [(-.008,z-.018),(.009,z+.018)], ACCENT, .010)
    if style == "sherpa":
        for side in (-1, 1):
            trace(s, lambda x,z: chest(x,z,.017), [(0,.487),(side*.032,.507),(side*.063,.489),
                (side*.033,.473),(0,.487),(side*.031,.435),(side*.045,.405)], WOOD, .007)
            p, skin = chest(side*.045,.392,.022)
            coat.rounded_detail(s,p,(.024,.024,.025),skin,CREAM,.10)
    return s.mesh(name), s.samples


def hide(obj, hidden):
    obj.hide_render = hidden
    obj.hide_set(hidden)


def shoot(name, output, size, camera):
    coat.camera_angle(*camera)
    coat.render(output / (name + ".png"), size)


def build(reference, output, review, source, rebuild_uniform):
    bpy.ops.wm.open_mainfile(filepath=str(pipeline.ROOT / "art-source/cat/CAT_MASTER_RIG.blend"))
    body, rig = (bpy.data.objects[key] for key in ("CatBody", pipeline.MASTER))
    scene = bpy.context.scene
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    for light, position in zip((o for o in scene.objects if o.type == "LIGHT"),
                               ((-2.2, -3.0, 3.5), (2.4, 1.3, 2.6))):
        light.location = position
        light.rotation_euler = (Vector((0, 0, .53)) - light.location).to_track_quat("-Z", "Y").to_euler()
    coat.set_pose(rig)
    for key in ("CourierCap", "PostOfficeApron"):
        bpy.data.objects.remove(bpy.data.objects[key], do_unlink=True)
    image = bpy.data.images.load(str(reference.resolve()))
    image.name = "Reference - six winter outfits"
    image.pack()
    image.use_fake_user = True
    output.mkdir(parents=True, exist_ok=True)
    review.mkdir(parents=True, exist_ok=True)
    normals = {key: fabric_normal(key) for key in ("knit","fleece","canvas")}
    bounds = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices[:] for p in body.data.polygons])
    outfits = []
    for slug, name, style, palette in PIECES + [(HONEY, "Honey Snowflake Coat", "honey", ())]:
        item, samples = coat.coat_mesh(body) if style == "honey" else winter_piece(name, style, palette, bounds)
        if style == "honey":
            textile(item, [normals["canvas"], normals["canvas"], normals["fleece"], normals["canvas"], None])
        else:
            main = normals["knit" if style in {"reindeer","daisy"} else "fleece" if style == "sherpa" else "canvas"]
            textile(item, [main, main, normals["fleece"] if style in {"sherpa","duffle"} else main, main, None, None, None])
        pipeline.bind(item, rig, (p if isinstance(p, dict) else pipeline.weights(p) for p in samples))
        pipeline.export(output / (slug + ".glb"), [rig, item])
        outfits.append((slug, item))
        hide(item, True)

    if rebuild_uniform:
        cap = pipeline.bake_palette(art.courier_cap(pipeline.SOCKETS["Head"][1]), "CourierCap")
        textile(cap, [normals["canvas"]], dyed_color=(.035, .09, .052))
        apron, samples = art.apron(body)
        textile(apron, [normals["canvas"],normals["canvas"],None,None])
        pipeline.bind(apron, rig, (pipeline.weights(p) for p in samples))
        pipeline.export(pipeline.OUTPUT / "courier-cap.glb", [cap])
        pipeline.export(pipeline.OUTPUT / "post-office-apron.glb", [rig, apron])
        cap.parent = bpy.data.objects["Socket_Head"]
        cap.matrix_basis = Matrix.Identity(4)
        hide(cap, True)
        hide(apron, True)
        hide(body, True)
        hide(cap, False)
        shoot("courier-cap", review, 400, (.44,-2.5,1.38,.953,.528))
        hide(cap, True)
        hide(apron, False)
        shoot("post-office-apron", review, 400, (.10,-2.5,.63,.400,.43))
        hide(apron, True)

    for slug, item in outfits:
        coat.set_pose(rig, "Idle")
        hide(body, True)
        hide(item, False)
        hood = slug == HONEY
        shoot(slug, review, 416, (.14,-3,.96 if hood else 1.01,.643 if hood else .396,1.00 if hood else .62))
        hide(body, False)
        for suffix, pose, phase, camera in [
            ("front","Idle",0,(0,-3,1.06,.53,1.24)),
            ("side","Idle",0,(3,0,1.12,.53,1.24)),
            ("back","Idle",0,(0,3,1.19,.53,1.24)),
            ("walk","Walk",.27,(1.5,-3,1.33,.53,1.24)),
            ("sit","SitLoop",.35,(-1.4,-3,1.1,.53,1.24)),
        ]:
            coat.set_pose(rig, pose, phase)
            shoot(f"{slug}-{suffix}", review, 310, camera)
        hide(item, True)
    coat.set_pose(rig, "Idle")
    hide(outfits[0][1], False)
    coat.camera_angle(.75,-3,1.13,.52,1.22)
    scene.render.filepath = "//winter-collection.png"
    pipeline.active(outfits[0][1])
    source.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(source.resolve()), compress=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key in ("reference", "output", "review", "source"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--rebuild-uniform", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    build(args.reference, args.output, args.review, args.source, args.rebuild_uniform)
