"""Normalize a Tripo GLB to the scale and origin of the in-game director."""
import bpy
from mathutils import Vector
from pathlib import Path
import sys

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
source = Path(args[0]) if args else Path("/tmp/ppe-director-raw.glb")
if not source.is_file():
    raise SystemExit(f"No Tripo GLB at {source}")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
objects = tuple(bpy.context.scene.objects)
corners = [obj.matrix_world @ Vector(p) for obj in objects if obj.type == "MESH" for p in obj.bound_box]
if not corners:
    raise SystemExit("Tripo GLB contains no meshes")
minimum = Vector(tuple(min(p[i] for p in corners) for i in range(3)))
maximum = Vector(tuple(max(p[i] for p in corners) for i in range(3)))
center = (minimum + maximum) / 2
center.z = minimum.z
height = maximum.z - minimum.z
if height <= 0.01:
    raise SystemExit("Tripo GLB has no standing height")
root = bpy.data.objects.new("Director", None)
bpy.context.collection.objects.link(root)
for obj in objects:
    if obj.parent is None:
        obj.parent = root
scale = 2.34 / height
root.scale = (scale,) * 3
root.location = -center * scale
destination = Path(args[1]) if len(args) > 1 else Path(__file__).resolve().parents[2] / "public/art/director.glb"
bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", export_image_format="WEBP")
