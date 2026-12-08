"""Build the footwear and missing parts for the nine completed wardrobe sets."""
import argparse
import importlib.util
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True


def load_script(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


headwear = load_script("cat-headwear-collection")
festival = load_script("cat-festival-collection")
winter = headwear.winter
coat, pipeline, art = winter.coat, winter.pipeline, winter.art
TAU = math.tau
lerp = winter.lerp
SHOES = [
    ("forest-post-shoes", "Forest Postal Shoes", "lace", ("#315940","#DCC49A","#644A34","#E5C270","#718552")),
    ("honey-post-shoes", "Honey Postal Shoes", "lace", ("#BD7E3C","#EED3A5","#744D35","#FFF0C9","#E4B956")),
    ("academy-loafers", "Academy Loafers", "buckle", ("#253355","#9C734F","#362B36","#ECC16E","#475679")),
    ("navy-deck-shoes", "Navy Deck Shoes", "lace", ("#354A70","#F2E5C8","#60524B","#F8EBD0","#587798")),
    ("sakura-festival-shoes", "Sakura Festival Shoes", "flower", ("#D9889F","#F4D6BA","#8E4F60","#FAE5CC","#E9A1AD")),
    ("crimson-festival-shoes", "Crimson Festival Shoes", "strap", ("#F6DEB9","#B84D47","#754839","#B54643","#EAB293")),
    ("dojo-practice-shoes", "Dojo Practice Shoes", "strap", ("#333239","#766657","#30262A","#B24542","#56535B")),
    ("vanilla-winter-boots", "Vanilla Winter Boots", "boot", ("#CFA982","#ECD5AD","#8A5F42","#FFF0CE","#D5A77A")),
    ("forest-trail-boots", "Forest Trail Boots", "trail", ("#657A49","#B99669","#4F3A2F","#DAB16E","#879659")),
]
HATS = [
    ("navy-deck-cap", "Navy Deck Cap", "navy", ("#F6E7CF","#253854","#DFB15B","#FFF3DB","#B35048","#738D64","#ECC781")),
    ("sakura-hairpiece", "Sakura Hairpiece", "sakura", ("#CB7490","#875369","#D4A353","#FFE7DC","#EC9AB0","#829160","#F5C4B2")),
    ("crimson-head-knot", "Crimson Head Knot", "crimson", ("#AA4440","#702F32","#D9A761","#FFF0CF","#BC5149","#718750","#E6B15F")),
    ("dojo-headband", "Dojo Headband", "dojo", ("#313440","#20222B","#D8AA63","#FFE9C3","#AA413F","#7D765E","#B8A29A")),
]


def footwear(name, style, palette, bounds):
    materials = [art.paint(f"{name} {label}", color, rough) for label, color, rough in
                 zip(("upper", "welt", "sole", "fastening", "lining"), palette, (.88,.81,.92,.56,.85))]
    s = art.Surface(materials)
    high = style in {"boot", "trail"}
    for side in (-1,1):
        def foot(a, z, ease):
            ray = Vector((math.sin(a),-math.cos(a),0))
            origin = Vector((side*.118,-.075,z))
            hit, _, _, d = bounds.ray_cast(origin, ray, .16)
            if hit is None:
                raise ValueError(f"Foot last could not find its body surface at {a:.3f} / {z:.3f}")
            return origin + ray*(d+ease), hit

        def sole(u,v,extra):
            a = TAU*u
            p, skin = foot(a,.033,.012+.004*math.sin(math.pi*v)+extra)
            p.z = -.003 + .022*v
            skin.z = .014
            return p,skin
        bottom_ring = len(s.verts)
        coat.wrapped_shell(s,56,7,sole,2,.006)
        s.face(tuple(reversed(range(bottom_ring, bottom_ring + 56))), 2)
        # A rounded closed toe with an open collar follows the actual paw envelope.
        def upper(u,v,extra):
            a = TAU*u
            z = .016 + (lerp(.080,.104,high)-.016)*v
            room = .011 + (.006 if high else .003)*math.sin(math.pi*v)
            return foot(a,z,room+extra)

        def welt(u,v,extra):
            a = TAU*u
            p, skin = foot(a,.031,.014+extra)
            p.z = .015+.007*v
            skin.z = .019
            return p,skin

        coat.wrapped_shell(s,60,25,upper,0,.006)
        coat.wrapped_shell(s,60,5,welt,1,.004)
        part = winter.part
        part(s,60,6,lambda u,v,e: upper(u,.856+.133*v,e+.004+.002*math.sin(math.pi*v)),3 if high else 4,.005)
        if style in {"lace","trail","buckle","strap","flower"}:
            def instep(x,v):
                return upper((x/TAU)%1,v,.006)
            if style in {"lace","trail"}:
                for v in (.37,.52,.66):
                    a, skin = instep(-.52,v)
                    b, _ = instep(.52,v+.10)
                    middle, _ = instep(0,v+.05)
                    coat.tube(s,lambda t:(a.lerp(middle,2*t) if t<.5 else middle.lerp(b,2*t-1),skin),.0037,3,11,8)
            elif style in {"buckle","strap"}:
                part(s,22,4,lambda u,v,e: upper(((u-.5)*1.45/TAU)%1,.47+.22*v,e+.004),3 if style=="strap" else 4,.005)
                if style=="buckle":
                    p, skin=instep(0,.62)
                    coat.rounded_detail(s,p,(.016,.004,.006),skin,3)
            elif style=="flower":
                p, skin=instep(0,.60)
                for i in range(5):
                    a=TAU*i/5
                    c=p+Vector((.007*math.sin(a),-.004,.006*math.cos(a)))
                    coat.rounded_detail(s,c,(.0045,.003,.0055),skin,3)
                coat.rounded_detail(s,p+Vector((0,-.007,0)),(.004,.003,.004),skin,4)
    return s.mesh(name),s.samples


def hat_piece(name, style, palette):
    h=headwear.Hat(name,palette)
    if style=="navy":
        headwear.dome(h,.922,.161,.158,.121,headwear.BASE)
        h.band(.162,.162,.912,.031,headwear.DARK)
        h.brim(.178,.225,.916,headwear.DARK,full=False)
        h.tube([(0,-.238,.967),(0,-.248,.937)],.0037,headwear.TRIM)
        h.tube([(-.019,-.244,.948),(-.012,-.251,.938),(0,-.253,.935),
                (.012,-.251,.938),(.019,-.244,.948)],.0034,headwear.TRIM)
        h.circle((0,-.238,.968),.006,.006,.0025,headwear.TRIM)
    elif style=="sakura":
        h.tube([(.042,-.250,.944),(.095,-.237,.953),(.144,-.210,.966)],.0068,headwear.TRIM)
        h.flower(.101,-.246,.962,.032)
        h.flower(.144,-.220,.971,.022,headwear.ACCENT)
        h.leaf((.113,-.231,.962),(.147,-.217,1.006),.011)
        h.tube([(.112,-.244,.953),(.118,-.244,.923),(.123,-.241,.908)],.0026,headwear.TRIM)
        h.egg((.123,-.242,.906),(.006,.006,.009),headwear.TRIM)
    elif style in {"crimson", "dojo"}:
        # Two twisted cords follow the head as a complete soft headband.
        for strand in range(2):
            def rope(t, strand=strand):
                angle = TAU*t
                twist = 12*angle + strand*math.pi
                x = (.255 + .006*math.cos(twist))*math.sin(angle)
                y = -.035 - (.207 + .006*math.cos(twist))*math.cos(angle)
                z = .905 + .006*math.sin(twist)
                return Vector((x, y, z))
            h.tube_curve(rope,.0065,headwear.BASE if strand == 0 else
                         (headwear.LIGHT if style == "crimson" else headwear.ACCENT),144,10)
        h.bow(.10,-.237,.906,.030)
    obj = h.surface.mesh(name)
    if style == "sakura":
        for vertex in obj.data.vertices:
            vertex.co.y += .027
            vertex.co.z -= .018
    return obj


def build(output, review, source):
    bpy.ops.wm.open_mainfile(filepath=str(pipeline.ROOT/"art-source/cat/CAT_MASTER_RIG.blend"))
    rig,body,socket=(bpy.data.objects[key] for key in (pipeline.MASTER,"CatBody","Socket_Head"))
    for name in ("CourierCap","PostOfficeApron"):
        bpy.data.objects.remove(bpy.data.objects[name],do_unlink=True)
    coat.set_pose(rig)
    vertices=[v.co for v in body.data.vertices]
    bounds=BVHTree.FromPolygons(vertices,[p.vertices[:] for p in body.data.polygons])
    weave=winter.fabric_normal("canvas")
    fleece=winter.fabric_normal("fleece")
    for folder in (output,review,source.parent):
        folder.mkdir(parents=True,exist_ok=True)
    items=[]
    for slug,name,style,palette in SHOES:
        obj, samples=footwear(name,style,palette,bounds)
        winter.textile(obj,[weave,None,None,fleece if style=="boot" else None,weave])
        pipeline.bind(obj,rig,(pipeline.weights(p) for p in samples))
        pipeline.export(output/(slug+".glb"),[rig,obj])
        winter.hide(obj,True)
        items.append((slug,obj,"shoes"))
    for slug,name,style,palette in HATS:
        obj=hat_piece(name,style,palette)
        winter.textile(obj,[weave,weave,None,None,weave,None,None,None])
        for v in obj.data.vertices:
            v.co -= Vector(pipeline.SOCKETS["Head"][1])
        pipeline.export(output/(slug+".glb"),[obj])
        obj.parent=socket
        winter.hide(obj,True)
        items.append((slug,obj,"head"))
    slug="field-explorer-outfit"
    obj,samples=festival.garment("Forest Expedition Outfit","blazer",
        ("#C8AB7D","#705744","#ECE2C2","#58754F","#C89E58","#E7D7AD","#AC946B"),bounds)
    winter.textile(obj,[weave,weave,weave,weave,None,None,weave])
    pipeline.bind(obj,rig,(p if isinstance(p,dict) else pipeline.weights(p) for p in samples))
    pipeline.export(output/(slug+".glb"),[rig,obj])
    winter.hide(obj,True)
    items.append((slug,obj,"outfit"))

    scene=bpy.context.scene
    scene.cycles.samples=16
    scene.cycles.use_denoising=True
    scene.render.film_transparent=True
    scene.view_settings.view_transform="Khronos PBR Neutral"
    for lamp,pos in zip((o for o in scene.objects if o.type=="LIGHT"),((-2.2,-3,3.5),(2.4,1.3,2.6))):
        lamp.location=pos
        lamp.rotation_euler=(Vector((0,0,.45))-lamp.location).to_track_quat("-Z","Y").to_euler()
    coat.set_pose(rig,"Idle")
    winter.hide(items[0][1],False)
    coat.camera_angle(.47,-2.5,.62,.29,.82)
    pipeline.active(items[0][1])
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(source.resolve()),compress=True)
    winter.hide(items[0][1],True)
    for slug,obj,slot in items:
        winter.hide(obj,False)
        winter.hide(body,True)
        view={"shoes":(.65,-2.25,.61,.048,.53),"head":(.28,-2.75,1.20,.959,.47),
              "outfit":(.22,-3,.99,.35,.66)}[slot]
        winter.shoot(slug,review,384,view)
        if slot=="shoes":
            winter.hide(body,False)
            coat.set_pose(rig,"Walk",.25)
            winter.shoot(slug+"-walk",review,307,(.58,-2.5,.68,.24,.66))
            coat.set_pose(rig,"Idle")
        winter.hide(obj,True)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    for key in ("output","review","source"):
        parser.add_argument("--"+key,type=Path,required=True)
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    build(args.output,args.review,args.source)
