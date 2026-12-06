"""Generate game-scale forest post office GLBs using Blender's bevelled mesh tools."""
import bpy
import math
from pathlib import Path
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parents[2] / "public/art"
palette = {}
groups = {}
CREAM, MINT, PINE = "f8deb4", "85ad91", "356550"
GOLD, WOOD, DARK = "e1ad61", "b67c49", "594638"


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    palette.clear()
    groups.clear()


def material(hex_code):
    if hex_code not in palette:
        mat = bpy.data.materials.new(hex_code)
        mat.use_nodes = True
        srgb = [int(hex_code[i:i+2], 16)/255 for i in [0, 2, 4]]
        rgba = tuple(i/12.92 if i <= .04045 else ((i+.055)/1.055)**2.4 for i in srgb) + (1,)
        shader = mat.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = rgba
        shader.inputs["Roughness"].default_value = .72
        palette[hex_code] = mat
    return palette[hex_code]


def add(color, label):
    obj = bpy.context.object
    obj.data.materials.append(material(color))
    groups.setdefault((label, color), []).append(obj)
    return obj


def block(x, y, z, w, h, d, color, edge=.045, angle=0, label="Furniture"):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -z, y))
    obj = bpy.context.object
    obj.dimensions = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if edge:
        mod = obj.modifiers.new("Soft edge", "BEVEL")
        mod.width, mod.segments = edge, 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
        normals = obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=normals.name)
    obj.rotation_euler.y = math.radians(angle)
    return add(color, label)


def oval(x, y, z, w, h, d, color, label="Furniture"):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, location=(x, -z, y))
    obj = bpy.context.object
    obj.scale = (w/2, d/2, h/2)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return add(color, label)


def parcel(x, y, z, s=1):
    block(x,y+s*.31,z,s*.84,s*.62,s*.68,"cd9a63")
    block(x,y+s*.628,z,.15*s,.015,.68*s,"f3d7a1",.005)
    block(x,y+s*.34,z+.348*s,.33*s,.125*s,.016,CREAM,.012)


def plant(x, y, z, s=1):
    block(x,y+.23*s,z,.53*s,.45*s,.53*s,WOOD,.08)
    oval(x,y+.8*s,z,.69*s,.88*s,.63*s,"568c57")
    for dx,dz,k,col in [(-.25,.05,.67,"6d9a52"),(.22,.06,.86,"476f4e"),(.06,-.19,1.06,"83a360")]:
        oval(x+dx*s,y+k*s,z+dz*s,.48*s,.56*s,.42*s,col)


def tree(x,z,s):
    block(x,s*.55,z,.24*s,1.2*s,.24*s,WOOD,.08)
    for dx,dy,dz,c in [(0,1.65,0,"5a8154"),(-.32,1.36,.08,"6f985c"),(.32,1.42,-.06,"7da16a"),(.05,1.8,.06,"84a96b")]:
        oval(x+dx*s,dy*s,z+dz*s,1.12*s,1.12*s,1.06*s,c)


def save(name):
    for (label, color), objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        if len(objects) > 1:
            bpy.ops.object.join()
        bpy.context.object.name = f"{label}_{color}"
    bpy.ops.export_scene.gltf(filepath=str(OUT / (name + ".glb")), export_format="GLB")


