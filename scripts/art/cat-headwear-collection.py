"""Model and export the twelve illustrated hats on the master head socket."""
import argparse
import importlib.util
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("winter", Path(__file__).with_name("cat-winter-collection.py"))
winter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(winter)
coat, art, pipeline = winter.coat, winter.art, winter.pipeline
TAU = math.tau
MID = -.068
BASE, DARK, TRIM, LIGHT, ACCENT, LEAF, GEM, GLOW = range(8)
DESIGNS = [
    ("postal-officer-cap", "Postal Officer Cap", "officer", ("#293963","#1F2948","#E6AC57","#FFE2A0","#A7554A","#839253","#F4C986")),
    ("aviator-goggles-cap", "Aviator Goggles Cap", "aviator", ("#825743","#57392E","#E0AC59","#F9DDB2","#C38C58","#82935C","#756A76")),
    ("pastry-chef-toque", "Pastry Chef Toque", "chef", ("#FFF0D8","#DFCAB0","#B97947","#FFFAEC","#B84D42","#8F9975","#F1C899")),
    ("lantern-miner-helmet", "Lantern Miner Helmet", "miner", ("#E7A837","#76513B","#D5A25B","#FFDC83","#8C6449","#879669","#FFC268")),
    ("starlight-witch-hat", "Starlight Witch Hat", "witch", ("#614085","#402A60","#E9BB6B","#FFE1A3","#B36C9E","#7966A0","#F7C979")),
    ("feather-musketeer-hat", "Feather Musketeer Hat", "musketeer", ("#313857","#24233D","#E8B966","#F8D999","#C45A47","#8B7361","#F0BE73")),
    ("plumed-knight-helm", "Plumed Knight Helm", "knight", ("#A6ADB5","#5E6676","#D4A459","#E2DED8","#AB493A","#957858","#EEE6D2")),
    ("forest-explorer-hat", "Forest Explorer Hat", "explorer", ("#D8B276","#7F5539","#DFB564","#F1D396","#956746","#72874F","#735B51")),
    ("clockwork-top-hat", "Clockwork Top Hat", "clockwork", ("#684637","#463027","#DFAE60","#F6DAB0","#896145","#A69C68","#78665C")),
    ("woodland-gem-tiara", "Woodland Gem Tiara", "woodland", ("#956541","#66452D","#E0B267","#FFF0CD","#C78170","#728750","#70C5C5")),
    ("winged-star-circlet", "Winged Star Circlet", "winged", ("#E9D7B4","#B0966F","#E8B86B","#FFF2D9","#617DB3","#DFC592","#E69B86")),
    ("sherpa-cat-ear-hood", "Sherpa Cat Ear Hood", "hood", ("#F2DBAF","#BC9969","#DAB369","#FFE9C1","#D48D7C","#728C68","#E7BE68")),
]


def ear_relief(x, y, z):
    # Preserve the brim in front and behind. At the ears, cut the plan view inward.
    width = abs(x)
    if width <= .151:
        return x
    window = (
        pipeline.blend(-.117, -.094, y) * (1 - pipeline.blend(.014, .047, y))
        * pipeline.blend(.858, .879, z) * (1 - pipeline.blend(1.024, 1.068, z))
    )
    inner_edge = .149 + .019 * math.tanh((width - .149) / .019)
    return math.copysign(width + window * (inner_edge - width), x)


