"""Run with blender -b -P scripts/art/house-scale.py from the project root."""
import bpy
import json
from pathlib import Path

def bounds(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    objects = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH' and obj.name in bpy.context.scene.objects and (path.name != 'cat-master.glb' or obj.name.startswith('CatBody'))]
    points = [obj.matrix_world @ vertex.co for obj in objects for vertex in obj.data.vertices]
    low = [min(p[i] for p in points) for i in range(3)]
    high = [max(p[i] for p in points) for i in range(3)]
    return {'minBlenderXYZ': low, 'maxBlenderXYZ': high, 'height': high[2] - low[2]}

for path in ['art-source/runtime-unused/art/orange-cat-origin.glb', 'public/art/cat/cat-master.glb']:
    print('CAT_SCALE_REFERENCE', path, json.dumps(bounds(Path(path))))
