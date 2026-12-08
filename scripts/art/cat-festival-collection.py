"""Author the six school and festival looks against the production cat master."""
import argparse
import importlib.util
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("winter", Path(__file__).with_name("cat-winter-collection.py"))
winter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(winter)
coat, pipeline, art, shapes = winter.coat, winter.pipeline, winter.art, winter.shapes
torso, lerp, part, TAU = shapes.torso, shapes.lerp, shapes.part, math.tau
BASE, SECONDARY, EDGE, TIE, GOLD, PETAL, SHADE = range(7)
PIECES = [
    ("pleated-sailor", "Pleated Sailor", "sailor", ("#FFF0DB", "#222F53", "#FFF2DE", "#AD373B", "#EDBF64", "#ECA6AB", "#455276")),
    ("academy-blazer", "Academy Blazer", "blazer", ("#253451", "#1E2944", "#F4DDB8", "#904044", "#ECB85F", "#FFF0D5", "#384762")),
    ("sakura-kimono", "Sakura Kimono", "sakura", ("#D98397", "#CB798B", "#FFE1D9", "#AB4C61", "#F2C46F", "#FFE2DB", "#DE627E")),
    ("firework-yukata", "Firework Yukata", "firework", ("#658BD0", "#5578BF", "#D9E6F9", "#F0CC76", "#F5D98F", "#FFAEBA", "#4967AE")),
    ("crimson-shrine", "Crimson Shrine", "shrine", ("#FAEBD8", "#AD3E3F", "#FFF4DF", "#B94547", "#EBBB66", "#DA6962", "#873034")),
    ("charcoal-dojo", "Charcoal Dojo", "dojo", ("#30333E", "#282A34", "#555663", "#B1383F", "#ECC171", "#E8C178", "#3E404C")),
]


def panel(surface, sample, points, color):
    # Place the applique on the fitted cloth and use its skinning coordinates.
    winter.patch(surface, sample, points, color)


def line(surface, sample, points, color, radius=.0038):
    winter.trace(surface, sample, points, color, radius)


def detail(surface, sample, x, z, radii, color, angle=0):
    center, skin = sample(x, z)
    coat.rounded_detail(surface, center, radii, skin, color, rotation=angle)


def blossom(surface, sample, x, z, radius, petal=PETAL):
    for i in range(5):
        angle = TAU * i / 5
        dx, dz = radius * .58 * math.sin(angle), radius * .58 * math.cos(angle)
        detail(surface, sample, x + dx, z + dz, (radius * .29, .0029, radius * .40), petal, angle)
    detail(surface, sample, x, z, (radius * .20, .003, radius * .20), GOLD)


def firework(surface, sample, x, z, radius, color):
    for i in range(10):
        angle = TAU * i / 10
        dx, dz = radius * math.sin(angle), radius * math.cos(angle)
        line(surface, sample, [(x+.36*dx,z+.36*dz),(x+.95*dx,z+.95*dz)], color, .0028)
        if i % 2 == 0:
            detail(surface, sample, x+1.13*dx,z+1.13*dz,(.0031,.0022,.0031),color)
    detail(surface, sample, x,z,(.005,.003,.005),color)


def paw(surface, sample, x, z):
    detail(surface, sample, x, z, (.011, .004, .0085), GOLD)
    for dx, dz in [(-.013,.011),(-.005,.017),(.005,.017),(.013,.011)]:
        detail(surface, sample, x + dx, z + dz, (.0047,.003,.0056), GOLD)


def bow(surface, sample, x, z, width, color, tassels=False):
    for side in (-1, 1):
        detail(surface, sample, x + side * width * .50, z + .006,
               (width * .51, .014, width * .34), color, side * .35)
        if tassels:
            line(surface, sample, [(x+side*.009,z),(x+side*.021,z-.033)], color, .0045)
            detail(surface, sample, x+side*.024,z-.048,(.010,.008,.017),color,side*-.15)
        else:
            detail(surface, sample, x + side * width * .35, z - width * .54,
                   (width * .22, .010, width * .55), color, side * -.42)
    detail(surface, sample, x,z,(width*.22,.016,width*.24),color)