class Hat:
    def __init__(self, name, palette):
        materials = [art.paint(f"{name} {label}", color, rough) for label, color, rough in zip(
            ("body", "shadow", "metal trim", "light detail", "accent", "leaf", "jewel"),
            palette, (.86, .86, .47, .86, .83, .86, .32), strict=True)]
        for index in (TRIM, GEM):
            bsdf = materials[index].node_tree.nodes["Principled BSDF"]
            bsdf.inputs["Metallic"].default_value = .38 if index == TRIM else .14
        lamp = art.paint(f"{name} lit glass", "#FFE18D", .36)
        bsdf = lamp.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Emission Color"].default_value = lamp.diffuse_color
        bsdf.inputs["Emission Strength"].default_value = 1.15
        self.surface = art.Surface([*materials, lamp])

    def egg(self, center, sizes, material, angle=0, rings=12, sides=24):
        origin = Vector(center)
        c, s = math.cos(angle), math.sin(angle)

        def point(u, v):
            a, b = -TAU * u, .003 + (math.pi - .006) * v
            x = sizes[0] * math.cos(a) * math.sin(b)
            y = sizes[1] * math.sin(a) * math.sin(b)
            z = sizes[2] * math.cos(b)
            return origin + Vector((c*x+s*z, y, c*z-s*x)), None
        self.surface.grid(sides, rings, point, material)

    def tube(self, points, radius, material, resolution=5, sides=9):
        path = [Vector(p) for p in points]

        def sample(t):
            i = min(len(path) - 2, int(t * (len(path) - 1)))
            f = t * (len(path) - 1) - i
            a, b = path[i], path[i + 1]
            before = path[max(i - 1, 0)]
            after = path[min(i + 2, len(path) - 1)]
            # Catmull–Rom rounds metal rims, braid and stalks through their control points.
            position = (2*a + (-before+b)*f + (2*before-5*a+4*b-after)*f*f +
                        (-before+3*a-3*b+after)*f*f*f) * .5
            return position

        self.tube_curve(sample, radius, material, resolution*(len(path)-1), sides)

    def tube_curve(self, sample, radius, material, rings, sides):
        def point(u, v):
            center = sample(v)
            tangent = (sample(min(1, v+.002)) - sample(max(0, v-.002))).normalized()
            axis = Vector((0,1,0)) if abs(tangent.y) < .96 else Vector((1,0,0))
            x = tangent.cross(axis).normalized()
            y = tangent.cross(x)
            r = radius if isinstance(radius,(float,int)) else radius(v)
            return center + r*(math.cos(TAU*u)*x + math.sin(TAU*u)*y), None
        self.surface.grid(sides,rings,point,material)

    def plate(self, outline, depth, material, bevel=.13):
        """Rounded extruded ornament with a visible edge on the front of the hat."""
        points = [Vector(p) for p in outline]
        center = sum(points, Vector()) / len(points)
        start = len(self.surface.verts)
        n = len(points)
        for size, y in ((1-bevel,-depth), (1,-depth*.68), (1,0), (1-bevel,depth*.12)):
            for p in points:
                q = center.lerp(p,size)
                q.y += y
                self.surface.verts.append(q)
        for ring in range(3):
            a = start + n*ring
            for i in range(n):
                j=(i+1)%n
                self.surface.face((a+i,a+j,a+n+j,a+n+i), material)
        self.surface.face(tuple(start+i for i in range(n)),material)
        self.surface.face(tuple(start+4*n-1-i for i in range(n)),material)

    def profile(self, rings, material, center_y=MID, lobes=0):
        """Continuous crown with a narrow sewn bottom edge."""
        start = len(self.surface.verts)
        n = 64
        for rx,ry,z,shift in rings:
            for i in range(n):
                a=TAU*i/n
                ripple=(1+.044*math.cos(lobes*a)) if lobes else 1
                x=shift+rx*ripple*math.sin(a)
                y=center_y-ry*ripple*math.cos(a)
                self.surface.verts.append((ear_relief(x,y,z),y,z))
        for row in range(len(rings)-1):
            for i in range(n):
                a=start+row*n+i
                b=start+row*n+(i+1)%n
                self.surface.face((a,b,b+n,a+n),material)
        self.surface.face(tuple(start+n-1-i for i in range(n)),DARK)
        self.surface.face(tuple(start+(len(rings)-1)*n+i for i in range(n)),material)

    def brim(self, rx, ry, z, material, *, full=True, lift=.0, rim=None, center_y=MID):
        span=math.pi if full else 1.47

        def point(u,v,depth=0):
            a=(2*u-1)*span
            reach=1 if full else max(0,math.cos(a/span*math.pi/2))**.60
            x=(.148+(rx-.148)*v*reach)*math.sin(a)
            y=center_y-(.152+(ry-.152)*v*reach)*math.cos(a)
            h=z + lift*abs(math.sin(a))**2*v - .018*max(0,math.cos(a))*v + .016*math.sin(math.pi*v)
            return Vector((ear_relief(x,y,h-depth),y,h-depth)),None
        self.surface.grid(72,14,point,material,lambda u,v: point(u,v,.011))
        if rim is not None:
            self.tube_curve(lambda u: point(u,1)[0],.0065,rim,112,10)

    def band(self, rx, ry, z, height, material, center_y=MID):
        self.profile([(rx-.005,ry-.004,z-.004,0),(rx,ry,z+.002,0),(rx,ry,z+height-.002,0),
                      (rx-.006,ry-.005,z+height,0)], material, center_y)

    def circle(self, center, rx, rz, radius, material):
        x,y,z=center
        self.tube([(x+rx*math.cos(TAU*i/32),y,z+rz*math.sin(TAU*i/32)) for i in range(33)],
                  radius,material, resolution=2,sides=11)

    def lens(self, center, rx, rz, miner=False):
        x,y,z=center
        self.egg((x,y+.012,z),(rx+.017,.020,rz+.017),DARK)
        self.egg((x,y-.005,z),(rx,.017,rz),GLOW if miner else GEM)
        self.circle((x,y-.003,z),rx+.006,rz+.006,.0085,TRIM)
        self.circle((x,y+.006,z),rx+.014,rz+.014,.004,LIGHT)
        self.egg((x-rx*.28,y-.020,z+rz*.34),(rx*.21,.0025,rz*.13),LIGHT,rings=7,sides=14)

    def goggles(self,y,z,separation=.077,size=.053):
        for sign in (-1,1):
            x=separation*sign
            self.lens((x,y,z+(sign+1)*.002),size,size*.76)
            self.egg((x+sign*(size+.015),y+.009,z),(.015,.014,.012),TRIM,rings=8,sides=16)
        self.tube([(-.027,y+.007,z), (0,y+.004,z+.010),(.027,y+.007,z)],.011,TRIM)

    def star(self,x,y,z,r,material=TRIM,points=5):
        outline=[]
        for i in range(points*2):
            a=TAU*i/(points*2)
            length=r if i%2==0 else r*.43
            outline.append((x+length*math.sin(a),y,z+length*math.cos(a)))
        self.plate(outline,.009,material,.21)

    def paw(self,x,y,z,r,material=TRIM):
        self.egg((x,y,z),(r*.49,.008,r*.31),material,rings=10)
        for dx,dz in [(-.56,.39),(-.22,.68),(.22,.68),(.56,.39)]:
            self.egg((x+r*dx,y,z+r*dz),(r*.155,.008,r*.192),material,rings=9,sides=18)

    def leaf(self,start,end,width,material=LEAF):
        p,q=Vector(start),Vector(end)
        direction=q-p
        sideways=Vector((direction.z,0,-direction.x)).normalized()
        if sideways.length < .001:
            sideways=Vector((1,0,0))
        def face(u,v,depth):
            point=p.lerp(q,v)+sideways*(2*u-1)*width*math.sin(math.pi*v)**.88
            point.y -= .008*math.sin(math.pi*v)*math.sin(math.pi*u) + depth
            return point,None
        self.surface.grid(10,15,lambda u,v: face(u,v,.004),material,lambda u,v: face(u,v,0))
        self.tube([p,p.lerp(q,.5)+Vector((0,-.014,0)),q],.0018,material,resolution=5,sides=6)

    def flower(self,x,y,z,scale,petal=LIGHT):
        for i in range(5):
            a=TAU*i/5
            self.egg((x+.53*scale*math.sin(a),y,z+.53*scale*math.cos(a)),
                     (.35*scale,.010,.55*scale),petal,a,rings=9,sides=16)
        self.egg((x,y-.009,z),(.30*scale,.010,.30*scale),TRIM,rings=8,sides=18)

    def bow(self,x,y,z,size,color=ACCENT):
        for side in (-1,1):
            self.egg((x+side*size*.56,y,z+size*.14),(size*.57,size*.25,size*.35),color,side*.46)
            self.egg((x+side*size*.36,y+.003,z-size*.60),(size*.25,size*.18,size*.62),color,side*-.40)
        self.egg((x,y-size*.16,z),(size*.24,size*.28,size*.26),color,rings=10)

    def jewel(self,x,y,z,r,color=GEM):
        self.plate([(x,y,z+1.2*r),(x+.89*r,y,z),(x,y,z-1.2*r),(x-.89*r,y,z)],.008,TRIM)
        base=len(self.surface.verts)
        self.surface.verts.extend([(x,y-.011,z+r),(x+.70*r,y-.011,z),(x,y-.011,z-r),
                                   (x-.70*r,y-.011,z),(x,y-.029,z)])
        for i in range(4):
            self.surface.face((base+i,base+(i+1)%4,base+4),color if i not in (0,3) else LIGHT)


