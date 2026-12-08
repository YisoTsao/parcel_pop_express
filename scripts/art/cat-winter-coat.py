"""Build the honey snowflake coat against CAT_MASTER_RIG and render fit checks."""
import argparse
import importlib.util
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("cat_collection", Path(__file__).with_name("cat-collection.py"))
collection = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collection)
pipeline = collection.pipeline
art = collection.art
TAU = math.tau
COAT, BINDING, FLEECE, POCKET, WOOD = range(5)
NAME = "HoneySnowflakeCoat"
SIDE_HEM_LIFT = .136
SLEEVE_END = .268


def paw_clearance(angle):
    # In Idle the hands hang alongside the pelvis, in front of a flared side seam.
    return abs(math.sin(angle))**2.4


def wrapped_shell(surface, segments, rows, sampler, material, depth, close_back=False):
    rings = []
    for offset in (0, -depth):
        layer = []
        for j in range(rows + 1):
            ring = []
            for i in range(segments):
                point, skin = sampler(i / segments, j / rows, offset)
                ring.append(len(surface.verts))
                surface.verts.append(point)
                surface.samples.append(skin)
            layer.append(ring)
        rings.append(layer)

    outer, inner = rings
    for layer, reversed_winding in ((outer, False), (inner, True)):
        for lower, upper in zip(layer, layer[1:]):
            for i in range(segments):
                nxt = (i + 1) % segments
                face = (lower[i], lower[nxt], upper[nxt], upper[i])
                surface.face(face[::-1] if reversed_winding else face, material)
    for end in (0, -1):
        if end == -1 and close_back:
            surface.face(outer[end], material)
            surface.face(inner[end][::-1], material)
            continue
        for i in range(segments):
            nxt = (i + 1) % segments
            face = (outer[end][nxt], outer[end][i], inner[end][i], inner[end][nxt])
            surface.face(face if end == 0 else face[::-1], material)


def tube(surface, path, radius, material, steps=12, sides=12, ripple=0):
    def sample(u, v):
        center, skin = path(v)
        along = path(min(1, v + .001))[0] - path(max(0, v - .001))[0]
        along.normalize()
        across = along.cross(Vector((0, 1, 0))).normalized()
        around = along.cross(across)
        a = TAU * u
        size = radius * (1 + ripple * math.sin(7 * a + v * 89) * math.sin(4 * a - v * 61))
        return center + size * (math.cos(a) * across + math.sin(a) * around), skin
    surface.grid(sides, steps, sample, material)


def rounded_detail(surface, center, radii, skin, material, fleece=0, rotation=0):
    cos, sin = math.cos(rotation), math.sin(rotation)
    def sample(u, v):
        a = TAU * (1 - u)
        b = .002 + (math.pi - .004) * v
        point = Vector((math.cos(a) * math.sin(b), math.sin(a) * math.sin(b), math.cos(b)))
        ripple = 1 + fleece * math.sin(7 * a) * math.sin(11 * b) * math.sin(b)
        x, y, z = (point[i] * radii[i] * ripple for i in range(3))
        return center + Vector((cos * x + sin * z, y, cos * z - sin * x)), skin
    surface.grid(24, 16, sample, material)


