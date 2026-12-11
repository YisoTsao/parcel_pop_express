"""Build the authored courier cat. Usage: blender -b --python cat-pipeline.py -- build|master|audit|garment."""
import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import struct
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "public/art"
BODY = ROOT / "art-source/runtime-unused/art/orange-cat-origin.glb"
LEGACY = ROOT / "art-source/runtime-unused/art/orange-cat.glb"
OUTPUT = ART / "cat"
MASTER = "CAT_MASTER_RIG"
sys.dont_write_bytecode = True
costume_spec = importlib.util.spec_from_file_location("cat_costume", Path(__file__).with_name("cat-costume.py"))
costume = importlib.util.module_from_spec(costume_spec)
costume_spec.loader.exec_module(costume)
FPS = 30

# Blender coordinates: +Z up, -Y front, +X character left.
BONES = {
    "Root": (None, (0, 0, 0), (0, 0, .14)),
    "Pelvis": ("Root", (0, -.067, .22), (0, -.067, .34)),
    "Spine": ("Pelvis", (0, -.067, .34), (0, -.068, .46)),
    "Chest": ("Spine", (0, -.068, .46), (0, -.074, .54)),
    "Neck": ("Chest", (0, -.074, .54), (0, -.077, .60)),
    "Head": ("Neck", (0, -.077, .60), (0, -.081, .85)),
    "Tail_01": ("Pelvis", (.08, .01, .235), (.155, .178, .23)),
    "Tail_02": ("Tail_01", (.155, .178, .23), (.279, .258, .247)),
    "Tail_03": ("Tail_02", (.279, .258, .247), (.361, .268, .317)),
    "Tail_04": ("Tail_03", (.361, .268, .317), (.372, .255, .407)),
}
SOCKETS = {
    "Head": ("Head", (0, -.067, .938)),
    "Face": ("Head", (0, -.318, .726)),
    "Neck": ("Neck", (0, -.188, .541)),
    "Chest": ("Chest", (0, -.215, .452)),
    "Back": ("Chest", (0, .049, .421)),
    "Hand_L": ("Hand_L", (.427, -.095, .494)),
    "Hand_R": ("Hand_R", (-.427, -.095, .494)),
    "Tail": ("Tail_04", (.373, .252, .4)),
}
for side, sign in (("L", 1), ("R", -1)):
    def p(x, y, z):
        return (x * sign, y, z)
    BONES.update({
        f"Ear_{side}": ("Head", p(.198, -.043, .868), p(.269, -.042, .985)),
        f"UpperArm_{side}": ("Chest", p(.137, -.064, .497), p(.259, -.067, .497)),
        f"Forearm_{side}": (f"UpperArm_{side}", p(.259, -.067, .497), p(.356, -.07, .494)),
        f"Hand_{side}": (f"Forearm_{side}", p(.356, -.07, .494), p(.427, -.076, .494)),
        f"Thigh_{side}": ("Pelvis", p(.111, -.07, .205), p(.116, -.077, .105)),
        f"Shin_{side}": (f"Thigh_{side}", p(.116, -.077, .105), p(.123, -.073, .041)),
        f"Foot_{side}": (f"Shin_{side}", p(.123, -.073, .041), p(.127, -.155, .025)),
    })