def dome(hat,z=.914,width=.175,depth=.170,height=.155,material=BASE,center_y=MID):
    hats=[]
    for i in range(17):
        t=i/16
        a=.02+(math.pi/2-.04)*t
        hats.append((width*math.cos(a),depth*math.cos(a),z+height*math.sin(a),0))
    hat.profile(hats,material,center_y)


def belt_buckle(hat,x,y,z,r):
    edge=[(x-r,y,z-r),(x+r,y,z-r),(x+r,y,z+r),(x-r,y,z+r),(x-r,y,z-r)]
    hat.tube(edge,.004,TRIM,resolution=3)
    hat.tube([(x-r,y-.002,z),(x+r*.64,y-.002,z)],.003,TRIM)


def officer(h):
    h.profile([(.147,.151,.901,0),(.166,.172,.904,0),(.177,.185,.926,0),
               (.202,.177,.947,0),(.210,.177,.967,0),(.189,.171,.997,0),
               (.137,.133,1.029,0),(.069,.071,1.044,0),(.013,.015,1.050,0)], BASE)
    h.brim(.218,.318,.904,DARK,full=False)
    h.tube([(-.146,-.178,.930),(-.104,-.220,.924),(0,-.258,.921),(.104,-.220,.924),(.146,-.178,.930)],.007,TRIM)
    for i in range(15):
        x=(i-7)*.017
        h.egg((x,-.261+x*x*3.7,.922),(.010,.008,.006),TRIM,.55,rings=7,sides=12)
    for sign in (-1,1):
        h.egg((sign*.145,-.197,.927),(.011,.009,.011),TRIM)
        for i in range(3):
            x=sign*(.063+.018*i)
            h.leaf((x,-.236+i*.007,.957+i*.007),(x+sign*.026,-.237+i*.007,.968+i*.018),.008,TRIM)
    h.plate([(-.056,-.249,.990),(.056,-.249,.990),(.056,-.250,.950),(-.056,-.250,.950)],.011,TRIM)
    h.tube([(-.053,-.262,.987),(0,-.263,.959),(.053,-.262,.987)],.0024,LIGHT)


