"""Inspect a Blender wardrobe against the master clips and a mirrored arm sweep."""
import argparse
import importlib.util
import math
from pathlib import Path
import sys

import bpy
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("coat", Path(__file__).with_name("cat-winter-coat.py"))
coat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(coat)
CLIPS = ("Idle", "Walk", "Happy", "Eat", "SitDown", "SitLoop")
FRONT = Vector((0, -1, .13)).normalized()


def arm_pose(rig, side, amount):
    for track in rig.animation_data.nla_tracks:
        track.mute = True
    angles, _ = coat.pipeline.pose("Idle", 0)
    sign = 1 if side == "L" else -1
    angles[f"UpperArm_{side}"] = (0, sign * (68 - 85 * amount), sign * (5 + 12 * amount))
    angles[f"Forearm_{side}"] = (-4 - 12 * amount, sign * (10 - 66 * amount), sign * (4 + 19 * amount))
    angles[f"Hand_{side}"] = (0, sign * (-5 + 18 * amount), 0)
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
        if bone.name in angles:
            rest = bone.bone.matrix_local.to_quaternion()
            delta = Euler(tuple(math.radians(a) for a in angles[bone.name])).to_quaternion()
            bone.rotation_mode = "QUATERNION"
            bone.rotation_quaternion = rest.inverted() @ delta @ rest
    bpy.context.view_layer.update()


def visible_origins(points, tree, ids):
    origins = []
    for i in ids:
        origin = points[i].co + 2 * FRONT
        _, _, _, hit = tree.ray_cast(origin, -FRONT, 2.002)
        if hit is not None and hit >= 1.998:
            origins.append(origin)
    return origins


def rate(tree, origins, want_cloth):
    if not origins:
        return 1
    blocked = sum(tree.ray_cast(origin, -FRONT, 1.997)[0] is not None for origin in origins)
    fraction = blocked / len(origins)
    return fraction if want_cloth else 1 - fraction


def run(review):
    body = bpy.data.objects["CatBody"]
    rig = bpy.data.objects[coat.pipeline.MASTER]
    garments = [obj for obj in rig.children if obj.type == "MESH" and obj is not body]
    if not garments:
        raise ValueError("Open a fitted wardrobe file before running the motion check.")
    for obj in garments:
        obj.hide_set(False)
    hands = [[], []]
    chest = []
    waist = []
    for vertex in body.data.vertices:
        x, y, z = vertex.co
        if abs(x) > .375 and .424 < z < .572:
            hands[int(x > 0)].append(vertex.index)
        if abs(x) < .105 and .302 < z < .445 and y < -.149:
            chest.append(vertex.index)
        if abs(x) < .085 and .232 < z < .276 and y < -.143:
            waist.append(vertex.index)
    groups = [ids[::3] for ids in (*hands, chest, waist)]
    if any(not ids for ids in groups):
        raise ValueError("A paw or torso sampling set is empty.")
    worst = {obj.name: ([1.0] * len(groups), [""] * len(groups)) for obj in garments}
    data = bpy.context.scene

    def evaluate(label):
        deps = bpy.context.evaluated_depsgraph_get()
        body_tree = BVHTree.FromObject(body, deps)
        points = body.evaluated_get(deps).data.vertices
        visible = [visible_origins(points, body_tree, ids) for ids in groups]
        for item in garments:
            tree = BVHTree.FromObject(item, deps)
            values, poses = worst[item.name]
            for j, origins in enumerate(visible):
                # A handful of grazing vertices near the silhouette is not a readable surface sample.
                if len(origins) < 8:
                    continue
                score = rate(tree, origins, want_cloth=j >= 2)
                if score < values[j]:
                    values[j], poses[j] = score, label

    count = 0
    for clip in CLIPS:
        coat.set_pose(rig, clip)
        track = next(track for track in rig.animation_data.nla_tracks if track.name == clip)
        strip = track.strips[0]
        for frame in range(round(strip.frame_start), round(strip.frame_end) + 1):
            data.frame_set(frame)
            evaluate(f"{clip} {frame}")
            count += 1
    for side in ("L", "R"):
        for step in range(1, 11):
            arm_pose(rig, side, step / 10)
            evaluate(f"arm {side} {step / 10:.1f}")
            count += 1

    print(f"Checked {count} frames and arm poses for each of {len(garments)} outfits.")
    for name, (rates, poses) in worst.items():
        scores = " | ".join(f"{value:.0%} ({pose or 'all'})" for value, pose in zip(rates, poses))
        print(f"{name}: left paw | right paw | covered chest | covered waist = {scores}")

    if review:
        review.mkdir(parents=True, exist_ok=True)
        data.cycles.samples = 12
        for obj in garments:
            obj.hide_render = True
        for obj in garments:
            obj.hide_render = False
            for side in ("L", "R"):
                arm_pose(rig, side, .85)
                coat.camera_angle(.15, -3, .89, .53, 1.26)
                coat.render(review / f"{obj.name}-{side}.png", 355)
            obj.hide_render = True


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--review", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    run(args.review)