def coat_mesh(body):
    cloth = [
        art.paint("Honey brushed wool", "#EEA82D", .87),
        art.paint("Honey seam binding", "#C48126", .9),
        art.paint("Vanilla sherpa", "#FBE4BC", .93),
        art.paint("Honey patch pockets", "#E2A033", .88),
        art.paint("Caramel wooden buttons", "#A86A37", .69),
    ]
    for mat, scale, strength in ((cloth[COAT], 200, .17), (cloth[FLEECE], 100, .36), (cloth[POCKET], 200, .17)):
        nodes = mat.node_tree.nodes
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 2
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = strength
        bump.inputs["Distance"].default_value = .006
        mat.node_tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        shader = nodes["Principled BSDF"]
        shader.inputs["Sheen Weight"].default_value = .34 if mat == cloth[FLEECE] else .14
        shader.inputs["Sheen Roughness"].default_value = .66
        mat.node_tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])

    surface = art.Surface(cloth)
    torso, lerp, part = collection.torso, collection.lerp, collection.part
    vertices = [v.co for v in body.data.vertices]
    arm_bounds = BVHTree.FromPolygons(vertices, [p.vertices[:] for p in body.data.polygons])

    def torso_patch(a, v, extra):
        back = max(0, -math.cos(a))
        side = paw_clearance(a)
        # Tail arch and shaped side vents leave the hands free below the cuffs.
        hem = .197 + .105 * back**6 + SIDE_HEM_LIFT * side
        neck = .552 - .041 * max(0, math.cos(a))**5
        z = lerp(hem, neck, v)
        ease = (lerp(.043, .020, v) + .008 * math.sin(math.pi * v)) * (1 - .75 * side)
        return torso(a, z, ease + extra), torso(a, z, -.012)

    def shell(u, v, extra):
        return torso_patch(TAU * u, v, extra)

    wrapped_shell(surface, 80, 32, shell, COAT, .009)
    part(surface, 80, 3, lambda u, v, extra: shell(u, v * .047, extra + .002), BINDING, 0)
    part(surface, 8, 26, lambda u, v, extra: torso_patch(lerp(-.125, .125, u), v, extra + .004), POCKET, 0)
    tube(surface, lambda t: torso_patch(0, .035 + .92 * t, .005), .0028, BINDING, steps=26)

    for side in (-1, 1):
        def sleeve(angle, x, ease):
            return collection.radial(x, angle, ease, arm_bounds, side, "arm")

        def sleeve_shell(u, v, extra):
            a = TAU * (1 - u if side == 1 else u)
            return sleeve(a, lerp(.118, SLEEVE_END - .004, v), .017 + extra + .010 * math.sin(math.pi * v))

        part(surface, 42, 17, sleeve_shell, COAT, .008)

        def cuff(u, v, extra):
            a = TAU * (1 - u if side == 1 else u)
            fleece = .0017 * math.sin(13 * a + 4 * v) * math.sin(6 * a - 3 * v)
            return sleeve(a, lerp(SLEEVE_END - .029, SLEEVE_END, v), .021 + .010 * math.sin(math.pi * v) + fleece + extra)

        part(surface, 52, 8, cuff, FLEECE, .008)

        # Six raised stitched branches follow the sleeve instead of floating over it.
        def flake_point(x, y):
            angle = .36 + y / .108
            return sleeve(angle, .199 + x, .022 + .010 * math.sin(math.pi * ((.081 + x) / .146)))

        for ray in range(6):
            angle = TAU * ray / 6
            dx, dy = math.cos(angle), math.sin(angle)
            tube(surface, lambda t: flake_point(dx * .030 * t, dy * .030 * t), .0026, FLEECE, 5, 7)
            for branch in (-1, 1):
                bx = .014 * math.cos(angle + branch * math.pi / 3)
                by = .014 * math.sin(angle + branch * math.pi / 3)
                tube(surface, lambda t: flake_point(dx * .015 + bx * t, dy * .015 + by * t), .0022, FLEECE, 4, 7)

        def pocket(u, v, extra):
            q = 2 * u - 1
            s = (side + 1) * .5
            a = lerp(-.40, .40, s) + q * lerp(.15, .19, v)
            point, skin = torso_patch(a, lerp(.055 + .058 * q**4, .385, v),
                                      .013 * (1 - q*q) * math.sin(math.pi * v) + extra)
            return point, skin

        part(surface, 18, 14, lambda u, v, extra: pocket(u, v, .013 + extra), POCKET, .008)
        part(surface, 26, 10, lambda u, v, extra: pocket(u, lerp(.69 + .08 * (2 * u - 1)**4, 1.03, v), .020 + extra + .009 * math.sin(math.pi * v)), FLEECE, .009)
        center, weights = pocket(.5, .51, .020)
        rounded_detail(surface, center, (.014, .008, .014), weights, WOOD)
        rounded_detail(surface, center + Vector((0, -.007, 0)), (.0085, .0024, .0085), weights, BINDING)

        def cord(t):
            angle = side * lerp(.38, .43, t)
            z = lerp(.514, .385, t)
            c = torso(angle, z, lerp(.042, .065, t))
            return c, torso(angle, z, -.012)

        tube(surface, cord, .006, FLEECE, 18, 14, .13)
        center, weights = cord(1)
        rounded_detail(surface, center + Vector((0, -.004, -.018)), (.032, .030, .032), weights, FLEECE, .12)

    def hood(u, v, extra):
        # Sweep from the oval face opening around the crown to the back pole.
        angle = TAU * u + math.pi
        sweep = lerp(.99, math.pi - .002, v)
        z = .815 + (.292 + extra) * math.sin(sweep) * math.cos(angle)
        cheek_room = .067 * math.exp(-((z - .614) / .074)**2)
        x = (.344 + extra + cheek_room) * math.sin(sweep) * math.sin(angle)
        y = -.070 - (.281 + extra) * math.cos(sweep)
        p = Vector((x, y, z))
        head = max(.10, min(1, (z - .512) / .126))
        return p, {"Head": head, "Neck": 1 - head}

    wrapped_shell(surface, 80, 46, hood, COAT, .012, close_back=True)
    tube(surface, lambda t: hood(t, 0, .006), .026, FLEECE, 100, 20, .115)
    return surface.mesh(NAME), surface.samples


