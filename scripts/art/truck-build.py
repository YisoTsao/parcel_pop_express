"""Low-poly Meow Express delivery truck, built from scratch (DECISIONS D108).

blender -b -P scripts/art/truck-build.py -- <out.glb> [preview.png]

Game frame (what the scene expects, see src/game/render3d/truckModel.ts): 1 unit long along +z
with the cab at +z, standing on y = 0, cargo bed floor at y 0.22, rails at 0.33, bed from
z -0.45 to 0.08 with 3×2 cells. Blender is Z-up, so a game point (x, y, z) lives at (x, -z, y).
Flat colours only (no textures); parts sharing a material are joined so the truck costs about
one draw call per material. Windows are real openings with a separate glass mesh.
"""
import math
import sys

import bpy
import bmesh

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else 'meow-express-truck-lowpoly.glb'
PREVIEW = argv[1] if len(argv) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

PALETTE = {
    'Green': ('#2E6B45', 0.55),
    'GreenDark': ('#214F34', 0.6),
    'Cream': ('#F1DEAE', 0.6),
    'Stripe': ('#D9822B', 0.55),
    'Gold': ('#E8B634', 0.4),
    'Wood': ('#C98A4B', 0.75),
    'WoodDark': ('#A86A34', 0.75),
    'Tire': ('#4A3528', 0.85),
    'Lamp': ('#FFF6DA', 0.3),
    'Seat': ('#7A4B2E', 0.8),
    'Glass': ('#CFE9F0', 0.1),
}


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]


MATS = {}
for name, (hexcol, rough) in PALETTE.items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = srgb(hexcol)
    bsdf.inputs['Roughness'].default_value = rough
    if name == 'Glass':
        bsdf.inputs['Alpha'].default_value = 0.28
        m.surface_render_method = 'BLENDED'
    MATS[name] = m


def g2b(x, y, z):
    """game (x, y-up, z-forward) -> blender (x, -z, y)"""
    return (x, -z, y)