def shorts(surface, bounds, high_waist):
    if high_waist:
        def waistband(u, v, extra):
            a = TAU * u
            back = max(0, -math.cos(a))**5
            side = coat.paw_clearance(a)
            z = lerp(.189 + .084 * back, .305 + .059 * side + .038 * back, v)
            p = torso(a, z, lerp(.014, .007, v) * (1 - .75 * side) + extra)
            p.x *= 1 - .12 * side * (1 - v)
            return p, torso(a, z, -.012)
        coat.wrapped_shell(surface, 72, 21, waistband, SECONDARY, .005)
    # Separate fitted openings move with each thigh. The high back seam leaves the tail free.
    for side in (-1, 1):
        def leg(u, v, extra):
            angle = TAU * (1-u if side == -1 else u)
            outside = max(0, side * math.sin(angle))
            z = lerp(.158, .234 - .019 * outside**1.5, v) + .053 * max(0, -math.cos(angle))**5 * v**3
            ease = .008 + .004 * (1 - outside) + .002 * math.sin(math.pi * v)
            point, skin = shapes.radial(z, angle, ease + extra, bounds, side, "leg")
            # Keep the upper outside thigh inside the arm's swept path on the walk loop.
            point.x -= side * .025 * outside**.75 * coat.pipeline.blend(.18, .22, z)
            return point, skin
        part(surface, 40, 17, leg, SECONDARY, .007)
        part(surface, 40, 3, lambda u,v,e: leg(u,v*.14,e+.0024), SHADE, 0)