def set_pose(rig, track_name=None, phase=0):
    for track in rig.animation_data.nla_tracks:
        track.mute = track.name != track_name
    bpy.context.scene.frame_set(1 + round(pipeline.CLIPS.get(track_name, 0) * phase))
    if track_name is None:
        for bone in rig.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def camera_angle(x, y, z, target, scale):
    cam = bpy.context.scene.camera
    cam.location = (x, y, z)
    cam.rotation_euler = (Vector((0, -.03, target)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = scale


def render(path, size=468):
    scene = bpy.context.scene
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def build(reference, review, source, model):
    bpy.ops.wm.open_mainfile(filepath=str(pipeline.ROOT / "art-source/cat/CAT_MASTER_RIG.blend"))
    body, rig = bpy.data.objects["CatBody"], bpy.data.objects[pipeline.MASTER]
    for name in ("CourierCap", "PostOfficeApron"):
        bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)
    set_pose(rig)
    coat, samples = coat_mesh(body)
    pipeline.bind(coat, rig, (p if isinstance(p, dict) else pipeline.weights(p) for p in samples))
    model.parent.mkdir(parents=True, exist_ok=True)
    # glTF receives the same geometry and bind transforms. Procedural fabric bump is for the Blender source.
    pipeline.export(model, [rig, coat])

    image = bpy.data.images.load(str(reference.resolve()), check_existing=True)
    image.name = "Reference - Honey snowflake coat, bottom right"
    image.pack()
    image.use_fake_user = True
    scene = bpy.context.scene
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    review.mkdir(parents=True, exist_ok=True)
    body.hide_render = True
    camera_angle(0, -3, .9, .63, 1.02)
    render(review / "coat-front.png", 600)
    body.hide_render = False
    for name, clip, phase, camera in [
        ("cat-front", "Idle", 0, (0, -3, 1.05)),
        ("cat-side", "Idle", 0, (3, 0, 1.07)),
        ("cat-back", "Idle", 0, (0, 3, 1.17)),
        ("cat-walk", "Walk", .27, (1.5, -3, 1.33)),
        ("cat-sit", "SitLoop", .35, (-1.4, -3, 1.10)),
    ]:
        set_pose(rig, clip, phase)
        camera_angle(*camera, .52, 1.23)
        render(review / f"{name}.png")
    set_pose(rig, "Idle")
    camera_angle(1.15, -3, 1.12, .52, 1.22)
    scene.render.filepath = "//honey-snowflake-coat.png"
    source.parent.mkdir(parents=True, exist_ok=True)
    pipeline.active(coat)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(source.resolve()), compress=True)
    print(f"{NAME}: {len(coat.data.vertices)} weighted vertices, {len(coat.data.polygons)} faces")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", required=True, type=Path)
    parser.add_argument("--review", required=True, type=Path)
    parser.add_argument("--blend", required=True, type=Path)
    parser.add_argument("--glb", required=True, type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    build(args.reference, args.review, args.blend, args.glb)
