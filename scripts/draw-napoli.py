"""Original Naples office tiles. Rebuild with Python and Pillow; no external art."""
from pathlib import Path
from random import Random
from math import sin, tau
import json
from PIL import Image, ImageChops, ImageDraw

ART = Path(__file__).resolve().parents[1] / 'src/art'
layout = json.loads((ART/'napoli-layout.json').read_text())
W,H = layout['size']
ox,oy = layout['origin']
im = Image.new('RGB',(W,H),'#c5e5f1')
d = ImageDraw.Draw(im)
rng = Random(36)
ink = '#4c4741'
wood = ('#dfae75','#bc815a','#966848')
honey = ('#f2c890','#ce9866','#a57551')
cream = ('#fff0c9','#e6cb9f','#c1a482')
sea = ('#88bfb5','#599c99','#3e797e')
blue = ('#83b9c5','#548aa4','#456f8c')
iron = ('#b2beb5','#88958c','#677a76')
brick = ('#e3aa80','#c88c69','#aa745c')

def p(x,y,z=0):
    return (round(ox+2*(x-y)),round(oy+x+y-z))
def poly(pts,c,edge=None):
    d.polygon([p(*a) for a in pts],fill=c,outline=edge)
def line(pts,c,width=1):
    d.line([p(*a) for a in pts],fill=c,width=width)
def top(x,y,w,h,z,c,edge=None):
    poly([(x,y,z),(x+w,y,z),(x+w,y+h,z),(x,y+h,z)],c,edge)
def box(x,y,w,b,z,h,colors,edge=ink):
    a,v=x+w,y+b
    poly([(x,v,z),(a,v,z),(a,v,z+h),(x,v,z+h)],colors[1],edge)
    poly([(a,y,z),(a,v,z),(a,v,z+h),(a,y,z+h)],colors[2],edge)
    top(x,y,w,b,z+h,colors[0],edge)
def wy(x,y,w,z,h,c):
    poly([(x,y,z),(x+w,y,z),(x+w,y,z+h),(x,y,z+h)],c)
def wx(x,y,w,z,h,c):
    poly([(x,y,z),(x,y+w,z),(x,y+w,z+h),(x,y,z+h)],c)
def ell(x,y,z,rx,ry,c,edge=None):
    a,b=p(x,y,z);d.ellipse((a-rx,b-ry,a+rx,b+ry),fill=c,outline=edge)