def garment(name, style, palette, bounds):
    mats = [art.paint(f"{name} {label}", color, .87 if label != "hardware" else .63)
            for label, color in zip(("cloth","lower cloth","binding","sash","hardware","decoration","seams"), palette)]
    s = art.Surface(mats)
    wrap = style in {"sakura","firework","shrine","dojo"}
    skirt = style in {"sailor","sakura","firework","shrine"}
    skirt_pleats = 12 if style in {"sailor","shrine"} else 0
    hem = .280 if style == "sailor" else .254 if style in {"blazer","dojo"} else .261

    def levels(a):
        side = coat.paw_clearance(a)
        back = max(0,-math.cos(a))
        return (hem + .094*side + .047*back**5, .548 - .038*max(0,math.cos(a))**3)

    def jacket(a,t,extra=0):
        low, high = levels(a)
        z = lerp(low,high,t)
        ease = (.027 + .014*math.sin(math.pi*t)) * (1 - .73*coat.paw_clearance(a))
        front = max(0,math.cos(a))**2
        fitted_ease = lerp(.014,.005,pipeline.blend(.72,1,t))
        return shapes.chest(a,z,lerp(ease,fitted_ease,front)+extra,bounds)

    def panel_point(x,z,extra=.009):
        a = x/.232
        low,high = levels(a)
        return jacket(a,min(.995,max(.012,(z-low)/(high-low))),extra)

    def wrap_shell(u,v,extra):
        return jacket(TAU*u,v,extra)
    coat.wrapped_shell(s, 80, 29, wrap_shell, BASE, .007)
    part(s, 80, 3, lambda u,v,e: wrap_shell(u,.022+.026*v,e+.0017), EDGE if style=="blazer" else SHADE, 0)

    for side in (-1,1):
        def arm(u,v,extra):
            a = TAU*(1-u if side == 1 else u)
            puff = .014 + (.016 if wrap else .008)*math.sin(math.pi*v)
            return shapes.radial(lerp(.117, coat.SLEEVE_END-.007, v), a, puff+extra, bounds, side, "arm")
        part(s, 44, 19, arm, BASE, .008)
        color = SECONDARY if style=="sailor" else TIE if style=="shrine" else SHADE
        part(s, 44, 3, lambda u,v,e: arm(u,.83+.17*v,e+.003), color, .004)
        if style in {"sailor","shrine"}:
            color=EDGE if style=="sailor" else BASE
            part(s,44,2,lambda u,v,e: arm(u,.883+.034*v,e+.0055),color,0)

    if skirt:
        def lower(a,v,extra=0):
            side = coat.paw_clearance(a)
            back = max(0,-math.cos(a))
            low = .163 + .036*back**6 + .030*side
            z = lerp(low,.323+.030*side,v)
            ripple = 0
            if skirt_pleats:
                ripple=.015 * (1-v)**1.15 * (abs(math.sin(skirt_pleats*a/2))**.40)
            ease = (.043*(1-v)+.017 * v)*(1-.93*side) + ripple*(1-.85*side)
            # Samples near the hem pick up the master pelvis-to-thigh weight transition.
            # Tuck the skirt under the fitted front of the jacket while keeping the pleated hem free.
            jacket_hem = levels(a)[0]
            tucked = pipeline.blend(jacket_hem - .035, jacket_hem + .004, z) * max(0,math.cos(a))**2
            original = torso(a,z,ease+extra)
            fitted, _ = shapes.chest(a,z,.007+extra,bounds)
            point = original.lerp(fitted,tucked)
            point.x *= 1 - .11 * side * (1 - .45 * v)
            return point, torso(a,z, -.009)
        def skirt_sample(u,v,e):
            return lower(TAU*u,v,e)
        coat.wrapped_shell(s, 120, 30, skirt_sample, SECONDARY, .007)
        if style=="sailor":
            part(s,120,4,lambda u,v,e: skirt_sample(u,.131+.091*v,e+.0024),EDGE,0)

        def skirt_front(x,z,extra=.008):
            a=x/.235
            low=.163+.036*max(0,-math.cos(a))**6+.030*coat.paw_clearance(a)
            high=.323+.030*coat.paw_clearance(a)
            return lower(a,min(.96,max(.04,(z-low)/(high-low))),extra)
        if style=="sakura":
            for x,z,r in [(-.124,.231,.023),(-.067,.203,.019),(.096,.206,.025),(.141,.251,.015),(.026,.236,.012)]:
                blossom(s,skirt_front,x,z,r)
        if style=="firework":
            for column in (-.154,-.066,.022,.110):
                for radius in (.017,.025,.034):
                    points=[(column+radius*math.cos(math.pi*t/12),.174+radius*.75*math.sin(math.pi*t/12)) for t in range(13)]
                    line(s,skirt_front,points,EDGE,.0023)
            firework(s,skirt_front,-.119,.238,.017,GOLD)

    shorts(s,bounds,high_waist=not skirt)
    if style=="sailor":
        for side in (-1,1):
            def collar(u,v,extra):
                a=side*lerp(.025+.47*v,math.pi,u)
                z=lerp(.401+.093*math.sin(u*math.pi)-.051*u**5,.549,v)
                z=lerp(z,lerp(.429,.549,v),pipeline.blend(2.1,math.pi,abs(a)))
                ease=lerp(.033,.013,pipeline.blend(.65,1,v)*max(0,math.cos(a))**2)
                return shapes.chest(a,z,ease+extra,bounds)
            part(s,36,10,collar,SECONDARY,.007)
            for start in (.09,.23):
                part(s,36,2,lambda u,v,e,start=start: collar(u,start+.05*v,e+.003),EDGE,0)
        bow(s,lambda x,z: panel_point(x,z,.023),0,.403,.057,TIE)
    elif style=="blazer":
        for side in (-1,1):
            panel(s,lambda x,z: panel_point(x,z,.012),[(0,.394),(side*.079,.487),(side*.063,.535),(side*.022,.543)],PETAL)
            line(s,lambda x,z: panel_point(x,z,.020),[(side*.081,.531),(side*.102,.501),(side*.072,.481),
                (side*.090,.460),(side*.018,.398),(0,.374)],EDGE,.005)
            def pocket(u,v,extra):
                return panel_point(side*.105+(u-.5)*.069,.312+.040*v+.005*(2*u-1)**4,.016+extra)
            part(s,12,7,pocket,SHADE,.006)
        line(s,lambda x,z: panel_point(x,z,.015),[(0,.374),(-.007,.344),(-.028,.307),(-.062,.293)],EDGE,.005)
        panel(s,lambda x,z: panel_point(x,z,.023),[(-.013,.509),(.013,.509),(.008,.486),
              (.023,.429),(0,.402),(-.023,.429),(-.008,.486)],TIE)
        detail(s,panel_point,.002,.369,(.012,.009,.012),GOLD)
        line(s,lambda x,z: panel_point(x,z,.019),[(.088,.446),(.136,.446),(.134,.407),(.111,.393),(.090,.406),(.088,.446)],GOLD,.003)
        paw(s,lambda x,z: panel_point(x,z,.023),.112,.418)
    else:
        def seam(x,z):
            return panel_point(x,z,.012)
        for points in [[(-.110,.533),(-.074,.503),(-.037,.462),(.017,.413)],
                       [(.105,.535),(.067,.501),(.013,.452),(-.048,.405),(-.082,.370)]]:
            line(s,seam,points,EDGE,.009 if style!="dojo" else .006)
        belt = TIE
        part(s,80,9,lambda u,v,e: jacket(TAU*u,lerp(.275,.476,v),e+.009+.005*math.sin(math.pi*v)),belt,.006)
        belt_detail = lambda x,z: panel_point(x,z,.022)
        if style=="sakura":
            line(s,belt_detail,[(-.105,.367),(-.055,.365),(0,.366),(.056,.367),(.110,.372)],GOLD,.006)
            bow(s,belt_detail,.016,.368,.048,GOLD,True)
            blossom(s,lambda x,z: panel_point(x,z,.043),.016,.368,.026)
            for x,z,r in [(-.097,.468,.022),(.120,.468,.023),(-.125,.430,.015),(.076,.489,.011)]:
                blossom(s,panel_point,x,z,r)
        elif style=="firework":
            bow(s,belt_detail,.029,.350,.054,TIE)
            firework(s,panel_point,-.110,.461,.030,GOLD)
            firework(s,panel_point,.105,.472,.029,PETAL)
        elif style=="shrine":
            bow(s,belt_detail,0,.347,.047,TIE)
            for x in (-.094,.094):
                for i in range(4):
                    a=TAU*i/4
                    detail(s,panel_point,x+.010*math.sin(a),.445+.012*math.cos(a),(.008,.005,.010),TIE,a)
                detail(s,panel_point,x,.445,(.006,.008,.007),TIE)
                detail(s,panel_point,x,.417,(.007,.007,.016),TIE)
        else:
            bow(s,belt_detail,0,.346,.061,TIE)
            paw(s,panel_point,.114,.447)
    return s.mesh(name),s.samples