def box(name, mat, x0, x1, y0, y1, z0, z1, bevel=0.0, segments=2):
    """Axis-aligned box from game-space extents, optionally bevelled."""
    cx, cy, cz = (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2
    bpy.ops.mesh.primitive_cube_add(size=1, location=g2b(cx, cy, cz))
    o = bpy.context.active_object
    o.name = name
    o.scale = (x1 - x0, z1 - z0, y1 - y0)
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = segments
        b.limit_method = 'ANGLE'
    o.data.materials.append(MATS[mat])
    return o


def cyl(name, mat, r, depth, x, y, z, axis='x', verts=16, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts, location=g2b(x, y, z))
    o = bpy.context.active_object
    o.name = name
    if axis == 'x':
        o.rotation_euler = (0, math.pi / 2, 0)
    elif axis == 'z':  # game z = blender -y
        o.rotation_euler = (math.pi / 2, 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    if bevel > 0:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = 2
        b.limit_method = 'ANGLE'
    o.data.materials.append(MATS[mat])
    return o


def cut(target, cutter):
    m = target.modifiers.new('cut', 'BOOLEAN')
    m.operation = 'DIFFERENCE'
    m.solver = 'EXACT'
    m.object = cutter
    cutter.hide_render = True
    cutter.hide_set(True)
    return cutter


cutters = []

# ---------------------------------------------------------------- chassis + wheels
box('Chassis', 'GreenDark', -0.2, 0.2, 0.09, 0.15, -0.47, 0.45, 0.015)
for zc in (0.30, -0.30):
    for sx in (-1, 1):
        cyl('Tire', 'Tire', 0.1, 0.085, sx * 0.215, 0.1, zc, verts=20, bevel=0.025)
        cyl('Hub', 'Gold', 0.05, 0.095, sx * 0.215, 0.1, zc, verts=14, bevel=0.01)
        # fender arch over each wheel
        box('Fender', 'Green' if zc > 0 else 'Cream', sx * 0.255 - 0.02, sx * 0.255 + 0.02, 0.17, 0.215, zc - 0.13, zc + 0.13, 0.015)

# ---------------------------------------------------------------- cab (+z)
cab = box('Cab', 'Green', -0.245, 0.245, 0.14, 0.56, 0.1, 0.46, 0.06, 3)
cutters.append(cut(cab, box('cutSide', 'Glass', -0.4, 0.4, 0.36, 0.5, 0.15, 0.36)))   # both side windows
cutters.append(cut(cab, box('cutFront', 'Glass', -0.19, 0.19, 0.35, 0.5, 0.3, 0.6)))  # windshield
cutters.append(cut(cab, box('cutBack', 'Glass', -0.15, 0.15, 0.38, 0.5, 0.0, 0.2)))   # rear window
cutters.append(cut(cab, box('cutInside', 'Glass', -0.21, 0.21, 0.24, 0.52, 0.13, 0.42)))  # hollow the cab
# glass panes
box('GlassSide', 'Glass', -0.238, 0.238, 0.36, 0.5, 0.15, 0.36)
box('GlassFront', 'Glass', -0.19, 0.19, 0.35, 0.5, 0.42, 0.43)
box('GlassBack', 'Glass', -0.15, 0.15, 0.38, 0.5, 0.115, 0.125)
# cream lower door panel + window frames
box('Door', 'Cream', -0.252, 0.252, 0.17, 0.33, 0.14, 0.36, 0.02)
box('DoorHandle', 'GreenDark', -0.262, 0.262, 0.30, 0.315, 0.31, 0.34, 0.004)
# interior: seat + steering wheel
box('Seat', 'Seat', -0.17, 0.17, 0.24, 0.31, 0.16, 0.26, 0.02)
box('SeatBack', 'Seat', -0.17, 0.17, 0.31, 0.43, 0.15, 0.19, 0.02)
bpy.ops.mesh.primitive_torus_add(major_radius=0.05, minor_radius=0.011, major_segments=16, minor_segments=6, location=g2b(-0.08, 0.38, 0.36))
wheel = bpy.context.active_object
wheel.name = 'Steering'
wheel.rotation_euler = (math.radians(60), 0, 0)
wheel.data.materials.append(MATS['Seat'])
box('Dash', 'GreenDark', -0.21, 0.21, 0.3, 0.35, 0.36, 0.42, 0.01)
# front: cream bumper, grille, lamps, paw badge
box('Bumper', 'Cream', -0.255, 0.255, 0.12, 0.19, 0.44, 0.5, 0.025)
box('Grille', 'Cream', -0.1, 0.1, 0.2, 0.3, 0.455, 0.47, 0.01)
for i in range(3):
    box('GrilleBar', 'GreenDark', -0.08, 0.08, 0.22 + i * 0.03, 0.232 + i * 0.03, 0.466, 0.474)
for sx in (-1, 1):
    cyl('Lamp', 'Lamp', 0.035, 0.02, sx * 0.17, 0.27, 0.465, axis='z', verts=14, bevel=0.006)
    cyl('LampRim', 'Gold', 0.043, 0.012, sx * 0.17, 0.27, 0.458, axis='z', verts=14)
    box('Mirror', 'Gold', sx * 0.25 - 0.012, sx * 0.25 + 0.012, 0.42, 0.47, 0.38, 0.4)
    box('MirrorArm', 'GreenDark', sx * 0.245 - 0.004, sx * 0.245 + 0.004, 0.4, 0.42, 0.385, 0.395)
# roof sign: cream plate with gold rim and a paw
box('SignPost', 'GreenDark', -0.02, 0.02, 0.55, 0.6, 0.26, 0.3)
box('SignRim', 'Gold', -0.2, 0.2, 0.585, 0.665, 0.265, 0.295, 0.02)
box('Sign', 'Cream', -0.185, 0.185, 0.595, 0.655, 0.262, 0.298, 0.012)
for (px, py, r) in ((0, 0.618, 0.016), (-0.022, 0.64, 0.008), (-0.008, 0.646, 0.008), (0.008, 0.646, 0.008), (0.022, 0.64, 0.008)):
    for face in (0.299, 0.261):
        cyl('Paw', 'Green', r, 0.004, px, py, face, axis='z', verts=12)

# ---------------------------------------------------------------- cargo bed (-z): 3 × 2 cells
BED = dict(x=0.24, floor=0.22, rail=0.33, z0=-0.45, z1=0.08)
# base stops below the wooden floor so the two tops never z-fight (dark streaks in the bed)
box('BedBase', 'Cream', -0.25, 0.25, 0.15, BED['floor'] - 0.012, -0.48, 0.1, 0.015)
box('BedFloor', 'Wood', -0.235, 0.235, BED['floor'] - 0.02, BED['floor'], BED['z0'], BED['z1'])
for sx in (-1, 1):
    box('BedSide', 'Cream', sx * 0.25 - 0.015, sx * 0.25 + 0.015, 0.15, BED['rail'], -0.48, 0.1, 0.01)
    box('Stripe', 'Stripe', sx * 0.266 - 0.003, sx * 0.266 + 0.003, 0.25, 0.27, -0.46, 0.44)
    box('StripeGreen', 'Green', sx * 0.266 - 0.003, sx * 0.266 + 0.003, 0.225, 0.24, -0.46, 0.44)
box('Tailgate', 'Cream', -0.25, 0.25, 0.15, BED['rail'], -0.48, -0.45, 0.01)
box('BedFront', 'Cream', -0.25, 0.25, 0.15, BED['rail'] + 0.02, 0.07, 0.1, 0.01)
box('RailTop', 'WoodDark', -0.25, 0.25, BED['rail'], BED['rail'] + 0.015, -0.48, -0.45)
for sx in (-1, 1):
    box('RailTopSide', 'WoodDark', sx * 0.25 - 0.016, sx * 0.25 + 0.016, BED['rail'], BED['rail'] + 0.015, -0.48, 0.1)
# dividers: one along the bed, two across → 6 cells
box('DividerLong', 'Wood', -0.008, 0.008, BED['floor'], 0.3, BED['z0'], BED['z1'])
span = (BED['z1'] - BED['z0']) / 3
for k in (1, 2):
    z = BED['z0'] + span * k
    box('DividerCross', 'Wood', -0.235, 0.235, BED['floor'], 0.3, z - 0.008, z + 0.008)
# tail lamps + flag
for sx in (-1, 1):
    cyl('TailLamp', 'Stripe', 0.022, 0.012, sx * 0.19, 0.2, -0.485, axis='z', verts=12)
cyl('FlagPole', 'GreenDark', 0.006, 0.22, -0.23, 0.44, -0.46, axis='none', verts=8)
box('Flag', 'Gold', -0.228, -0.226, 0.48, 0.54, -0.46, -0.38)
cyl('FlagKnob', 'Gold', 0.012, 0.012, -0.23, 0.555, -0.46, axis='none', verts=10)

# ---------------------------------------------------------------- apply, drop cutters, join by material
for o in list(scene.objects):
    if o in cutters:
        continue
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
for c in cutters:
    bpy.data.objects.remove(c, do_unlink=True)

by_mat = {}
for o in scene.objects:
    if o.type == 'MESH':
        by_mat.setdefault(o.data.materials[0].name, []).append(o)
for name, objs in by_mat.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = 'Truck' + name
    bm = bmesh.new()
    bm.from_mesh(joined.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(joined.data)
    bm.free()
    for p in joined.data.polygons:
        p.use_smooth = False

tris = sum(len(o.data.polygons) for o in scene.objects if o.type == 'MESH')
print('TRUCK tris', tris, 'objects', len([o for o in scene.objects if o.type == 'MESH']))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True)

if PREVIEW:
    bpy.ops.object.camera_add(location=(1.6, 1.4, 1.1))
    cam = bpy.context.active_object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1.5
    track = cam.constraints.new('TRACK_TO')
    bpy.ops.object.empty_add(location=(0, 0, 0.3))
    track.target = bpy.context.active_object
    scene.camera = cam
    bpy.ops.object.light_add(type='SUN', location=(2, 2, 4))
    bpy.context.active_object.data.energy = 3
    scene.world = bpy.data.worlds.new('w')
    scene.world.color = (0.8, 0.8, 0.8)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = scene.render.resolution_y = 600
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