def aviator(h):
    dome(h,.911,.180,.172,.172)
    h.band(.180,.176,.910,.026,DARK)
    h.goggles(-.228,.987,.078,.057)
    for sign in (-1,1):
        h.egg((sign*.211,.070,.849),(.050,.051,.070),BASE,.12*sign)
        h.egg((sign*.243,.061,.847),(.022,.035,.036),ACCENT,.14*sign)
        h.egg((sign*.215,.063,.793),(.018,.020,.044),DARK,-.12*sign)
        h.egg((sign*.217,.046,.773),(.007,.006,.007),TRIM)
        h.tube([(0,-.218,.928),(sign*.103,-.197,.925),(sign*.155,-.139,.917),
                (sign*.155,-.065,.915),(sign*.157,.034,.909),(sign*.224,.048,.871),
                (sign*.228,.040,.816)],.012,LIGHT,sides=12)
        h.tube([(sign*.051,-.202,1.000),(sign*.051,-.159,1.047),(sign*.051,-.087,1.079),
                (sign*.051,-.017,1.063)],.0023,ACCENT)


def chef(h):
    h.band(.151,.157,.903,.061,LIGHT)
    dome(h,.953,.204,.172,.245,BASE)
    for x,y,z,s in [(-.116,-.152,1.010,.91),(0,-.166,1.032,1),(.116,-.152,1.010,.91),
                    (-.132,-.012,1.036,.86),(0,-.003,1.060,1),(.132,-.012,1.036,.86)]:
        h.egg((x,y,z+.035),(.086*s,.084*s,.136*s),BASE,rings=16)
    h.paw(0,-.229,.934,.031,TRIM)
    # The kerchief is styled as a small cuff ribbon so it leaves the cat's face open.
    h.bow(.107,-.210,.897,.043)