CLIPS = {
    "Idle": 90, "Walk": 24, "SitDown": 25, "SitLoop": 90, "LieDown": 34,
    "SleepLoop": 120, "WakeUp": 41, "Eat": 48, "Happy": 30,
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_mesh(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    added = set(bpy.data.objects) - before
    meshes = [o for o in added if o.type == "MESH"]
    if len(meshes) != 1 or any(o.type not in {"MESH", "EMPTY"} for o in added):
        raise ValueError(f"{path}: expected one unrigged asset mesh")
    obj = meshes[0]
    world = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = world
    for other in added - {obj}:
        bpy.data.objects.remove(other, do_unlink=True)
    return obj


def topology(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00001)
    remaining = set(bm.verts)
    islands = []
    while remaining:
        start = remaining.pop()
        island, stack = [start], [start]
        while stack:
            vertex = stack.pop()
            for edge in vertex.link_edges:
                adj = edge.other_vert(vertex)
                if adj in remaining:
                    remaining.remove(adj)
                    island.append(adj)
                    stack.append(adj)
        islands.append({
            "vertices": len(island),
            "min": [round(min(v.co[i] for v in island), 5) for i in range(3)],
            "max": [round(max(v.co[i] for v in island), 5) for i in range(3)],
        })
    info = {"islands": sorted(islands, key=lambda x: -x["vertices"]),
            "boundaryEdges": sum(e.is_boundary for e in bm.edges),
            "nonManifoldEdges": sum(not e.is_manifold for e in bm.edges)}
    bm.free()
    return info


def glb_info(path):
    with path.open("rb") as file:
        file.read(12)
        size, tag = struct.unpack("<I4s", file.read(8))
        if tag != b"JSON":
            raise ValueError(f"Invalid GLB: {path}")
        return json.loads(file.read(size))


def audit(paths):
    for path in paths:
        reset()
        glb = glb_info(path)
        bpy.ops.import_scene.gltf(filepath=str(path))
        report = {
            "source": str(path), "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            "nodes": glb.get("nodes", []), "skins": len(glb.get("skins", [])),
            "animations": [a.get("name") for a in glb.get("animations", [])],
            "triangles": sum(glb["accessors"][p["indices"]]["count"] // 3
                             for m in glb["meshes"] for p in m["primitives"]),
            "materials": glb.get("materials", []),
            "images": {i.name: list(i.size) for i in bpy.data.images},
            "topology": {o.name: topology(o.data) for o in bpy.context.scene.objects if o.type == "MESH"},
        }
        print(json.dumps(report, ensure_ascii=False, indent=2))


def active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def normalize(body):
    body.name = "CatBody"
    body.data.name = "CatBody_Mesh"
    active(body)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    verts = list(body.data.vertices)
    lo = Vector(tuple(min(v.co[i] for v in verts) for i in range(3)))
    hi = Vector(tuple(max(v.co[i] for v in verts) for i in range(3)))
    height = hi.z - lo.z
    if height < .05 or not (.84 < (hi.x - lo.x) / height < .94 and .59 < (hi.y - lo.y) / height < .71):
        raise ValueError("Body is outside the approved upright T-pose envelope; author new landmarks.")
    # Preserve fore/aft alignment with the approved source; center laterally and ground at zero.
    body.data.transform(Matrix.Scale(1 / height, 4) @ Matrix.Translation(Vector((-(hi.x + lo.x) / 2, 0, -lo.z))))
    if not body.data.uv_layers or len(body.data.materials) != 1:
        raise ValueError("Expected the approved continuously textured body.")
    diagnostic = topology(body.data)
    if diagnostic["nonManifoldEdges"] or len(diagnostic["islands"]) != 1:
        raise ValueError("Repair the body to one closed manifold shell before binding.")


def armature():
    data = bpy.data.armatures.new(MASTER)
    rig = bpy.data.objects.new(MASTER, data)
    bpy.context.collection.objects.link(rig)
    rig.show_in_front = True
    active(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (parent, head, tail) in BONES.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()
    # Matrix parent inverse makes these empties identity-oriented in the glTF rest pose.
    for short, (parent, location) in SOCKETS.items():
        socket = bpy.data.objects.new(f"Socket_{short}", None)
        bpy.context.collection.objects.link(socket)
        socket.empty_display_size = .044
        socket.parent = rig
        socket.parent_type = "BONE"
        socket.parent_bone = parent
        bpy.context.view_layer.update()
        socket.matrix_world = Matrix.Translation(Vector(location))
    return rig


def blend(low, high, value):
    t = max(0, min(1, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def segment_skin(names, axis, value, transitions, result, total=1):
    for i, (lo, hi) in enumerate(transitions):
        amount = blend(lo, hi, value * axis)
        result[names[i]] = total * (1 - amount)
        total *= amount
    result[names[-1]] = total


def weights(co):
    x, y, z = co
    side = "L" if x >= 0 else "R"
    width = abs(x)
    out = {}
    # Mix continuous regions around the shoulder, haunches and neck. A hard
    # height cutoff assigns the very top of each paw to the head in this source.
    arm_top = .556 + .009 * blend(.217, .32, width)
    arm = blend(.132, .233, width) * blend(.397, .45, z) * (1 - blend(arm_top, arm_top + .01, z))
    segment_skin([f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"], 1, width,
                 [(.213, .307), (.318, .385)], out, arm)
    tail = blend(.015, .121, y) * blend(.126, .199, z) * (1 - blend(.429, .457, z))
    if tail > 0:
        p = Vector(co)
        centers = []
        for i in range(1, 5):
            _, a, b = BONES[f"Tail_{i:02}"]
            a, b = Vector(a), Vector(b)
            t = max(0, min(1, (p - a).dot(b - a) / (b - a).length_squared))
            centers.append(((p - a.lerp(b, t)).length_squared, i - 1 + t))
        segment_skin([f"Tail_{i:02}" for i in range(1, 5)], 1, min(centers)[1],
                     [(.64, 1.37), (1.62, 2.37), (2.62, 3.4)], out, tail)
    leg = (1 - blend(.119, .237, z)) * max(blend(.006, .068, width), 1 - blend(.107, .17, z)) * (1 - tail)
    segment_skin([f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"], -1, z,
                 [(-.136, -.076), (-.076, -.03)], out, leg)
    head = (1 - arm) * blend(.542, .589, z)
    ear = blend(.878, .946, z) * blend(.148, .229, width) * (1 - blend(.076, .125, abs(y + .035)))
    out[f"Ear_{side}"] = head * ear
    out["Head"] = head * (1 - ear)
    segment_skin(["Pelvis", "Spine", "Chest", "Neck"], 1, z,
                 [(.245, .36), (.375, .481), (.505, .562)], out,
                 max(0, 1 - arm - head - tail - leg))
    return out


def bind(obj, rig, influences):
    groups = {name: obj.vertex_groups.new(name=name) for name in BONES if name != "Root"}
    for vertex, weights_for_vertex in zip(obj.data.vertices, influences, strict=True):
        top = sorted(((n, w) for n, w in weights_for_vertex.items() if w > .0001),
                     key=lambda pair: -pair[1])[:4]
        total = sum(w for _, w in top)
        if not math.isfinite(total) or total <= 0:
            raise ValueError(f"Invalid skin weights: {obj.name}/{vertex.index}")
        for name, weight in top:
            groups[name].add([vertex.index], weight / total, "REPLACE")
    obj.parent = rig
    modifier = obj.modifiers.new(MASTER, "ARMATURE")
    modifier.object = rig
    for v in obj.data.vertices:
        if not 1 <= len(v.groups) <= 4 or abs(sum(g.weight for g in v.groups) - 1) > .00001:
            raise ValueError(f"Invalid normalized skin groups on {obj.name}/{v.index}")


def walking_leg(t):
    """Keep a planted paw moving backwards at a constant speed in model space."""
    phase = (t % 1) * 2
    half_step = .086
    if phase < 1:
        depth = -half_step + 2 * half_step * phase
        down = .138
    else:
        recovery = phase - 1
        depth = half_step * (1 - 2 * recovery)
        down = .138 - .046 * math.sin(math.pi * recovery)
    upper = math.hypot(.100, .007)
    lower = math.hypot(.064, .004)
    knee = math.acos(max(-1, min(1, (depth**2 + down**2 - upper**2 - lower**2) / (2 * upper * lower))))
    thigh = math.atan2(depth, down) - math.atan2(lower * math.sin(knee), upper + lower * math.cos(knee))
    thigh_rest = math.atan2(-.007, .100)
    shin_rest = math.atan2(.004, .064)
    thigh_delta = math.degrees(thigh - thigh_rest)
    knee_delta = math.degrees(knee - (shin_rest - thigh_rest))
    return thigh_delta, knee_delta, -thigh_delta - knee_delta


def pose(mode, t):
    a = {}
    shift = Vector((0, 0, 0))
    phase = t * math.tau
    wave = math.sin(phase)
    breath = (1 - math.cos(phase)) / 2
    gait = wave if mode == "Walk" else 0
    sit = mode in {"SitLoop", "Eat"}
    sleep = mode == "SleepLoop"
    happy = math.sin(math.pi * t) ** 2 if mode == "Happy" else 0
    eat = mode == "Eat"
    a["Pelvis"] = (78 if sleep else 18 if eat else -13 if sit else -2 * happy, 0, gait * 2)
    a["Spine"] = (10 + breath * 2 if sleep else 21 if eat else 8 if sit else breath * 1.9, gait * 2, 0)
    a["Chest"] = (-7 if sleep else 14 if eat else 2 if sit else -4 * happy, 0, -gait * 3)
    a["Neck"] = (-19 if sleep else 3 + (math.sin(t * math.pi * 3) ** 2) * 11 if eat else 0, 0, 0)
    a["Head"] = (-15 if sleep else 3 if eat else -4 if sit else -5 * happy, wave * (1 if sleep else 3), -gait * 2)
    shift.z = .105 * happy
    for side, sign in (("L", 1), ("R", -1)):
        swing = gait * sign
        a[f"UpperArm_{side}"] = (-10 if sleep else 0, sign * (44 if sleep else 63 if sit else 68 - 22 * happy), -swing * 19 + sign * (-38 if sleep else 5))
        a[f"Forearm_{side}"] = (-14 if sleep else -4, sign * 10, sign * (-31 if sleep else 4))
        a[f"Hand_{side}"] = (0, -sign * 5, 0)
        a[f"Thigh_{side}"] = (-122 if sleep else -91 if eat else -68 if sit else -27 * swing - 12 * happy, sign * (16 if sit else 8 if sleep else 1), 0)
        a[f"Shin_{side}"] = (-39 if sleep else 37 if eat else 41 if sit else max(0, -swing) * 37 + 23 * happy, 0, 0)
        a[f"Foot_{side}"] = (66 if sleep else 25 if eat else 35 if sit else -max(0, -swing) * 13 - 12 * happy, 0, 0)
        if mode == "Walk":
            thigh, knee, foot = walking_leg(t + (.5 if side == "R" else 0))
            a[f"Thigh_{side}"] = (thigh, 0, 0)
            a[f"Shin_{side}"] = (knee, 0, 0)
            a[f"Foot_{side}"] = (foot, 0, 0)
        a[f"Ear_{side}"] = (-6 if sleep else 2 * wave, sign * (4 if sleep else happy * 6), 0)
    for i in range(1, 5):
        a[f"Tail_{i:02}"] = (((-83 if i == 1 else -4) if sleep else -25 if eat and i == 1 else -5 if sit else 0) + (2 if sleep else 4) * wave,
                             2 * math.sin(phase - i * .45) if not sleep else 0,
                             (8 if sleep else 0) + (5 if not sleep else 1) * wave)
    return a, shift


def clip_pose(name, t):
    if name not in {"SitDown", "LieDown", "WakeUp"}:
        if name in {"Eat", "Happy"}:
            # Match the base loop at both boundaries.
            motion, shift = pose(name, t)
            base, _ = pose("SitLoop" if name == "Eat" else "Idle", 0)
            envelope = blend(0, .2, t) * (1 - blend(.8, 1, t))
            return {k: tuple(x + (y - x) * envelope for x, y in zip(base[k], motion[k])) for k in base}, shift
        return pose(name, t)
    if name == "WakeUp":
        start, end = ("SleepLoop", "SitLoop") if t < .54 else ("SitLoop", "Idle")
        t = t / .54 if t < .54 else (t - .54) / .46
    else:
        start, end = ("Idle", "SitLoop") if name == "SitDown" else ("SitLoop", "SleepLoop")
    a, shift = pose(start, 0)
    b, _ = pose(end, 0)
    f = blend(0, 1, t)
    return {k: tuple(x + (y - x) * f for x, y in zip(a[k], b[k])) for k in a}, shift


def author_animations(rig, body):
    from mathutils import Euler
    animation = rig.animation_data_create()
    scene = bpy.context.scene
    scene.render.fps = FPS
    # The lowest skinned vertex determines floor height across all motions.
    from_skin = body.evaluated_get
    for name, duration in CLIPS.items():
        action = bpy.data.actions.new(name)
        animation.action = action
        frames = sorted(set(range(1, duration + 2, 2)) | {duration + 1})
        for frame in frames:
            angles, shift = clip_pose(name, (frame - 1) / duration)
            root = rig.pose.bones["Root"]
            root.location = (0, 0, 0)
            for bone_name, values in angles.items():
                target = rig.pose.bones[bone_name]
                rest = target.bone.matrix_local.to_quaternion()
                motion = Euler(tuple(math.radians(v) for v in values)).to_quaternion()
                target.rotation_mode = "QUATERNION"
                target.rotation_quaternion = rest.inverted() @ motion @ rest
                target.keyframe_insert("rotation_quaternion", frame=frame, group=bone_name)
            bpy.context.view_layer.update()
            deformed = from_skin(bpy.context.evaluated_depsgraph_get()).data
            floor = min(v.co.z for v in deformed.vertices)
            shift.z -= floor
            root.location = root.bone.matrix_local.to_quaternion().inverted() @ shift
            root.keyframe_insert("location", frame=frame, group="Root")
        slot = animation.action_slot
        animation.action = None
        track = animation.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, action)
        strip.action_slot = slot
        track.mute = True
    scene.frame_set(1)
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def material(body):
    skin = body.data.materials[0]
    skin.name = "CatFur"
    shader = next(n for n in skin.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for label, value in [("Metallic", 0), ("Roughness", .92), ("Normal", None)]:
        socket = shader.inputs[label]
        for link in list(socket.links):
            skin.node_tree.links.remove(link)
        if value is not None:
            socket.default_value = value


def masks(body):
    # One float per vertex. Faces are culled only when all corners have the requested id.
    attr = body.data.attributes.new("_CAT_MASK", "FLOAT", "POINT")
    for v in body.data.vertices:
        x, y, z = v.co
        if .255 <= z <= .487 and abs(x) < .16 and y < .006:
            attr.data[v.index].value = 1
        elif .095 <= z < .208 and abs(x) > .045:
            attr.data[v.index].value = 2


def export(path, selected, animations=False):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in selected:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True, export_attributes=True,
        export_animations=animations, export_animation_mode="NLA_TRACKS", export_frame_range=False,
        export_force_sampling=True, export_anim_slide_to_zero=True,
        export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=True,
        export_optimize_animation_keep_anim_object=False,
    )


def fur_variants(body):
    # Blend in color shifts on saturated ginger pixels. Preserve the original
    # cream, pink pads and dark face lines in the texture.
    import numpy as np
    nodes = body.data.materials[0].node_tree.nodes
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    original = shader.inputs["Base Color"].links[0].from_node.image
    width, height = original.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    original.pixels.foreach_get(pixels)
    rgba = pixels.reshape(-1, 4)
    r, g, b = rgba[:, 0], rgba[:, 1], rgba[:, 2]
    strength = np.clip((r - b - .17) / .3, 0, 1) * np.clip((g - b - .055) / .18, 0, 1)
    for name, factors in {
        "caramel-tabby": (.74, .82, 1.15),
        "ginger-tabby": (.96, .68, .69),
    }.items():
        data = rgba.copy()
        data[:, :3] *= 1 + strength[:, None] * (np.array(factors) - 1)
        variant = bpy.data.images.new(name, width=width, height=height, alpha=False)
        variant.pixels.foreach_set(data.ravel())
        variant.filepath_raw = str(OUTPUT / f"{name}.jpg")
        variant.file_format = "JPEG"
        variant.save()
        bpy.data.images.remove(variant)


def preview(body, rig, cap, apron):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.world = bpy.data.worlds.new("PostOffice Skylight")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.36, .39, .44, 1)
    bpy.ops.object.camera_add(location=(1.6, -3, 1.25))
    cam = bpy.context.object
    cam.rotation_euler = (Vector((0, 0, .49)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 1.22
    scene.camera = cam
    for pos, power, color in [((2, -3, 4), 270, (1, .88, .71)), ((-3, 1, 2), 165, (.82, .92, 1))]:
        bpy.ops.object.light_add(type="AREA", location=pos)
        lamp = bpy.context.object
        lamp.data.energy, lamp.data.size, lamp.data.color = power, 3, color
        lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()
    next(track for track in rig.animation_data.nla_tracks if track.name == "Idle").mute = False
    scene.frame_set(1)
    def render(name, size=256):
        scene.render.resolution_x = scene.render.resolution_y = size
        scene.render.filepath = str(OUTPUT / f"{name}.png")
        bpy.ops.render.render(write_still=True)

    render("cat-portrait", 512)
    apron.hide_render = True
    render("courier-cap")
    apron.hide_render, cap.hide_render = False, True
    render("post-office-apron")
    apron.hide_render = True

    material = body.data.materials[0]
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    tex = shader.inputs["Base Color"].links[0].from_node
    original = tex.image
    for name in ("caramel-tabby", "ginger-tabby"):
        variant = bpy.data.images.load(str(OUTPUT / f"{name}.jpg"))
        tex.image = variant
        render(name)
        tex.image = original
        bpy.data.images.remove(variant)

    parcel = import_mesh(ART / "parcel.glb")
    saved_transform = parcel.matrix_basis.copy()
    with (ROOT / "docs/CAT_ASSET_MANIFEST.json").open() as manifest:
        item = next(item for item in json.load(manifest)["items"] if item["id"] == "delivery-parcel")
    for mat in parcel.data.materials:
        shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        shader.inputs["Base Color"].default_value = costume.paint("Parcel card stock", item["tint"]).diffuse_color
    parcel.parent = bpy.data.objects["Socket_Back"]
    # glTF offset and yaw expressed in Blender coordinates.
    parcel.matrix_basis = (Matrix.Translation(Vector((0, .074, -.079))) @
                           Matrix.Rotation(.13, 4, "Z") @ Matrix.Scale(.205, 4) @ saved_transform)
    cam.location = (1.4, 3, 1.15)
    cam.rotation_euler = (Vector((0, 0, .49)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    render("delivery-parcel")
    bpy.data.objects.remove(parcel, do_unlink=True)
    cap.hide_render = apron.hide_render = False
    cam.location = (1.6, -3, 1.25)
    cam.rotation_euler = (Vector((0, 0, .49)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.filepath = str(OUTPUT / "cat-portrait.png")


def bake_palette(objects, name):
    # Preserve artist colors in a single vertex-colored draw call per prop.
    for obj in objects:
        mesh = obj.data
        layer = mesh.color_attributes.new(name="PostColors", type="BYTE_COLOR", domain="CORNER")
        for face in mesh.polygons:
            color = mesh.materials[face.material_index].diffuse_color
            for i in face.loop_indices:
                layer.data[i].color = color
        mesh.materials.clear()
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = objects[0]
    obj.name = name
    mat = costume.paint(name + " fabric palette", "#FFFFFF", .87)
    attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "PostColors"
    shader = mat.node_tree.nodes.get("Principled BSDF")
    mat.node_tree.links.new(attr.outputs["Color"], shader.inputs["Base Color"])
    obj.data.materials.append(mat)
    return obj


def build_master():
    reset()
    body = import_mesh(BODY)
    normalize(body)
    material(body)
    masks(body)
    rig = armature()
    bind(body, rig, (weights(v.co) for v in body.data.vertices))
    author_animations(rig, body)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    tracks = list(rig.animation_data.nla_tracks)
    for track in tracks:
        track.mute = False
    export(OUTPUT / "cat-master.glb", [rig, body, *rig.children], animations=True)
    for track in tracks:
        track.mute = True
    bpy.context.scene.frame_set(1)
    glb = glb_info(OUTPUT / "cat-master.glb")
    if set(CLIPS) != {a["name"] for a in glb.get("animations", [])} or len(glb.get("skins", [])) != 1:
        raise ValueError("Master export missing the shared skin or clips.")
    nodes = {node.get("name") for node in glb["nodes"]}
    if {f"Socket_{name}" for name in SOCKETS} - nodes:
        raise ValueError("Master export is missing sockets.")
    return body, rig


def build(blend_path):
    body, rig = build_master()
    apron, samples = costume.apron(body)
    bake_palette([apron], "PostOfficeApron")
    bind(apron, rig, (weights(point) for point in samples))
    export(OUTPUT / "post-office-apron.glb", [rig, apron])
    furniture = bake_palette(costume.cabin(), "CabinFurniture")
    export(OUTPUT / "cat-cabin.glb", [furniture])
    bpy.data.objects.remove(furniture, do_unlink=True)
    cap = bake_palette(costume.courier_cap(SOCKETS["Head"][1]), "CourierCap")
    export(OUTPUT / "courier-cap.glb", [cap])
    cap.parent = bpy.data.objects["Socket_Head"]
    cap.matrix_basis = Matrix.Identity(4)
    fur_variants(body)
    preview(body, rig, cap, apron)
    if blend_path:
        active(rig)
        blend_path.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path.resolve()), compress=True)


def garment(source, destination):
    reset()
    body = import_mesh(BODY)
    normalize(body)
    rig = armature()
    bind(body, rig, (weights(v.co) for v in body.data.vertices))
    item = import_mesh(source)
    item.name = "CatGarment"
    active(item)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if not item.data.uv_layers or not item.data.materials:
        raise ValueError("Garment needs UVs and production materials.")
    body.data.calc_loop_triangles()
    triangles = [tuple(tri.vertices) for tri in body.data.loop_triangles]
    verts = [v.co for v in body.data.vertices]
    bvh = BVHTree.FromPolygons(verts, triangles, all_triangles=True)
    influences = []
    for v in item.data.vertices:
        p, normal, i, distance = bvh.find_nearest(v.co)
        if distance is None or distance > .12 or (v.co - p).dot(normal) < -.015:
            raise ValueError(f"Garment vertex {v.index} is too far from or buried in the fitted body.")
        a, b, c = (verts[j] for j in triangles[i])
        ab, ac = b - a, c - a
        weight = Matrix(((ab.dot(ab), ab.dot(ac)), (ab.dot(ac), ac.dot(ac))))
        if abs(weight.determinant()) < 1e-14:
            factors = (1, 0, 0)
        else:
            s, t = weight.inverted() @ Vector(((p - a).dot(ab), (p - a).dot(ac)))
            factors = (1 - s - t, s, t)
        mixed = {}
        for index, factor in zip(triangles[i], factors):
            for group in body.data.vertices[index].groups:
                name = body.vertex_groups[group.group].name
                mixed[name] = mixed.get(name, 0) + group.weight * max(0, factor)
        influences.append(mixed)
    bind(item, rig, influences)
    destination.parent.mkdir(parents=True, exist_ok=True)
    export(destination, [rig, item])


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    audit_parser = commands.add_parser("audit")
    audit_parser.add_argument("sources", nargs="*", type=Path, default=[BODY, LEGACY])
    commands.add_parser("master")
    build_parser = commands.add_parser("build")
    build_parser.add_argument("--blend", type=Path)
    garment_parser = commands.add_parser("garment")
    garment_parser.add_argument("source", type=Path)
    garment_parser.add_argument("destination", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if args.command == "audit":
        audit(args.sources)
    elif args.command == "master":
        build_master()
    elif args.command == "build":
        if args.blend and args.blend.suffix != ".blend":
            parser.error("--blend must end in .blend")
        build(args.blend)
    else:
        if args.destination.suffix != ".glb" or args.destination.resolve() in {BODY, LEGACY, args.source.resolve(), OUTPUT / "cat-master.glb"}:
            parser.error("Garment destination must be a separate GLB.")
        garment(args.source, args.destination.resolve())


if __name__ == "__main__":
    main()
