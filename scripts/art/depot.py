"""Build the bevelled loading rack. Run Blender in background with this script."""
import bpy
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}
def box(name, location, size, color, bevel=.045):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    edge = obj.modifiers.new("Painted edges", "BEVEL")
    edge.width, edge.segments = bevel, 3
    bpy.ops.object.modifier_apply(modifier=edge.name)
    if color not in materials:
        mat = bpy.data.materials.new(color)
        mat.diffuse_color = (*[int(color[i:i+2],16)/255 for i in (0,2,4)],1)
        mat.use_nodes = True
        shader = mat.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = tuple((channel ** 2.2) for channel in mat.diffuse_color[:3]) + (1,)
        shader.inputs["Roughness"].default_value = .58
        materials[color] = mat
    obj.data.materials.append(materials[color])
for x in [-1.05,1.05]:
    for y in [-.45,.45]:
        box("Enamel leg",(x,y,.78),(.13,.13,1.56),"205c46")
for z in [.2,.94]:
    box("Shelf",(0,0,z),(2.28,1,.12),"dbac73")
for z in [.53,1.22]:
    for x in [-.63,0,.62]:
        box("Parcel",(x,0,z),(.54,.63,.44),"c88749")
        box("Seal",(x,0,z+.22),(.095,.62,.015),"ffda9a",.005)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[2]/'public/art/loading-rack.glb'),export_format='GLB')

# Separate lid and base leave a fine reveal around the edge of every parcel.
bpy.ops.wm.read_factory_settings(use_empty=True)
materials.clear()
box("Base",(0,0,-.065),(.84,.84,.37),"ffffff",.065)
box("Lid",(0,0,.1775),(.86,.86,.145),"ffffff",.048)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.join()
bpy.context.object.name = "Parcel"
bpy.context.scene.cursor.location = (0,0,0)
bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[2]/'public/art/parcel.glb'),export_format='GLB')