def miner(h):
    dome(h,.941,.187,.176,.181)
    h.brim(.283,.263,.927,BASE,lift=.043,rim=TRIM)
    h.band(.187,.179,.945,.040,DARK)
    h.lens((0,-.261,.996),.054,.052,True)
    for sign in (-1,1):
        belt_buckle(h,sign*.128,-.222,.960,.015)
        h.tube([(sign*.107,-.191,1.011),(sign*.096,-.178,1.060),(sign*.061,-.142,1.104),
                (sign*.035,-.087,1.121)],.004,TRIM)


def witch(h):
    h.brim(.322,.257,.948,BASE,lift=.082,rim=TRIM,center_y=-.083)
    rings=[(.142,.151,.964,0),(.148,.155,.981,0),(.127,.134,1.027,0),(.111,.112,1.083,.016),
           (.087,.088,1.143,.043),(.066,.071,1.194,.077),(.051,.051,1.224,.108),
           (.038,.039,1.225,.142),(.027,.031,1.207,.173),(.015,.019,1.176,.178),(.004,.008,1.159,.170)]
    h.profile(rings,BASE)
    h.band(.147,.157,.994,.028,TRIM)
    for x,y,z,r in [(-.084,-.204,1.073,.019),(.006,-.185,1.133,.017),(.083,-.151,1.191,.012)]:
        h.star(x,y,z,r)
    x,y,z=.050,-.209,1.064
    crescent=[(x+.027*math.cos(a),y,z+.028*math.sin(a)) for a in [1.08+i*4.05/18 for i in range(19)]]
    crescent += [(x+.013+.021*math.cos(a),y,z+.021*math.sin(a)) for a in [-1.49-i*2.98/14 for i in range(15)]]
    h.plate(crescent,.009,TRIM)
    h.bow(.113,-.217,.983,.062)
    h.star(.111,-.251,.993,.025)
    for i in range(3):
        h.egg((.137+i*.007,-.245-i*.007,.965-i*.020),(.009,.009,.009),TRIM)


def musketeer(h):
    h.brim(.306,.273,.941,BASE,lift=.147,rim=TRIM,center_y=-.076)
    dome(h,.949,.151,.143,.141)
    h.band(.153,.145,.961,.031,ACCENT)
    h.leaf((.105,-.024,1.011),(.249,.038,1.278),.063,ACCENT)
    for i in range(5):
        h.leaf((.131+i*.016,.013,1.066+i*.027),(.202+i*.017,.022,1.113+i*.032),.018,ACCENT)
    h.tube([(.103,-.035,1.010),(.141,-.029,1.091),(.188,-.013,1.177),(.248,.031,1.276)],.0055,LIGHT)
    h.egg((.127,-.227,.990),(.010,.009,.023),TRIM)
    for side in (-1,1):
        h.tube([(.127,-.236,.979),(.127+side*.018,-.230,.998),
                (.127+side*.030,-.221,.991),(.127+side*.020,-.224,.980)],.0048,TRIM)