def interior():
    reset()
    floor_colors = ["dfc6a0","dcc199","e4caa1","d7bb92"]
    block(0,-.70,0,64,.32,48,"c0a580",.02,label="Floor")
    for row in range(-6,7):
        for col in range(-10,11):
            block(col*2.25+(row%2)*1.125,-.565,row*1.65,2.233,.06,1.634,
                  floor_colors[(row*19+col*7+row*col)%4],0,label="Floor")
    z = -6.65
    for x,w in [(-13,12),(-2.7,3.2),(3.3,2.1),(12.8,10)]:
        block(x,2.05,z,w,5.2,.45,CREAM)
        block(x,.15,z+.28,w,.94,.13,MINT)
    block(0,4.26,z,42,.34,.58,PINE)
    block(0,-.26,z,42,.4,.55,PINE)
    for x in [-5.9,-.7,2.05,6.6]:
        block(x,1.9,z,.22,4.5,.64,WOOD)
    for x in [.64,5.6]:
        block(x,1.55,z+.1,2.6,.21,.48,WOOD)
        block(x,2.79,z+.1,2.6,.16,.24,WOOD)
        block(x,2.59,z,.14,2.08,.30,MINT)
    for x in [0,2.1,4.2,6.4,-3,-5]:
        tree(x,-8.95,1.8)
    for x in [-8.6,-6.15,9.4,11.9]:
        for level in range(3):
            h=.05+level*1.18
            block(x,h,-5.65,2.18,.17,.88,WOOD)
            for i in range(2):
                parcel(x+(i-.5)*.92,h+.09,-5.65,.90+(i+level)%2*.12)
        for dx in [-1.02,1.02]:
            block(x+dx,1.08,-5.2,.14,3.25,.16,PINE)
            block(x+dx,1.08,-6.12,.14,3.25,.16,PINE)
    # An L-shaped shelving wall frames the play area from the high camera angle.
    for x,z in [(-9.15,-2.9),(-9.15,-.40),(10.92,-2.8)]:
        block(x,.32,z,1.10,1.67,2.08,MINT,.09)
        block(x,.59,z,1.2,.14,2.21,WOOD,.07)
        for dz in [-.55,.55]:
            block(x+.57,.09,z+dz,.06,.64,.91,PINE,.025)
            oval(x+.615,.18,z+dz,.08,.09,.14,GOLD)
        parcel(x,.66,z-.46,.79)
        parcel(x,.66,z+.43,.70)
    # A wide open delivery door and parcel stacks add vertical depth on the right.
    for dz in [-6.15,-3.55]:
        block(11.8,1.54,dz,.28,3.92,.28,WOOD,.07)
    block(11.8,3.44,-4.85,.34,.23,2.84,PINE,.07)
    for dz in [-2.77,1.9]:
        block(11.72,.25,dz,.25,1.53,1.61,CREAM,.06)
        block(11.72,.47,dz,.36,.17,1.72,MINT,.06)
    for x,z in [(-10.5,2.6),(11.7,3.2)]:
        for i in range(3):
            block(x+.17*i,-.49,z+.21*i,.40,.045,.4,GOLD,.014)
    for x,z,s in [(-6.9,4.5,1.4),(10.8,4.7,1.4),(5.1,-6.95,.75),(-9.7,1,1.7),(12,1,1.7)]:
        plant(x,-.53,z,s)
    for x in [-5.4,7.6]:
        block(x,3.35,-6.1,.055,1.5,.055,DARK)
        oval(x,2.66,-6.1,1.1,.49,1.10,PINE)
        oval(x,2.49,-6.1,.82,.22,.82,"ffdf88")
    for x,z in [(10.5,2.3),(9.7,2.9),(-8.8,2.8)]:
        parcel(x,-.53,z,1.3)
    save("forest-interior")


