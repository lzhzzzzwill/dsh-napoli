"""Rebuild the original office tiles and 40px character atlas with Pillow."""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "src" / "art"
OUT.mkdir(exist_ok=True)
INK, WOOD, EDGE, LIGHT = "#443f37", "#ab7756", "#775444", "#efd4a1"
LEAF = ["#3c6652", "#5e8861", "#99ad73", "#bbc88b"]


class Tile:
    def __init__(self, width, height, color=None):
        self.im = Image.new("RGBA", (width, height), color)
        self.pen = ImageDraw.Draw(self.im)

    def box(self, x, y, w, h, color):
        self.pen.rectangle((x, y, x+w-1, y+h-1), fill=color)

    def poly(self, points, color):
        self.pen.polygon(points, fill=color)

    def line(self, points, color):
        self.pen.line(points, fill=color)

    def save(self, name):
        self.im.save(OUT / name, optimize=True)


def plant(t, x, y, size):
    # Anchor at the bottom of the terracotta pot.
    for dx, dy in [(-7,-17), (1,-22), (6,-17), (-4,-12), (7,-11), (0,-15)]:
        def pt(a, b):
            return (x+round(a*size), y+round(b*size))
        t.line([pt(0,-6), pt(dx,dy)], LEAF[0])
        t.poly([pt(dx-4,dy-4), pt(dx,dy-4), pt(dx+4,dy), pt(dx+3,dy+4),
                pt(dx,dy+4), pt(dx-4,dy)], LEAF[1 if dx < 1 else 0])
        t.line([pt(dx-3,dy-3), pt(dx+1,dy+1)], LEAF[2])
    w = max(2, round(5*size))
    t.poly([(x-w,y-w-1),(x+w,y-w-1),(x+w-1,y),(x-w+1,y)], EDGE)
    t.box(x-w+1,y-w,w,w,"#c17f59")
    t.box(x-w-1,y-w-3,2*w+3,3,"#dfab78")


def books(t, x, y, n):
    colors = ["#587768","#d69a64","#efe0b5","#8b554b","#739299"]
    for i in range(n):
        height = [8,10,7,9][i % 4]
        t.box(x+i*4,y-height,3,height,colors[i % len(colors)])
        t.box(x+i*4,y-3,2,1,"#e3d3a5")