def knight(h):
    dome(h,.924,.183,.177,.183)
    # Wrap the sides and back of the head, leaving an opening for the face and ears.
    def shell(u,v):
        a = .92 + (math.tau - 1.84)*u
        z = .655 + .285*v
        rx = .255 + .055*math.sin(math.pi*v) - .072*v**5
        ry = .200 + .048*math.sin(math.pi*v) - .023*v**5
        return Vector((rx*math.sin(a), -.035-ry*math.cos(a), z)), None
    h.surface.grid(64, 24, shell, BASE)

    h.tube([(-.180,-.101,.937),(-.111,-.206,.985),(0,-.252,1.014),
            (.111,-.206,.985),(.180,-.101,.937)],.008,TRIM)
    # Open raised visor: individual bars and a forehead-height frame leave the eyes readable.
    h.tube([(-.162,-.215,.928),(-.091,-.277,.915),(0,-.291,.900),
            (.091,-.277,.915),(.162,-.215,.928)],.009,LIGHT)
    h.tube([(-.153,-.218,.853),(-.086,-.281,.838),(0,-.299,.831),
            (.086,-.281,.838),(.153,-.218,.853)],.009,LIGHT)
    for i in range(-3,4):
        x=i*.049
        y=-.298+x*x*3.3
        h.plate([(x-.008,y,.836+x*x), (x+.008,y,.836+x*x),
                 (x+.011,y+.008,.906+x*x),(x-.011,y+.008,.906+x*x)],.008,BASE)
    for sign in (-1,1):
        x=.162*sign
        h.egg((x,-.208,.903),(.025,.014,.044),TRIM)
        h.paw(x,-.224,.900,.024)
        h.plate([(sign*.164,-.204,.914),(sign*.186,-.156,.927),(sign*.177,-.165,.864),
                 (sign*.164,-.205,.846)],.010,BASE)
    h.egg((0,-.054,1.109),(.037,.032,.021),TRIM)
    for i in range(5):
        h.tube([(0,-.049,1.122),(.006+i*.010,-.041,1.165+i*.009),
                (.052+i*.015,.013,1.179+i*.010),(.086+i*.016,.070,1.146),
                (.084+i*.015,.103,1.109),(.100+i*.015,.125,1.113)],lambda v:.021*(1-.76*v),ACCENT,sides=11)


def explorer(h):
    dome(h,.943,.178,.173,.149)
    h.brim(.302,.263,.927,BASE,lift=.046,rim=LIGHT)
    h.band(.181,.178,.949,.042,DARK)
    h.goggles(-.237,.961,.074,.048)
    h.egg((0,MID,1.093),(.028,.030,.012),TRIM)
    for i in range(3):
        h.leaf((.142,-.129,.972),(.176+i*.026,-.118,1.065-i*.020),.020)
    for sign in (-1,1):
        h.tube([(sign*.109,-.234,.941),(sign*.124,-.250,.929),(sign*.138,-.266,.923)],.007,DARK)


def cog(h,x,y,z,r,count):
    h.circle((x,y,z),r*.72,r*.72,.005,TRIM)
    for i in range(count):
        a=TAU*i/count
        pts=[(x+r*k*math.sin(a+d),y,z+r*k*math.cos(a+d)) for d,k in
             [(-.17,.69),(-.11,1),(.11,1),(.17,.69)]]
        h.plate(pts,.007,TRIM)
    for i in range(4):
        a=TAU*i/4
        h.tube([(x,y,z),(x+r*.70*math.sin(a),y,z+r*.70*math.cos(a))],.004,TRIM)
    h.egg((x,y-.008,z),(.011,.006,.011),TRIM)


def clockwork(h):
    h.brim(.291,.254,.942,BASE,lift=.060,rim=ACCENT)
    h.profile([(.139,.137,.958,0),(.145,.148,.990,0),(.143,.142,1.029,0),(.146,.148,1.080,0),
               (.156,.156,1.124,0),(.148,.148,1.135,0),(.014,.015,1.135,0)],BASE)
    h.band(.150,.151,.974,.046,ACCENT)
    h.goggles(-.228,.972,.074,.046)
    cog(h,.102,-.217,1.067,.043,9)
    cog(h,.145,-.193,1.039,.028,8)
    h.leaf((.131,-.137,1.035),(.241,-.079,1.217),.044,LIGHT)
    h.tube([(.132,-.146,1.040),(.174,-.134,1.117),(.241,-.084,1.215)],.003,TRIM)
    belt_buckle(h,-.121,-.207,1.020,.013)