def cyl(x,y,z,r,h,colors):
    a,b=p(x,y,z);q=max(1,r//3)
    d.rectangle((a-r,b-h,a+r,b),fill=colors[1],outline=ink)
    ell(x,y,z,r,q,colors[1],ink)
    d.rectangle((a-r+1,b-h+1,a+r-1,b),fill=colors[1])
    d.line((a+r-1,b-h+1,a+r-1,b),fill=colors[2])
    ell(x,y,z+h,r,q,colors[0],ink)
def sign(x,y,text,col):
    # Tiny hand-drawn capitals fit the three-pixel-wide labels in the scene.
    glyph={'N':['101','111','111','111','101'],'A':['010','101','111','101','101'],
           'P':['110','101','110','100','100'],'O':['010','101','101','101','010'],
           'L':['100','100','100','100','111'],'I':['111','010','010','010','111']}
    for i,ch in enumerate(text):
        for j,row in enumerate(glyph[ch]):
            for k,on in enumerate(row):
                if on=='1': d.point((x+i*4+k,y+j),fill=col)

# A seamless pixel sea. Long swells carry shorter, broken bands of reflected light.
def draw_water():
    water_rng = Random(57)
    for row in range(16):
        level = round(row * H / 16) + water_rng.randint(-2, 2)
        phase = water_rng.uniform(0, tau)
        def crest(x):
            angle = tau * x / W
            return level + round(3 * sin(3 * angle + phase) + 2 * sin(5 * angle - phase))

        for x in range(W):
            thickness = round(2 + 2 * sin(tau * 4 * x / W + phase))
            for offset in range(thickness):
                d.point((x, (crest(x) + offset) % H), fill='#b8ddec')

        x = water_rng.randrange(32)
        while x < W:
            span = water_rng.randint(16, 41)
            for dx in range(span):
                px = (x + dx) % W
                py = crest(px) - 1
                d.point((px, py % H), fill='#daeff6')
                if span // 3 < dx < span * 2 // 3:
                    d.point((px, (py - 1) % H), fill='#e2f3f8')
            x += span + water_rng.randint(21, 76)
    im.save(ART/'napoli-water.png', optimize=True)

draw_water()
# Keep the office foreground transparent outside the artwork. The viewport draws the
# separate wave tile beneath it so that workspace colors do not affect the office.
water = im.copy()
length, depth = layout['extent']
top(4,4,length,depth,-9,'#9cbfcb')
box(-1,-1,length+2,depth+2,-7,8,('#fce2b3','#ae8568','#8b715f'))
top(0,0,length,depth,1,'#ebdbbb')

# One continuous tiled passage runs from the entry to the far window.
for x in range(0,length,6):
    for y in range(44,64,5):
        w=min(6,length-x)
        top(x,y,w,5,1,'#f4ebce','#c5be9f')
        if (x//6+y//5)%2:
            poly([(x+w/2,y+.5,1),(x+w-.6,y+2.5,1),(x+w/2,y+4.5,1),(x+.6,y+2.5,1)],'#82a5a8')
for y in (44,63):
    top(0,y,length,1,1,'#71949a')

# Material and board direction change at each threshold.
surfaces={
    'studio': ('#e8b58f','#eec3a0','#d6a584'),
    'meeting': ('#d7b48f','#e1c19b','#ba9b80'),
    'engineering': ('#b7c8bb','#c2d0c2','#a7b8ad'),
    'operations': ('#ddc49e','#e8cda7','#ccb38f'),
    'pantry': ('#d0b988','#ece0b8','#acaa88')
}
for key,zone in layout['zones'].items():
    x,y,w,b=zone['bounds']
    c1,c2,seam=surfaces[key]
    top(x,y,w,b,1,seam)
    for j in range(0,b,5):
        step=6 if key=='pantry' else 14
        offset=0 if key=='pantry' or j%2==0 else step//2
        for i in range(-offset,w,step):
            left=max(i,0);right=min(w,i+step)
            top(x+left,y+j,right-left,min(5,b-j),1.2,
                c1 if (i//step+j//5)%2==0 else c2,seam)

# Plaster shell and a pale limestone cornice along the two exterior walls.
box(-2,-2,2,depth+3,1,42,('#fce3b4','#d4aa7c','#edc896'))
box(0,-2,length,2,1,42,('#fff0c2','#f3d5a4','#c0a07b'))
for z in [4,39,43]:
    line([(0,depth,z),(0,0,z),(length,0,z)],'#af8c67' if z==4 else '#fff0c6',2)
for y in (5,35,65,93,112): wx(.2,y,1.2,5,32,'#dfb98a')
for x in (13,47,79,102,142): wy(x,.2,1.1,5,32,'#e8c99b')

def bay_window(x,w):
    # Draw a tiny original bay panorama into the plane of the right-hand wall.
    ww,hh=2*w,28
    pane=Image.new('RGB',(ww,hh),'#a8dfe2');g=ImageDraw.Draw(pane)
    g.rectangle((0,15,ww,hh),fill='#4b9fb1')
    g.ellipse((ww-10,2,ww-5,7), fill='#ffe4a1')
    g.line((2,5,10,5),fill='#e4f0dc')
    g.polygon([(0,15),(ww*.16,13),(ww*.32,12),(ww*.48,3),(ww*.58,7),(ww*.65,5),
               (ww*.79,13),(ww,15)],fill='#7e8997')
    g.polygon([(ww*.25,14),(ww*.48,4),(ww*.57,10),(ww*.46,10)],fill='#aeaaa5')
    for i in range(0,ww,6):
        g.line((i,17+i%4,i+3,17+i%4),fill='#b4ddd6')
    for i in range(0,ww//3,4):
        v=17+i%3;g.rectangle((i,v,i+3,v+4),fill=['#f2c78d','#e1a083','#ebd5ad'][i%3])
        g.line((i,v,i+3,v),fill='#b67b64')
    g.polygon([(ww-11,18),(ww-11,13),(ww-14,18)],fill='#fff0ca')
    g.line((ww-15,19,ww-9,19),fill='#795f51')
    wy(x-.8,.3,w+1.6,11,31,'#ad9477')
    for u in range(ww):
        for v in range(hh):
            px,py=p(x+u/2,.7,41-v);d.point((px,py),fill=pane.getpixel((u,v)))
    for u in [0,w/2,w]:
        wy(x+u,.8,.8,12,29,'#fff0ce')
    wy(x,.8,w,28,1.3,'#f4e4be')
    for sx in (x-4,x+w+1):
        wy(sx,.8,3,13,27,'#3e8095')
        for k in range(15,39,3): wy(sx,1,3,k,1,'#79b4bd')
    box(x-1,0,w+2,2,10,2,cream)
bay_window(44,25);bay_window(125,25)
# Canvas sunshades project over the casements, with alternating linen stripes.
for x in (44,125):
    for i in range(0,25,3):
        end=min(25,i+3)
        c='#f9e9b8' if (i//3)%2 else '#5b9eaa'
        poly([(x+i,0,42),(x+end,0,42),(x+end,3.4,39),(x+i,3.4,39)],c)
        wy(x+i,3.5,end-i,37.5,1.5,c)
    box(x+1,1,20,2.5,9,2,brick)
    for i in range(1,18,2):
        ell(x+i+1,2.7,12,2,2,'#65936c')
        ell(x+i+1,2.8,14,1,1,'#c56b5e' if i%3 else '#f8ba86')
# Small brass clock and a blue-framed print of the bay.
a,b=p(88,.4,30)
d.ellipse((a-6,b-7,a+6,b+7), fill='#c48651',outline=ink)
d.ellipse((a-4,b-5,a+4,b+5), fill='#fff0bc')
d.line([(a,b-3),(a,b),(a+2,b+1)],fill=ink)
wy(96,.3,12,17,15,'#57859a');wy(97,.4,10,18,13,'#f4dba8')
wy(98,.6,8,20,4,'#80baba')
line([(98,.8,24),(101,.8,27),(103,.8,25),(105,.8,24)],'#8e9698')
# Blue ceramic address plaque and decorative brass sun on the doorway.
def door(y):
    wx(.3,y,12,2,32,'#ab8667')
    wx(.6,y+1,10,3,29,'#548d9b')
    wx(.8,y+2,8,16,11,'#a6d1ce')
    wx(.9,y+5.6,.8,15,13,'#f0dbb7')
    wx(.9,y+2,8,20,1,'#e2d0aa')
    wx(.8,y+2,8,5,7,'#427787');ell(1,y+2,14,1,1,'#eac979')
    box(0,y,2,12,1,1,cream)
door(48)
def shelf(y):
    box(1,y,5,19,1,26,wood)
    wx(6.2,y+1,17,4,20,'#705b4c')
    for z in [5,15]:
        for i in range(2,17,2):
            h=5+(i%3)
            wx(6.4,y+i,1.4,z,h,['#739593','#d09b65','#aa7467','#7c91a2'][i//2%4])
            wx(6.5,y+i,1.4,z+1,1,'#ecd5a5')
        box(5.7,y,.9,19,z-1,1,wood)
shelf(7);shelf(84)
# Storage boxes and bound dossiers give the top shelves a varied silhouette.
for y in (10,16,90):
    box(1.5,y,3.5,4,27,3.5,cream)
    wx(5.2,y+1,2,28,1,'#9b8164')
# Map of the coastline pinned by the planning desk.
wx(.5,79,13,14,20,'#8e7156');wx(.8,80,11,15,18,'#f4dbac')
line([(1,80,29),(1,82,27),(1,84,27),(1,86,22),(1,89,23)],'#6d9b9d',2)
for v in (81,89):wx(1,v,1,30,1,'#bd7357')

# Perspective-aware prop builders. Back-to-front sorting preserves overlaps.
objects=[]
def place(key,fn,*args):objects.append((key,fn,args))
def plant(x,y,z=1,lemon=False):
    cyl(x,y,z,5,6,brick);cyl(x,y,z+5,6,2,brick)
    a,b=p(x,y,z+7);d.line((a,b,a,b-12),fill='#88674d',width=2)
    for dx,dy,r in [(-4,-11,5),(3,-14,5),(-1,-18,4),(6,-9,4),(-6,-6,4)]:
        d.ellipse((a+dx-r,b+dy-r,a+dx+r,b+dy+r),fill='#527d61',outline='#4b6d5b')
        d.line((a+dx-2,b+dy-2,a+dx+1,b+dy-2),fill='#8faa72',width=2)
    if lemon:
        for dx,dy in [(-5,-10),(3,-14),(5,-6),(-1,-19)]:
            d.rectangle((a+dx,b+dy,a+dx+2,b+dy+2),fill='#f9d368')
            d.point((a+dx,b+dy),fill='#ffed9f')

def books(x,y,z,n=3):
    for i in range(n):
        c=['#8bb4ac','#c17f6d','#e8d6a5'][i%3]
        box(x+.25*i,y,3.5,5,z+i*1.5,1.4,(c,'#ddcda7','#aa9376'))

def screen(x,y,z,w=7):
    box(x+1.5,y+1,3,2,z,1,iron);box(x+2,y,1.5,1.5,z+1,2,iron)
    box(x,y,w,1.8,z+3,8,cream);wy(x+.8,y+2,w-1.6,z+4,6,'#39666c')
    for i in range(2):wy(x+1.4,y+2.1,w-3-i,z+5+i*2,.7,'#9fd3b9')
    top(x+1,y+4,w-1,2,11.2,'#9faea1',ink)

def lamp(x,y,z):
    cyl(x,y,z,3,1,wood);cyl(x,y,z+1,1,7,wood)
    a,b=p(x,y,z+8)
    d.polygon([(a-5,b),(a-3,b-4),(a+2,b-4),(a+5,b)],fill='#70a699',outline=ink)
    d.line((a-3,b,a+3,b),fill='#ffe3a1')

def chair(x,y):
    for dx,dy in [(1,1),(1,-2),(-2,1)]:
        line([(x+dx,y+dy,1),(x+dx,y+dy,6)],'#79674f',2)
    box(x-2,y-2,5,5,6,2,sea)
    box(x+2,y-2,1,5,8,6,sea)
    line([(x+3,y-2,12),(x+3,y+3,12)],'#b9d7bb')

def desk(station,a):
    x,y,w,b=a

    for dx,dy in [(1,1),(w-2,1),(1,b-2),(w-2,b-2)]:
        box(x+dx,y+dy,1.3,1.3,2,8,wood)
    box(x+1,y+1,5,b-1,2,7,wood)
    wy(x+1.6,y+b,3.6,4.8,.5,'#a37350')
    wy(x+2,y+b+.1,2,6.5,.7,'#e2bd7f')
    box(x,y,w,b,9,2,honey)
    for dx in (2,w-4):
        line([(x+dx,y+1,11),(x+dx+2,y+1,11)],'#d1a173')
    if station not in ('S4','S0'):
        cyl(x+w-2,y+2,11,2,3,blue)
        a,v=p(x+w-2,y+2,14)
        d.line((a,v,a-1,v-3),fill='#7c6250')
        d.point((a+1,v-2),fill='#c47558')
    line([(x+.8,y+b,10.7),(x+w-1,y+b,10.7)],'#ffe0a5')
    if station=='S0':
        for offset in (5,13,21):
            top(x+offset,y+2,3,2.6,11.2,'#fff0cf')
        top(x+3,y+3,10,5,11.2,'#7ba399',ink);books(x+4,y+3,12,2)
        lamp(x+w-4,y+3,11)
    elif station in ('S1','S3','S5'):
        screen(x+2,y+1.5,11)
        if station=='S3':screen(x+10,y+1.5,11,6)
        elif station=='S5':
            box(x+11,y+1.5,5,5,11,5,iron);box(x+11.5,y+2,4,3.4,16,.8,cream)
            wy(x+12,y+6.6,3,13,1,'#55645f')
        else:books(x+w-6,y+3,11)
    elif station=='S4':
        screen(x+1,y+1,11,7)
        box(x+w-4,y+1,3,4,11,7,iron)
        wy(x+w-3.5,y+5.1,2,14,1,'#557470')
    elif station=='S2':
        top(x+5,y+2,9,6,11.2,'#fff1cb','#927e61')
        line([(x+6,y+4,12),(x+8,y+3,12),(x+10,y+6,12),(x+13,y+5,12)],'#6d9899')
        lamp(x+4,y+2,11)
    elif station=='S7':
        screen(x+1,y+1,11,6)
        top(x+10,y+2,8,6,11.4,'#fff1ca',ink)
        for col in (12,15):line([(x+col,y+2,12),(x+col,y+8,12)],'#78a7a3')
        for row in (4,6):line([(x+10,y+row,12),(x+18,y+row,12)],'#c7ab82')
        box(x+7,y+5,2.6,3.4,11,1,sea)
    elif station=='S6':
        box(x+2,y+1,8,3,11,6,sea)
        for k in range(3):wy(x+3+2*k,y+4.2,1,14,1,'#e8c987')
        books(x+12,y+4,11,2)
    else:
        top(x+6,y+3,4,3,11.2,'#fff0c7');top(x+8,y+3,.8,.8,11.4,'#83a8b2')

for spot in layout['stations'].values():
    x,y,w,b=spot['desk']
    top(x+2,y+2,w+1,b+2,1.4,'#c6a180')

for key,spot in layout['stations'].items():
    x,y,w,b=spot['desk'];place(x+y+w+b,desk,key,spot['desk'])
    a,b=spot['foot'];place(a+b+2,chair,a,b)

# A moka pot and tiny demitasse cups sit on a sideboard, away from the workstations.
def coffee(x,y):
    box(x,y,12,5,1,10,blue);box(x-.3,y-.4,13,6,11,1.4,honey)
    a,b=p(x+3,y+2,12.5)
    d.polygon([(a-3,b),(a-2,b-4),(a-3,b-7),(a+2,b-7),(a+1,b-4),(a+2,b)],fill='#bac4b8',outline=ink)
    d.line([(a+2,b-6),(a+4,b-6),(a+4,b-3),(a+2,b-3)],fill=ink);d.point((a,b-8),fill=ink)
    for dx in (7,10):cyl(x+dx,y+3,12.5,2,2,cream)
place(220,coffee,135,73)
def luggage(x,y):
    box(x,y,7,5,1,5,wood)
    for dx in (1,5):
        top(x+dx,y,1,5,6,'#ece1ac');wy(x+dx,y+5,1,1,5,'#ba9e69')
    box(x+2,y+1.4,3,2,6,1.4,cream)
place(196,luggage,85,102)
# Blue ceramic umbrella stand and rolled maps at the door.
def rolls(x,y):
    cyl(x,y,1,3,6,blue)
    for k in (-1,1):
        a,b=p(x+k*.4,y,7);d.line((a,b,a+k,b-7),fill='#ad875b',width=2);d.point((a+k,b-7),fill='#ead7a2')
place(64,rolls,3,61)
for x,y,fruit in [(7,37,True),(151,6,True),(7,115,False),(152,114,True)]:place(x+y+2,plant,x,y,1,fruit)
# Original mail cabinet and blue ceramic workshop plaque near the entrance.
def cabinet(x,y):
    box(x,y,8,4,1,12,sea)
    for z in [3,7,11]:wy(x+1,y+4.1,6,z,1,'#bad0b4')
    books(x+2,y+1,13,2)
place(107,cabinet,6,98)
def skill_cabinet(x,y):
    box(x,y,8,5,1,14,blue)
    box(x-.4,y-.4,9,6,15,1,honey)
    for z in (4,9):
        wy(x+1,y+5.1,6,z,4,'#3c6067')
        for i,color in enumerate(('#f5d184','#c68965','#9db5a6')):
            wy(x+1.4+i*1.7,y+5.2,1.25,z+.5,3,color)
    books(x+1,y+1,16,2)
sx,sy=layout['skillLibrary']['cabinet']
place(sx+sy+5,skill_cabinet,sx,sy)
# Low cutaway partitions keep desks visible. Doorways open onto the tiled passage.
def partition(x,y,span,axis,glazed=False):
    def at(t,z):
        return (x+t if axis=='x' else x,y if axis=='x' else y+t,z)
    dims=(span,1) if axis=='x' else (1,span)
    box(x,y,*dims,1,6,('#edddbd','#c0a38a','#a88f77'))
    box(x,y,*dims,7,1.2,wood)
    if glazed:
        pane = [p(*at(t,z)) for t,z in [(0,8),(span,8),(span,19),(0,19)]]
        ImageDraw.Draw(im,'RGBA').polygon(pane,fill=(174,219,216,96))
        for t in list(range(0,span,10))+[span]:
            px,py,_=at(t,0)
            box(px,py,.8,.8,8,12,sea)
        line([at(0,20),at(span,20)],'#466e70',2)
        line([at(0,19),at(span,19)],'#b9d4c8')
        for t in range(4,span-4,10):
            line([at(t,10),at(t+3,15)],'#e8efdb')

def divide(x,y,span,axis,glass=False):
    place(x+y+span,partition,x,y,span,axis,glass)

divide(80,0,44,'y',True)
divide(0,44,40,'x',True)
divide(61,44,31,'x')
divide(105,44,49,'x',True)
divide(1,63,55,'x')
divide(78,63,33,'x',True)
divide(84,64,54,'y',True)
divide(126,64,29,'y')
divide(126,106,12,'y')
# Shared workbench joins the engineering monitors into a single desk bank.
place(119,box,32,69,6,10,9,2,honey)
# Sprint planning board on the studio wall and task charts in the meeting room.
def board(x,w,cards):
    wy(x,.4,w,14,21,'#986f54')
    wy(x+.8,.6,w-1.6,15,19,'#f4e7c7')
    if cards:
        for i in range(5):
            for j in range(2):
                col=['#c98069','#dbb469','#81aaa1','#90a6b4'][(i+j)%4]
                wy(x+2+i*4,.8,2.9,19+j*5+(i%2),3.2,col)
    else:
        for i in range(3):
            wy(x+2,.8,2,19+i*4,1,'#71958b')
            wy(x+5,.8,6+i*2,19+i*4,1.5,['#91aaa3','#c19377','#d5ae67'][i])
board(12,23,True);board(99,21,False)

def bench(x,y):
    for dx in (1,12):box(x+dx,y,1.5,5,1,3,wood)
    box(x,y,15,6,4,3,sea)
    box(x,y,15,1.5,7,6,sea)
    for dx in (1,8):box(x+dx,y+1.6,6,4,7,.8,('#a8c8b7','#84ada4','#67938c'))
    box(x+.5,y+1,1.5,4.5,7,3,wood)

def rack(x,y):
    box(x,y,7,5,1,16,iron)
    for z in (3,6,9,12):
        wy(x+.8,y+5.1,5.4,z,2.2,'#4e6566')
        wy(x+1,y+5.2,1,z+.4,.8,'#b5d39f')
        wy(x+3,y+5.2,2,z+.4,.8,'#92aaa1')

def dashboard(x,y):
    box(x+2,y,1.4,2,1,9,wood)
    box(x+12,y,1.4,2,1,9,wood)
    box(x,y,16,1,9,11,blue)
    wy(x+1,y+1.1,14,10,9,'#e7e7c8')
    for k,h in enumerate((2,4,3,6,7)):
        wy(x+2+2.4*k,y+1.2,1.7,11,h,'#599687' if k<3 else '#cd9567')

place(119,chair,108,8);place(135,chair,124,8);place(156,chair,134,19)
place(157,bench,135,8)
place(124,rack,9,103);place(132,rack,17,103)
place(164,dashboard,91,66)
place(241,bench,135,91)
place(246,box,136,99,8,5,1,4,honey)
place(246,books,138,99,5,2)
for _,fn,args in sorted(objects,key=lambda item:item[0]):fn(*args)
# A blue-and-cream tiled nameplate set into the right edge of the plinth.
px,py=p(84,depth,-2)
d.rounded_rectangle((px-15,py-4,px+15,py+4),radius=2,fill='#426f86',outline='#e6d4ac')
sign(px-11,py-2,'NAPOLI','#ffedba')
# Keep every foreground pixel exactly as painted, including the RGB-blended
# glass, then remove only pixels untouched since the wave tile was drawn.
red, green, blue = ImageChops.difference(im, water).split()
foreground = im.convert('RGBA')
foreground.putalpha(ImageChops.lighter(ImageChops.lighter(red, green), blue).point(lambda v: 255 if v else 0))
foreground.save(ART/'napoli-office.png', optimize=True)

# Separate wide city illustration: fine outlines and broad, flat colour fields.
# The pixel room and the painted header are rendered at independent resolutions.
sky=Image.new('RGB',(880,175),'#faecd2')
g=ImageDraw.Draw(sky)
g.ellipse((636,12,686,62),fill='#f4bb8e')
g.polygon([(30,115),(130,102),(205,106),(314,83),(401,94),(491,77),(564,82),(618,69),(727,86),(880,67),(880,175),(0,175)],fill='#e2d7c4')
ridge=[(119,115),(225,105),(305,100),(350,88),(404,81),(448,54),(465,48),(481,58),(496,55),(523,76),(552,84),(604,93),(647,103),(740,113)]
g.polygon(ridge+[(758,124),(116,124)],fill='#afbac2')
g.line(ridge,fill='#8c9da7',width=2)
g.polygon([(365,94),(407,84),(448,55),(465,50),(453,69),(426,77),(412,91)],fill='#d1c7c0')
g.polygon([(452,74),(477,61),(493,58),(518,79),(504,76),(487,70)],fill='#c4b8b5')
g.polygon([(0,124),(242,115),(422,114),(605,110),(880,119),(880,175),(0,175)],fill='#a7cdd0')
for i in range(30):
    x=rng.randrange(125,871);y=rng.randrange(124,172)
    g.line((x,y,x+rng.randrange(6,35),y),fill=rng.choice(['#d1e0d6','#8eb9c0']),width=2)
for k in range(15):
    x=55+k*12;y=116-k%3;h=7+(k*3)%11
    g.rectangle((x,y-h,x+11,y),fill=['#f1c9ab','#ebd9b6','#d9b7a7'][k%3])
    g.line((x-1,y-h,x+11,y-h),fill='#ba9181',width=2)
    for a in [2,7]:g.line((x+a,y-h+4,x+a,y-h+6),fill='#99a5a2',width=2)
# A pair of lateen sails and the quay.
for x,y,h in [(579,143,26),(350,148,19)]:
    g.polygon([(x,y-4),(x,y-h),(x-12,y-4)],fill='#fff3d8',outline='#8a9694')
    g.polygon([(x+2,y-h+6),(x+3,y-4),(x+10,y-4)],fill='#daa799')
    g.line((x,y-h-2,x,y),fill='#798b8c',width=1)
    g.polygon([(x-14,y-1),(x+14,y-1),(x+10,y+3),(x-10,y+3)],fill='#74969c')
for x,y in [(547,44),(571,38),(420,21)]:
    g.line([(x-5,y-2),(x-1,y),(x,y+2),(x+3,y-1),(x+7,y-2)],fill='#85959b',width=1)
# Foreground stucco façades with shutters and terracotta roofs.
for x,y,w,h,col in [(704,105,41,63,'#e5c3ac'),(739,99,43,76,'#f1d8ae'),(779,83,58,96,'#e9ba9d'),(833,71,50,105,'#efd9b3')]:
    g.rectangle((x,y,x+w,y+h), fill=col)
    g.polygon([(x-3,y),(x+5,y-8),(x+w-4,y-8),(x+w+2,y)],fill='#ba8b78')
    g.line((x-2,y+1,x+w+2,y+1),fill='#8f8175',width=2)
    for u in range(x+7,x+w-5,15):
        for v in range(y+9,min(167,y+h-10),19):
            g.rectangle((u-2,v,u+8,v+11),fill='#a7b2a5')
            g.rectangle((u+1,v+1,u+5,v+9),fill='#849c9c')
            g.line((u-2,v+12,u+9,v+12),fill='#c09f86',width=2)
# Feather only the paper margin where the title meets the illustration.
paper=Image.new('RGB',sky.size,'#faecd2')
mask=Image.new('L',sky.size)
m=ImageDraw.Draw(mask)
for x in range(sky.width):m.line((x,0,x,sky.height),fill=min(255,round(255*x/160)))
paper.paste(sky,(0,0),mask)
paper.save(ART/'napoli-bay.png',optimize=True)
