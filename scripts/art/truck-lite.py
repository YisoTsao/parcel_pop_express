"""Decimate meow-express-truck-new.glb into a light runtime copy (DECISIONS D107).

blender -b -P scripts/art/truck-lite.py -- <in.glb> <out.glb> [target_tris] [texture_px]
Keeps parts, UVs and materials; collapses each mesh toward the triangle budget (big parts lose
more) and downsizes the textures. The source GLB is never modified.
"""
import sys
import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
target = int(argv[2]) if len(argv) > 2 else 10000
px = int(argv[3]) if len(argv) > 3 else 1024

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


total = sum(tris(o) for o in meshes)
ratio = min(1.0, target / total)
print(f'source tris {total}, ratio {ratio:.3f}')
for o in meshes:
    n = tris(o)
    # small parts (wheels, lamps) keep a bit more so silhouettes stay round
    r = min(1.0, ratio * (1.6 if n < 4000 else 1.0))
    if r >= 0.999:
        continue
    m = o.modifiers.new('decimate', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'
    m.ratio = r
    m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)

for img in bpy.data.images:
    if img.size[0] > px:
        img.scale(px, px)

print('result tris', sum(tris(o) for o in meshes))
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88)