def build(reference, output, review, source):
    bpy.ops.wm.open_mainfile(filepath=str(pipeline.ROOT/"art-source/cat/CAT_MASTER_RIG.blend"))
    body, rig = (bpy.data.objects[key] for key in ("CatBody",pipeline.MASTER))
    for name in ("CourierCap","PostOfficeApron"):
        bpy.data.objects.remove(bpy.data.objects[name],do_unlink=True)
    coat.set_pose(rig)
    image=bpy.data.images.load(str(reference.resolve()))
    image.name="Reference - school and festival outfits"
    image.pack()
    image.use_fake_user=True
    scene=bpy.context.scene
    scene.cycles.samples=16
    scene.cycles.use_denoising=True
    scene.render.film_transparent=True
    scene.view_settings.view_transform="Khronos PBR Neutral"
    for lamp,position in zip((o for o in scene.objects if o.type=="LIGHT"),
                             ((-2.2,-3,3.5),(2.4,1.3,2.6))):
        lamp.location=position
        lamp.rotation_euler=(Vector((0,0,.53))-lamp.location).to_track_quat("-Z","Y").to_euler()
    review.mkdir(parents=True,exist_ok=True)
    output.mkdir(parents=True,exist_ok=True)
    source.parent.mkdir(parents=True,exist_ok=True)
    bounds=BVHTree.FromPolygons([v.co for v in body.data.vertices],[p.vertices[:] for p in body.data.polygons])
    weave=winter.fabric_normal("canvas")
    items=[]
    for slug,name,style,palette in PIECES:
        obj,samples=garment(name,style,palette,bounds)
        winter.textile(obj,[weave,weave,weave,weave,None,None,weave])
        pipeline.bind(obj,rig,(p if isinstance(p,dict) else pipeline.weights(p) for p in samples))
        pipeline.export(output/(slug+".glb"),[rig,obj])
        winter.hide(obj,True)
        items.append((slug,obj))

    # Save a neutral fitted scene with the original motion tracks for further editing.
    winter.hide(items[0][1],False)
    coat.set_pose(rig,"Idle")
    coat.camera_angle(.50,-3,1.08,.52,1.22)
    scene.render.filepath="//festival-collection.png"
    pipeline.active(items[0][1])
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(source.resolve()),compress=True)
    winter.hide(items[0][1],True)
    for slug,obj in items:
        winter.hide(obj,False)
        winter.hide(body,True)
        coat.set_pose(rig,"Idle")
        winter.shoot(slug,review,416,(.16,-3,.94,.361,.67))
        winter.hide(body,False)
        for suffix,clip,phase,view in [
            ("front","Idle",0,(0,-3,1.06,.52,1.24)),
            ("back","Idle",0,(0,3,1.13,.52,1.24)),
            ("walk","Walk",.27,(.85,-3,1.07,.52,1.24)),
            ("gesture","Happy",.5,(-.6,-3,1.19,.60,1.33)),
            ("elbow","Eat",.5,(.58,-3,1.02,.52,1.13)),
        ]:
            coat.set_pose(rig,clip,phase)
            winter.shoot(f"{slug}-{suffix}",review,350,view)
        winter.hide(obj,True)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    for key in ("reference","output","review","source"):
        parser.add_argument("--"+key,type=Path,required=True)
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    build(args.reference,args.output,args.review,args.source)