def exterior():
    reset()
    block(0,-.35,0,52,.65,42,"d8e8c9",.2,label="Floor")
    block(0,-.12,0,14,.35,9.6,"91b67d",.20,label="Floor")
    for idx in range(7):
        z = 2.8 + idx*.48
        block(.06*(idx%2),.095,z,2.46,.10,.46,["e4cc9e","efd7ad"][idx%2],.06,label="Floor")
    block(0,.23,-.27,6.85,.46,4.65,"d2b388",.08)
    block(0,1.74,-.38,6.28,2.85,4.04,CREAM,.10)
    for x in [-3.04,3.04,-1.02,1.02]:
        block(x,1.76,1.65,.16,2.76,.25,MINT)
    block(0,1.5,1.70,1.64,2.14,.19,PINE,.09)
    for x in [-.37,.37]:
        block(x,1.75,1.815,.53,1.01,.06,"accbbb")
        oval(x*.4,1.35,1.87,.12,.12,.13,GOLD)
    block(0,.31,2.04,2.03,.19,1.13,WOOD)
    block(0,.18,2.55,2.56,.17,.60,"ceab81")
    for x in [-2,2]:
        block(x,1.87,1.67,1.27,1.20,.19,PINE)
        block(x,1.87,1.777,1.07,.97,.055,"a9c8b5")
        block(x,1.87,1.83,.061,1.02,.05,CREAM)
        block(x,1.87,1.83,1.07,.055,.05,CREAM)
        block(x,1.23,1.85,1.35,.15,.35,WOOD)
    for x,angle in [(-1.82,-26),(1.82,26)]:
        block(x,4.02,-.37,4.12,.19,4.98,PINE,.07,angle)
        for i in range(12):
            block(x,4.15,-2.66+i*.418,4.04,.065,.055,MINT,.018,angle)
    block(0,4.94,-.37,.21,.22,5.1,"64836c",.07)
    block(2.08,4.34,-1.25,.56,1.28,.61,"ab755c")
    block(2.08,5,-1.25,.68,.16,.73,"9a644e")
    block(0,2.83,1.95,2.23,.55,.19,PINE,.13)
    for x,y,w in [(0,2.75,.24),(-.17,2.88,.095),(-.06,2.98,.10),(.06,2.98,.10),(.17,2.88,.095)]:
        oval(x,y,2.07,w,w,.055,CREAM)
    block(3.78,.19,1.14,1.35,.35,3.1,WOOD,.10)
    for x,y,z in [(3.6,.4,.44),(4.24,.4,1.36),(3.42,.4,1.51),(3.6,1.03,.44)]:
        parcel(x,y,z,.77)
    for x,z,s in [(-3,2.36,1),(2.96,2.5,1),(-4.6,1.15,1.4),(4.85,-1.5,1.3)]:
        plant(x,.06,z,s)
    for x,z,s in [(-5.3,-2.8,2.6),(-3.6,-4,2.4),(.2,-4.7,2.4),(5.5,-2.9,2.7),(6.6,1.4,1.85),(-6.4,1.1,2.0)]:
        tree(x,z,s)
    save("forest-exterior")


def director():
    reset()
    skin, hair = "eab88c", "704936"
    for x in [-.2,.2]:
        oval(x,.36,0,.23,.63,.24,skin)
        block(x,.125,.08,.30,.23,.42,DARK,.08)
    oval(0,.83,0,.87,.62,.61,PINE)
    oval(0,1.13,0,.76,.62,.50,CREAM)
    for x in [-.255,.255]:
        block(x,1.17,.229,.108,.42,.07,PINE,.042)
        oval(x,1.06,.273,.10,.10,.045,GOLD)
    for x in [-.43,.43]:
        oval(x,1.12,.025,.28,.27,.25,CREAM)
        oval(x,1.01,.17,.20,.33,.22,skin)
    oval(0,1.72,-.05,1.00,1.02,.81,hair,"Head")
    oval(0,1.67,.115,.83,.79,.66,skin,"Head")
    for x in [-.395,.395]:
        oval(x,1.59,.04,.27,.76,.54,hair,"Head")
    for x,h in [(-.32,1.98),(-.16,2.04),(.04,2.07),(.25,2.01)]:
        oval(x,h,.32,.32,.35,.27,hair,"Head")
    oval(0,2.12,-.04,1.02,.44,.90,MINT,"Head")
    oval(0,2.045,.302,.88,.13,.53,PINE,"Head")
    oval(0,2.175,.363,.16,.15,.063,GOLD,"Head")
    for x in [-.18,.18]:
        oval(x,1.68,.416,.116,.16,.038,"523225","Head")
        oval(x-.019,1.717,.434,.033,.038,.015,"fff2d8","Head")
        oval(x*1.52,1.55,.373,.14,.064,.026,"e99b83","Head")
    oval(0,1.54,.440,.11,.053,.023,"a25c44","Head")
    oval(0,1.34,.253,.39,.14,.13,"c86d45")
    parcel(0,.83,.40,.43)
    bpy.context.view_layer.update()
    pivot = Vector((0,0,1.51))
    look_up = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(-42),4,'X') @ Matrix.Translation(-pivot)
    for (label, _), objects in groups.items():
        if label == "Head":
            for obj in objects:
                obj.matrix_world = look_up @ obj.matrix_world
    save("director")


interior()
exterior()
director()