def woodland(h):
    h.tube([(-.177,-.138,.912),(-.136,-.214,.918),(-.074,-.258,.944),(0,-.278,.936),
            (.074,-.258,.944),(.136,-.214,.918),(.177,-.138,.912)],.012,TRIM)
    h.tube([(-.170,-.150,.916),(-.157,-.025,.933),(-.084,.064,.948),(0,.087,.952),
            (.084,.064,.948),(.157,-.025,.933),(.170,-.150,.916)],.009,BASE)
    h.jewel(0,-.260,.995,.043)
    h.egg((0,-.282,.934),(.007,.007,.009),TRIM)
    h.jewel(0,-.287,.911,.014)
    for sign in (-1,1):
        h.flower(sign*.086,-.242,.961,.024)
        h.flower(sign*.124,-.211,.949,.015)
        h.tube([(sign*.112,-.180,.956),(sign*.160,-.165,.999),(sign*.182,-.150,1.051),
                (sign*.181,-.125,1.096)],lambda t:.013*(1-.73*t),BASE)
        h.tube([(sign*.164,-.160,1.017),(sign*.199,-.140,1.038),(sign*.215,-.118,1.061)],
               lambda t:.009*(1-.70*t),BASE)
        for i in range(3):
            h.leaf((sign*(.107+i*.010),-.193,.949+i*.014),
                   (sign*(.156+i*.021),-.185,.923+i*.039),.013)


def winged(h):
    h.tube([(-.195,-.123,.981),(-.182,-.204,.956),(-.114,-.245,.936),(0,-.275,.930),
            (.114,-.245,.936),(.182,-.204,.956),(.195,-.123,.981)],.013,TRIM)
    h.tube([(-.168,-.156,.927),(-.154,-.015,.943),(-.083,.068,.951),(0,.091,.950),
            (.083,.068,.951),(.154,-.015,.943),(.168,-.156,.927)],.009,TRIM)
    for side in (-1,1):
        for i in range(5):
            h.leaf((side*(.150+i*.006),-.157,.948+i*.016),
                   (side*(.310+i*.003),-.138,1.005+i*.028),.025,LIGHT)
        h.leaf((side*.024,-.272,.936),(side*.105,-.284,.856),.030,ACCENT)
        h.tube([(side*.069,-.296,.868),(side*.092,-.287,.854)],.003,TRIM)
    h.star(0,-.284,.967,.046,TRIM,4)
    h.jewel(0,-.295,.967,.022)
    h.egg((0,-.286,.901),(.010,.007,.012),TRIM)


def hood(h):
    def shell(u,v,depth):
        a=TAU*u+math.pi
        sweep=.96+(math.pi-1.005)*v
        z=.827+(.299+depth)*math.sin(sweep)*math.cos(a)
        flare=.055*math.exp(-((z-.630)/.076)**2)
        x=(.350+flare+depth)*math.sin(sweep)*math.sin(a)
        y=MID-(.291+depth)*math.cos(sweep)
        return Vector((x,y,z)),None
    coat.wrapped_shell(h.surface,72,38,shell,BASE,.013,True)
    h.tube([shell(i/48,0,.005)[0] for i in range(49)],.024,LIGHT,sides=13)
    for side in (-1,1):
        pts=[(side*.130,-.052,1.058),(side*.244,-.051,1.149),(side*.293,-.027,1.142),(side*.282,-.025,1.015)]
        h.plate(pts,.040,LIGHT,.22)
        h.plate([(side*.162,-.085,1.057),(side*.249,-.080,1.128),(side*.268,-.060,1.052)],.009,ACCENT,.19)
        h.tube([(side*.188,-.251,.658),(side*.154,-.290,.602),(side*.133,-.286,.569)],.008,TRIM)
        h.egg((side*.133,-.287,.556),(.024,.024,.024),LIGHT)
    h.paw(0,-.229,1.088,.027,ACCENT)
    h.bow(0,-.291,.591,.079,LEAF)
    for side in (-1,1):
        rotation=.46*side
        def plaid(u,v):
            x,z=.045*u,.027*v
            return (side*.044+math.cos(rotation)*x+math.sin(rotation)*z,
                    -.292-.020*math.sqrt(max(0,1-u*u-v*v)),
                    .602+math.cos(rotation)*z-math.sin(rotation)*x)
        for stripe in (-.42,0,.42):
            h.tube([plaid(stripe,t) for t in (-.70,-.35,0,.35,.70)],.00145,LIGHT,resolution=3,sides=6)
            h.tube([plaid(t,stripe) for t in (-.74,-.37,0,.37,.74)],.00145,LIGHT,resolution=3,sides=6)
    h.egg((0,-.321,.561),(.022,.017,.020),TRIM)
    h.tube([(-.012,-.337,.558),(0,-.341,.554),(.012,-.337,.558)],.0028,DARK)