def window(t, x, width):
    y, height = 7, 35
    t.box(x-2,y-2,width+4,height+6,EDGE)
    t.box(x,y,width,height,"#f4ddae")
    t.box(x+2,y+2,width-4,height-4,"#9ec7c5")
    t.box(x+2,y+16,width-4,12,"#c0d7bf")
    for i in range(width//12):
        px = x+3+i*12
        hill = 3+(i*7)%12
        t.box(px,y+height-3-hill,10,hill,"#8fada0")
        t.box(px+1,y+height-4-hill,7,2,"#9bb7a7")
    for dx in range(9,width-9,31):
        t.box(x+dx,y+6,10,2,"#e8e9cd")
        t.box(x+dx+3,y+4,4,2,"#e8e9cd")
    for dx in range(width//3,width-5,width//3):
        t.box(x+dx,y,3,height,"#f7e4b7")
        t.box(x+dx+3,y+2,1,height-4,"#9e9f82")
    t.box(x,y+14,width,2,"#f5e4bd")
    t.box(x-4,y+height,width+8,3,"#e8bc89")
    t.box(x-3,y+height+3,width+6,2,EDGE)


def room():
    t = Tile(480,246,"#e3bc89")
    rng = Random(47)
    for row, y in enumerate(range(50,247,9)):
        for x in range(-85 + (row%3)*27, 480, 82):
            shade = rng.choice(["#e0bb90","#e6c397","#dbb58a","#e8c89c"])
            t.box(x,y,81,8,shade)
            t.box(x,y+8,82,1,"#c69e78")
            t.box(x,y+1,1,7,"#c79e79")
            t.box(x+2,y+1,78,1,"#eacda4")
            for _ in range(2):
                t.box(x+rng.randrange(8,54),y+rng.randrange(3,7),rng.randrange(5,17),1,"#d5af85")
    t.box(0,0,480,51,"#c0c9a6")
    for x in range(0,480,8):
        t.box(x,2,1,46,"#b6c39f")
        t.box(x+2,1,1,46,"#cbd1b0")
    t.box(0,0,480,3,"#8d9e85")
    t.box(0,45,480,6,"#76897b")
    t.box(0,46,480,2,"#aab69a")
    t.box(0,51,480,3,EDGE)
    t.box(0,54,480,3,"#c3a381")
    window(t,36,82)
    window(t,226,88)
    # Pinned sketches above the central desk.
    t.box(143,9,54,29,EDGE)
    t.box(145,11,50,25,"#d3a475")
    for x,y,w,h in [(149,14,13,12),(167,13,10,16),(179,20,12,11)]:
        t.box(x+1,y+1,w,h,"#b28965")
        t.box(x,y,w,h,"#f2e5bb")
        t.box(x+w//2,y,2,2,"#994e42")
        t.box(x+2,y+5,w-5,1,"#aaa184")
        t.box(x+2,y+8,w-7,1,"#c2b79a")
    # Analog wall clock and bookcase.
    t.pen.ellipse((327,9,344,26), fill=EDGE)
    t.pen.ellipse((329,11,342,24), fill="#f5e9ca")
    t.line([(336,13),(336,18),(339,19)], INK)
    t.box(355,7,83,46,EDGE)
    for y in [10,30]:
        t.box(358,y,77,17,"#816b54")
        books(t,361,y+16,9)
        books(t,406,y+16,6)
        t.box(355,y+17,83,3,"#d3a478")
    plant(t,459,59,1.5)
    plant(t,13,61,1)
    # Reading nook at the end of the lower aisle.
    t.box(375,170,88,45,"#b89774")
    t.box(374,168,88,45,"#7b8e7b")
    t.box(377,171,82,39,"#b8be96")
    t.box(379,173,78,35,"#819a85")
    for x in range(377,461,5):
        t.box(x,213,2,2,"#b0ad86")
    for i in range(7):
        t.poly([(387+i*10,202),(390+i*10,199),(393+i*10,202),(390+i*10,205)],"#acb497")
    # A low cabinet, turntable and records.
    t.box(385,144,61,22,EDGE)
    t.box(384,141,63,4,"#d7ac79")
    t.box(386,145,58,17,"#bb8e62")
    books(t,390,160,6)
    t.box(416,147,26,13,"#8f7859")
    t.box(426,150,6,1,LIGHT)
    for x in [388,440]:
        t.box(x,165,3,4,EDGE)
    t.box(387,136,20,5,INK)
    t.pen.ellipse((390,134,402,138),fill="#697878")
    t.box(395,136,3,1,"#ddb779")
    plant(t,437,140,0.8)
    # Leather armchair on the rug.
    t.box(407,174,25,20,EDGE)
    t.box(409,171,21,11,"#a8674c")
    t.box(411,172,17,8,"#ce8c64")
    t.box(409,184,21,8,"#e1a674")
    for x in [405,429]:
        t.box(x,181,5,12,"#a7684e")
        t.box(x,181,5,3,"#d4986e")
        t.box(x+1,194,3,4,EDGE)
    for x in [0,477]:
        t.box(x,0,3,246,"#705c4a")
    t.box(0,241,480,5,EDGE)
    t.box(2,240,476,2,"#c19469")
    t.save("room.png")


def desks():
    atlas = Tile(76*7,46)
    for i in range(7):
        t = Tile(76,46)
        t.pen.ellipse((3,33,72,42),fill="#c39f7b")
        for x in [8,63]:
            t.box(x,27,5,12,EDGE)
            t.box(x,27,2,11,WOOD)
        t.box(6,15,64,17,INK)
        t.box(7,16,62,14,WOOD)
        t.box(5,14,66,11,EDGE)
        t.box(6,13,64,10,"#d7a473")
        t.box(7,14,62,2,"#edc392")
        t.box(6,23,64,2,"#f2c994")
        t.box(8,26,21,5,"#8c634a")
        t.box(16,27,6,1,"#dabc8a")
        # Screens, paperwork and the occasional potted desk plant.
        if i != 4:
            t.box(19,13,3,5,INK)
            t.box(15,18,12,2,"#60675d")
            t.box(10,0,24,15,INK)
            t.box(11,1,22,13,"#7c8575")
            t.box(12,2,20,10,"#345b5d")
            for dx,dy,w in [(2,2,8),(3,4,12),(3,6,6)]:
                t.box(12+dx,2+dy,w,1,["#99cfab","#d6c589","#9bc8c0"][dy//2-1])
            t.box(28,12,2,1,"#c2d694")
            t.box(22,19,17,3,"#68736b")
            t.box(23,19,14,1,"#c5c4a6")
        if i in [0,1,4]:
            plant(t,61,19,0.64)
        elif i in [2,5]:
            books(t,48,19,4)
        else:
            t.box(55,13,5,6,"#eee3bf")
            t.box(60,14,2,3,EDGE)
            t.box(55,13,5,1,EDGE)
        if i == 4:
            t.box(13,16,19,4,"#a18f73")
            t.box(14,15,17,3,"#eee2be")
        if i == 2:
            t.box(50,19,12,3,"#f7deb0")
            t.box(53,20,6,1,"#809a8f")
        elif i == 5:
            t.box(48,8,15,12,"#697669")
            t.box(50,6,11,6,"#ede9cc")
            t.box(49,12,13,6,"#a7ae99")
            t.box(52,16,9,2,INK)
        elif i == 6:
            t.box(4,13,8,18,"#a8afa0")
            t.box(5,6,6,8,"#7caab0")
            t.box(6,5,4,1,"#a4c9c3")
            t.box(6,16,4,6,"#627975")
        atlas.im.alpha_composite(t.im,(76*i,0))
    atlas.save("desks.png")


# Each role occupies a four-frame strip across the atlas, with variants stacked below.
POSES = ["idle", "typing", "reading", "thinking", "asking", "handoff", "walk", "desk", "coffee"]
# Hair, hair light, fabric, fabric light, accent, skin, skin shadow.
WARDROBE = [
    [("51495a","b7b5bb","334f65","678395","dcab62","ddaa87","be8569"),
     ("413e45","9e9389","465850","839789","cf9a78","bd8566","985f51"),
     ("aaa5a8","e4dfd0","824e42","cc8065","e5bd73","b87d61","955d50")],
    [("513937","a56a4e","bd833e","e7bd71","3f706d","f1c19d","d49678"),
     ("49383c","895b61","918554","c5ba7d","80596b","d39a79","af725f"),
     ("41363e","82626b","426a83","7da9b6","e4b855","e9af8b","bd806d")],
    [("5f3d56","aa6e84","557b91","96b4c3","dc826e","e9b798","c28770"),
     ("48445a","867b9f","6a7773","a8b6a3","cf9d59","bf876d","9f6755"),
     ("44383b","8b6162","b66d48","eca673","518779","bd886d","965f54")],
    [("393940","73646b","3e8682","81b8aa","ecb85e","c58c67","a46750"),
     ("4b3b36","91634c","537799","8caec8","dc9275","e6af89","bc826b"),
     ("4b4045","947568","68774d","adb480","e7ad66","e2b492","b8876c")],
    [("593e34","ac7353","a87f65","dbb79a","3f6170","dfb292","b67d61"),
     ("423c38","82766b","808b77","b4ba9f","43536a","c98f6d","a46e57"),
     ("433c46","82758c","475576","878eae","d5927c","bf8565","995f51")],
    [("383745","71647c","647787","b3c9c8","78ae80","bc856b","9b6356"),
     ("503b3f","96646a","7b7083","c3b7c3","dfaa65","e8b298","bd8470"),
     ("594239","a3795d","407c83","91bdbe","d87259","eac29d","c69273")],
    [("583d33","a67148","ad6455","db9475","e6bb58","ebba91","c68b6a"),
     ("343d43","67777d","497c80","87aea3","f1b77f","c59176","a36f5a"),
     ("413841","78616b","a35654","de8e77","55889b","cc9674","aa715c")],
    [("423b38","8f7c6e","446767","91a89c","e0b774","deb895","b88d74"),
     ("493b44","917a86","6c586d","b09ba8","e2bd85","c99678","a47760"),
     ("594641","a17d66","618078","a2b9a7","dda85b","eabd98","c58c73")],
]
FRAME = 40


def character(role, variant, pose, frame):
    hair, shine, coat, light, accent, skin, shade = ['#'+c for c in WARDROBE[role][variant]]
    ink, cream, sole = '#413d46', '#f7e6bf', '#61554f'
    t = Tile(FRAME, FRAME)
    seated = pose in ('typing','reading','thinking','desk')
    beat = int(frame in (1,2))
    # Working frames need motion you can actually see at 40 px: the body breathes,
    # the hands tap, and the prop under them updates on every frame.
    tap = (0, 2, 3, 1)[frame]
    alt = (3, 1, 0, 2)[frame]
    bob = (1 if seated else 0) - (beat if pose in ('walk','idle','thinking','desk','typing','reading') else 0)
    # Body height and shoulder width are independent of the head and accessories.
    broad = [1,0,1,2,2,0,0,0][role]
    dy = [0,1,2,1,-1,2,0,0][role]+bob

    def rect(x,y,w,h,c):
        t.box(x,y+dy,w,h,c)

    def shape(coords,c):
        t.poly([(x,y+dy) for x,y in coords],c)

    def stroke(coords,c):
        t.line([(x,y+dy) for x,y in coords],c)

    def oval(x,y,w,h,c,edge=None):
        t.pen.ellipse((x,y+dy,x+w-1,y+dy+h-1),fill=c,outline=edge)

    if seated:
        t.box(9,26,3,7,sole); t.box(9,30,17,3,sole)
        for x in (11,23): t.box(x,32,2,4,ink)
    pants = ['#565966','#536663','#52657d','#566773','#535963','#606378','#675b64','#515d63'][role]
    for i,x in enumerate((14,21)):
        stride = ([0,2,0,-2][frame] * (1 if i else -1)) if pose=='walk' else 0
        if seated:
            shape([(x,26),(x+5,26),(x+7,28),(x+6,33),(x+3,33),(x+3,30),(x,30)],ink)
            rect(x+1,27,5,2,pants); rect(x+4,29,2,4,pants)
            rect(x+3,33,7,2,sole); rect(x+6,33,3,1,light)
        else:
            t.poly([(x,25+dy),(x+5,25+dy),(x+4+stride,35),(x+stride,35)],ink)
            t.poly([(x+1,26+dy),(x+4,26+dy),(x+3+stride,34),(x+1+stride,34)],pants)
            t.box(x+stride,35,7,2,ink); t.box(x+stride+3,35,3,1,cream if role in (2,3,5) else sole)

    if variant == 2:
        if role == 2:  # Two coiled buns behind a tied headband.
            for x,y in ((6,7),(10,3)):
                oval(x,y,8,8,hair,ink); oval(x+2,y+1,3,3,shine)
        elif role == 4:  # A low ponytail falls over the back of the collar.
            shape([(12,10),(16,13),(13,20),(9,23),(7,22),(9,17),(8,14)],hair)
            stroke([(11,14),(12,17),(10,20)],shine); rect(10,13,5,2,accent)
    elif role==6:  # Braided length behind the shoulder.
        for x,y in [(12,12),(10,16),(9,20),(8,23)]:
            oval(x-2,y,6,6,hair,ink); rect(x-1,y+1,2,1,shine)
        rect(6,27,4,2,accent)
    elif role==1:
        oval(8,5,11,11,hair,ink); oval(10,6,6,4,shine); rect(13,11,4,2,accent)
    elif role==5:
        oval(10,1,13,9,hair,ink); oval(12,2,7,4,shine)
    shoulder=12-broad
    shape([(shoulder+2,18),(22,17),(27+broad,20),(28+broad,25),
           (25,26),(25,29),(14,29),(shoulder,26),(shoulder-1,22)],ink)
    shape([(shoulder+2,19),(22,18),(26+broad,21),(27+broad,24),
           (24,25),(24,28),(14,28),(shoulder+1,25),(shoulder,22)],coat)
    rect(shoulder+2,21,2,5,light)
    if variant == 2:  # Layer each outfit over the torso, below the hands and props.
        if role == 0:  # Double-breasted café blazer.
            stroke([(15,19),(20,22),(18,28)],light)
            for y in (23,26):
                for x in (16,22): rect(x,y,2,1,accent)
        elif role == 1:  # Sailor collar and scarf tails.
            shape([(13,19),(25,19),(20,24)],cream)
            stroke([(14,20),(20,23),(24,20)],accent); rect(19,24,2,4,accent)
        elif role == 2:  # Canvas apron with a paintbrush in the bib pocket.
            rect(15,19,2,6,accent); rect(22,19,2,6,accent); rect(14,23,12,6,accent)
            rect(17,24,5,3,light); rect(20,21,1,4,cream)
        elif role == 3:  # Quilted gilet with a contrasting zip.
            for y in (21,24,27): rect(14,y,11,1,light)
            rect(19,19,2,10,ink); rect(20,22,1,2,accent)
        elif role == 4:  # Indigo chore jacket, twin patch pockets.
            rect(18,19,3,9,light)
            for x in (13,22): rect(x,22,4,4,light); rect(x,23,4,1,coat)
        elif role == 5:  # Wide diagonal stripe on a cycling jersey.
            shape([(11,21),(13,19),(27,24),(26,27)],cream)
            stroke([(13,21),(25,25)],accent)
        elif role == 6:  # Camera hanging from a woven neck strap.
            stroke([(14,19),(18,25),(24,19)],cream)
            rect(14,24,10,6,ink); rect(15,24,3,1,light); oval(17,24,6,6,accent,ink)
        else:  # Cable-knit cardigan with a bow tie.
            rect(18,19,4,9,cream); stroke([(15,19),(19,26),(24,19)],light)
            rect(17,20,2,2,accent); rect(21,20,2,2,accent); rect(19,21,2,1,ink)
    elif role==0:  # structured jacket, lapels and pocket square
        shape([(16,19),(23,19),(20,25)],cream)
        shape([(19,20),(21,20),(20,24)],accent)
        stroke([(15,19),(16,22),(18,22),(17,24),(20,26)],light)
        rect(22,23,3,1,cream); rect(20,26,1,1,accent)
    elif role==1:  # waistcoat over a shirt and a long lanyard
        rect(shoulder,21,3,5,cream); rect(24,21,3,4,cream)
        stroke([(16,19),(19,24),(22,19)],accent); rect(18,24,4,3,cream); rect(19,25,2,1,accent)
    elif role==2:  # striped tee and ink-stained overalls
        for y in (20,23): rect(shoulder,y,4,1,cream)
        rect(15,19,2,6,light); rect(22,19,2,6,light); rect(16,23,7,5,light)
        rect(18,24,4,2,coat); rect(22,23,1,2,accent)
    elif role==3:  # oversized hoodie with a kangaroo pocket
        stroke([(14,19),(18,22),(22,21),(25,19)],light)
        rect(17,22,1,3,cream); rect(22,21,1,3,cream)
        rect(16,26,8,2,light); rect(14,28,11,1,coat)
    elif role==4:  # check overshirt over dark knit
        rect(18,19,4,10,accent)
        for y in (21,25):
            rect(12,y,6,1,light); rect(22,y,5,1,light)
        for x in (14,23): rect(x,20,1,8,light)
    elif role==5:  # zip track jacket and sleeve bands
        rect(14,20,11,2,accent); rect(19,20,1,8,cream)
        rect(shoulder,23,4,2,light); rect(23,27,3,1,accent)
    elif role==7:  # Knit vest, shirt cuffs and a pencil in the pocket.
        shape([(14,19),(23,19),(19,23)],cream)
        stroke([(15,20),(19,24),(23,20)],accent)
        rect(shoulder,22,3,4,cream); rect(22,24,3,2,light); rect(24,22,1,3,accent)
    else:  # neckerchief and cross-body messenger bag
        shape([(15,19),(24,18),(20,23)],accent)
        stroke([(24,20),(14,29)],ink); stroke([(25,20),(15,29)],'#ce9c68')
        rect(10,26,7,5,sole); rect(10,26,7,2,'#d4a171')

    # Three-quarter face and asymmetrical stepped contours for each haircut.
    shape([(13,6),(16,4),(23,4),(27,7),(28,12),(27,16),(24,19),(17,19),(12,15),(11,10)],ink)
    shape([(14,7),(20,5),(25,6),(27,9),(27,15),(24,18),(18,18),(14,15)],shade)
    shape([(15,8),(21,6),(25,7),(26,9),(26,15),(23,17),(19,17),(15,14)],skin)
    oval(12,11,4,4,skin); rect(22,16,2,1,shade)
    eye=1 if frame==3 and pose in ('idle','reading') else 2
    rect(19,12,2,eye,ink); rect(25,12,1,eye,ink); rect(23,14,1,1,shade)
    if variant == 2:
        if role == 0:  # Silver swept-back wave and cropped sides.
            shape([(10,13),(9,8),(12,5),(10,4),(16,1),(23,2),(28,5),(26,8),(19,8),(14,12),(14,15)],hair)
            stroke([(11,7),(16,3),(22,3),(26,5)],shine); rect(12,10,2,4,shine)
        elif role == 1:  # Blunt bob, gold barrette.
            shape([(9,16),(10,7),(13,3),(22,2),(27,6),(28,10),(24,10),(23,8),(22,10),(16,10),(16,17),(11,19)],hair)
            stroke([(11,13),(12,7),(15,5)],shine); rect(12,9,5,2,accent)
        elif role == 2:
            shape([(10,13),(10,7),(14,3),(21,2),(26,6),(27,9),(23,8),(17,9),(14,14)],hair)
            shape([(10,9),(13,5),(19,4),(24,5),(25,7),(18,6),(13,9),(11,12)],accent)
            rect(8,8,4,2,cream); rect(7,6,2,3,accent)
        elif role == 3:  # Ribbed ochre watch cap with a folded brim.
            oval(10,2,16,14,accent,ink)
            for x in (14,18,22): rect(x,5,1,5,light)
            rect(9,9,19,4,ink); rect(10,10,17,2,accent); rect(21,10,3,2,cream)
        elif role == 4:
            shape([(10,12),(11,7),(14,4),(22,3),(27,6),(26,8),(21,7),(17,9),(14,13)],hair)
            stroke([(12,8),(17,5),(22,5)],shine); rect(15,15,1,2,cream)
        elif role == 5:  # Short hair under a forward cycling cap.
            oval(10,3,17,11,hair); oval(10,2,17,10,coat,ink)
            shape([(10,8),(24,7),(30,8),(32,10),(25,11),(23,9),(11,11)],accent)
            stroke([(16,4),(20,3),(24,5)],cream)
        elif role == 6:  # Wide sunhat and its ribbon.
            oval(11,3,15,9,accent,ink); rect(12,8,13,2,cream)
            shape([(6,11),(10,9),(25,8),(31,9),(33,11),(29,12),(17,11),(8,13)],ink)
            stroke([(8,11),(14,10),(25,9),(30,10)],accent); rect(11,12,3,4,hair)
        else:  # Soft curls and a wire moustache.
            for x,y in ((10,7),(11,4),(15,2),(20,3),(23,5)):
                oval(x,y,6,6,hair); rect(x+2,y+1,2,1,shine)
            stroke([(19,16),(22,15),(23,16),(25,15),(27,16)],hair)
    elif role==0:
        shape([(11,14),(10,8),(12,5),(18,2),(25,3),(28,5),(25,8),(19,8),(16,10),(14,14)],hair)
        shape([(12,8),(14,5),(19,3),(25,4),(22,6),(17,6)],shine)
        rect(12,10,2,4,shine); rect(19,11,3,1,hair)
    elif role==1:
        shape([(11,12),(12,7),(14,4),(22,3),(26,5),(27,8),(22,7),(20,9),(16,10),(15,14)],hair)
        stroke([(14,7),(19,5),(23,5)],shine); rect(14,15,2,2,accent)
    elif role==2:
        shape([(11,17),(10,8),(14,5),(24,5),(27,7),(28,11),(25,10),(22,8),(21,10),(16,10),(16,18)],hair)
        rect(12,11,2,6,shine)
        shape([(8,7),(10,4),(16,2),(22,2),(26,4),(27,6),(23,7),(14,8)],ink)
        shape([(9,6),(12,4),(17,3),(22,3),(25,5),(21,6),(13,7)],accent)
        rect(18,1,2,2,ink); rect(15,4,4,1,cream)
    elif role==3:
        for x,y,w in [(10,8,6),(11,5,7),(15,3,7),(20,4,7),(24,6,5),(13,8,5)]:
            oval(x,y,w,6,hair); rect(x+2,y,2,1,shine)
        stroke([(11,12),(11,8),(14,4),(20,3),(24,5)],ink)
        oval(9,10,7,8,ink); rect(10,12,4,4,accent); rect(11,12,1,3,cream)
    elif role==4:
        shape([(10,12),(11,6),(14,5),(13,3),(19,4),(22,2),(26,4),(28,7),(25,8),(20,7),(16,10),(14,13)],hair)
        stroke([(15,6),(18,5),(22,5)],shine)
        shape([(15,14),(18,16),(21,16),(22,15),(25,15),(26,14),(26,17),(23,19),(18,18)],hair)
        rect(22,16,2,1,skin)
    elif role==5:
        shape([(11,13),(11,8),(14,4),(22,4),(26,7),(26,9),(18,9),(15,14)],hair)
        rect(11,7,14,2,accent); rect(22,8,8,2,accent); rect(24,9,5,1,ink)
        for x in (17,24):
            t.pen.rectangle((x,11+dy,x+4,14+dy),outline=ink)
        rect(22,12,2,1,ink)
    elif role==7:
        shape([(11,14),(10,8),(14,4),(21,3),(26,5),(27,7),(23,7),(21,6),(17,9),(14,10),(14,14)],hair)
        stroke([(13,7),(18,5),(22,5)],shine)
        oval(16,10,7,6,accent,ink); oval(23,10,6,6,accent,ink)
        rect(18,12,3,2,skin); rect(25,12,2,2,skin); rect(22,12,2,1,ink)
    else:
        shape([(11,14),(11,8),(14,5),(20,3),(25,4),(28,7),(25,8),(22,7),(19,10),(15,11),(14,15)],hair)
        stroke([(13,8),(17,5),(22,5)],shine); rect(13,9,4,1,accent); rect(14,15,2,2,cream)

    if pose == 'coffee':
        # Lift a ceramic espresso cup to the mouth and lower it back to the saucer.
        y = [23, 20, 17, 21][frame]
        rect(23, y+2, 6, 3, light)
        rect(26, y+1, 3, 3, skin)
        oval(32, y, 4, 4, cream, ink)
        rect(28, y-1, 6, 5, ink)
        rect(29, y, 4, 3, cream)
        rect(29, y-1, 4, 1, '#795841')
        rect(16, 25, 8, 1, cream)
    elif pose == 'desk':
        # Role-specific desktop props share the seated silhouette and hand frames.
        x = tap
        if role in (3, 4):  # Browser preview or terminal.
            rect(23, 17, 13, 10, ink)
            rect(24, 18, 11, 7, '#88bcca' if role == 3 else '#36565a')
            rect(25, 19, 6+x, 1, cream)
            rect(25, 21, 3+x, 1, accent)
            rect(18, 27, 17, 2, sole)
        elif role == 7:  # Ledger and calculator.
            rect(15, 23, 14, 6, cream)
            for row in (24, 26): rect(17, row, 9, 1, shade)
            rect(28, 21, 7, 9, ink)
            rect(29, 22, 5, 2, '#97c4a9')
            for key in (29, 32): rect(key, 26, 2, 2, light)
        else:  # Planning board, requirement cards, sketchpad, QA list or chart.
            rect(19, 19, 15, 11, ink)
            rect(20, 20, 13, 9, cream)
            if role == 6:
                for col, height in enumerate((3, 5, 4, 6+x)):
                    rect(21+col*3, 28-height, 2, height, accent)
            elif role == 2:
                stroke([(21, 26), (25, 22), (29, 25), (31, 23)], coat)
                stroke([(30-x, 24), (34-x, 19)], ink)
            elif role == 5:
                for row in (21, 24, 27):
                    rect(21, row, 2, 1, '#537953')
                    rect(25, row, 5, 1, shade)
            else:
                for col in (21, 25, 29): rect(col, 21, 3, 3, accent)
                rect(21+x, 26, 6, 1, coat)
        rect(14, 23, 6, 3, coat)
        rect(19+x, 24+beat, 4, 2, skin)
    elif pose=='typing':
        rect(20,25,14,3,ink); rect(21,25,12,1,light)
        # Both hands work the keys, alternating so the loop never freezes.
        rect(14,22+tap,6,3,coat); rect(19,22+tap,4,2,skin)
        rect(26,23+alt,4,2,skin)
        rect(22+tap,25,2,1,cream); rect(29+alt,25,2,1,light)
    elif pose=='reading':
        rect(17,21,8,7,ink); rect(25,20,7,8,ink)
        rect(18,21,6,5,cream); rect(25,20+beat,6,6,'#e7cca1')
        rect(19,23,4,1,shade); rect(16,24,3,2,skin); rect(30,23+alt,3,3,skin)
        # The facing page flips while the hand follows it.
        rect(26,22+beat,4,1,shade); rect(29-alt//2,20,2,2,cream)
    elif pose=='asking':
        rect(26,15+beat,3,8,coat); rect(27,12+beat,3,6,skin)
        rect(28,9+beat,2,5,skin)
    elif pose=='handoff':
        rect(23,21,6,3,light); rect(27,20+beat,5,3,skin)
        rect(29,15+beat,7,7,ink); rect(30,16+beat,5,5,cream); rect(31,17+beat,3,1,accent)
    elif pose=='thinking':
        rect(21,21,6,3,coat); rect(24,17+beat,3,5,skin)
    else:
        swing = beat if pose=='walk' else 0
        rect(shoulder+1,25+swing,3,3,skin); rect(25+broad,24-swing,3,3,skin)
    return t.im


def characters():
    rows=len(POSES)*len(WARDROBE[0])
    sheet=Tile(FRAME*4*len(WARDROBE),FRAME*rows)
    for role,variants in enumerate(WARDROBE):
        for variant in range(len(variants)):
            for n,pose in enumerate(POSES):
                row=variant*len(POSES)+n
                for frame in range(4):
                    sheet.im.alpha_composite(character(role,variant,pose,frame),(FRAME*(role*4+frame),FRAME*row))
    sheet.save("characters-v2.png")


if __name__ == "__main__":
    room()
    desks()
    characters()