MODELS = {builder.__name__: builder for builder in (officer,aviator,chef,miner,witch,musketeer,knight,explorer,clockwork,woodland,winged,hood)}


def build(reference, output, review, source):
    bpy.ops.wm.open_mainfile(filepath=str(pipeline.ROOT/"art-source/cat/CAT_MASTER_RIG.blend"))
    for name in ("CourierCap","PostOfficeApron"):
        bpy.data.objects.remove(bpy.data.objects[name],do_unlink=True)
    body,rig,socket=(bpy.data.objects[key] for key in ("CatBody",pipeline.MASTER,"Socket_Head"))
    coat.set_pose(rig)
    image=bpy.data.images.load(str(reference.resolve()))
    image.name="Reference - twelve headwear designs"
    image.pack()
    image.use_fake_user=True
    scene=bpy.context.scene
    scene.cycles.samples=18
    scene.cycles.use_denoising=True
    scene.render.film_transparent=True
    scene.view_settings.view_transform="Khronos PBR Neutral"
    for lamp,pos in zip((o for o in scene.objects if o.type=="LIGHT"),((-2.2,-3,3.5),(2.4,1.3,2.6))):
        lamp.location=pos
        lamp.rotation_euler=(Vector((0,0,.85))-lamp.location).to_track_quat("-Z","Y").to_euler()
    for directory in (output,review,source.parent):
        directory.mkdir(parents=True,exist_ok=True)
    weave=winter.fabric_normal("canvas")
    fleece=winter.fabric_normal("fleece")
    items=[]
    for slug,name,style,palette in DESIGNS:
        model=Hat(name,palette)
        MODELS[style](model)
        obj=model.surface.mesh(name)
        for face in obj.data.polygons:
            if len(face.vertices)>6:
                face.use_smooth=False
        winter.textile(obj,[weave,weave,None,fleece if style in {"hood","aviator","chef"} else None,weave,weave,None,None])
        for vert in obj.data.vertices:
            vert.co -= Vector(pipeline.SOCKETS["Head"][1])
        pipeline.export(output/(slug+".glb"),[obj])
        obj.parent=socket
        winter.hide(obj,True)
        items.append((slug,obj))
    coat.set_pose(rig,"Idle")
    winter.hide(items[0][1],False)
    coat.camera_angle(.53,-3,1.14,.70,.99)
    scene.render.filepath="//headwear-collection.png"
    pipeline.active(items[0][1])
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(source.resolve()),compress=True)
    winter.hide(items[0][1],True)

    for slug,obj in items:
        winter.hide(obj,False)
        winter.hide(body,True)
        heights=[(obj.matrix_world @ v.co).z for v in obj.data.vertices]
        center=(max(heights)+min(heights))*.5
        winter.shoot(slug,review,402,(.53,-3,center+.40,center,.91 if max(heights)-min(heights)>.49 else .76))
        winter.hide(body,False)
        winter.shoot(slug+"-fit",review,335,(.34,-3,1.11,.76,1.00))
        coat.set_pose(rig,"Happy",.45)
        winter.shoot(slug+"-turn",review,310,(1.85,-3,1.20,.86,1.05))
        coat.set_pose(rig,"Idle")
        winter.hide(obj,True)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    for key in ("reference","output","review","source"):
        parser.add_argument("--"+key,type=Path,required=True)
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    build(args.reference,args.output,args.review,args.source)
