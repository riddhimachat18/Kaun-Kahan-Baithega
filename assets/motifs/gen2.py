import math, re
exec(open("gen.py").read().split("# ---------------------------------------------------------------- toran unit")[0])
GOLD="#d4a64a"
def f(x): return f"{x:.1f}"
# ---- bezier helpers
def cub(p0,p1,p2,p3,t):
    u=1-t
    return (u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0], u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1])
def drop_segs(cx,top,bot,w):
    # point-up teardrop with a round bottom: 2 cubics per side
    h=bot-top
    L=[((cx,top),(cx-w*0.35,top+h*0.25),(cx-w,top+h*0.5),(cx-w,top+h*0.72)),
       ((cx-w,top+h*0.72),(cx-w,top+h*0.92),(cx-w*0.55,bot),(cx,bot))]
    R=[((cx,bot),(cx+w*0.55,bot),(cx+w,top+h*0.92),(cx+w,top+h*0.72)),
       ((cx+w,top+h*0.72),(cx+w,top+h*0.5),(cx+w*0.35,top+h*0.25),(cx,top))]
    return L+R
def seg_path(segs):
    d=f"M{f(segs[0][0][0])} {f(segs[0][0][1])} "
    for s in segs: d+=f"C {f(s[1][0])} {f(s[1][1])} {f(s[2][0])} {f(s[2][1])} {f(s[3][0])} {f(s[3][1])} "
    return d+"Z"
def sample(segs,n):
    pts=[]
    for s in segs:
        for i in range(n): pts.append(cub(*s,i/n))
    return pts
def normal(pts,i,cx,cy):
    a=pts[i-1]; b=pts[(i+1)%len(pts)]
    tx,ty=b[0]-a[0],b[1]-a[1]; l=math.hypot(tx,ty) or 1
    nx,ny=ty/l,-tx/l
    # make it point outward (away from centre)
    if (pts[i][0]-cx)*nx+(pts[i][1]-cy)*ny<0: nx,ny=-nx,-ny
    return nx,ny

# ---- toran unit with round-bottom pendant
W,H=150,176
src=open("gen.py").read()
toran=src.split("# ---------------------------------------------------------------- toran unit (seamless repeat-x)")[1].split("# ---------------------------------------------------------------- mandala")[0]
toran=toran.replace("def pendant(cx,top):","def pendant_old(cx,top):")
pend='''
def pendant(cx,top):
    o=drop_segs(cx,top,top+54,19); i=drop_segs(cx,top+9,top+46,12)
    out=f'<path d="{seg_path(o)}" fill="#d9874a" stroke="{GOLD}" stroke-width="2"/>'
    out+=f'<path d="{seg_path(i)}" fill="#f2c38f" stroke="#9c5a24" stroke-width="1"/>'
    mid=drop_segs(cx,top+4.5,top+50,15.5)
    for (x,y) in sample(mid,5)[2:-1]:
        out+=bead(x,y,1.5,"#b8283a","#7a0e1a")
    out+=f'<circle cx="{f(cx)}" cy="{f(top+34)}" r="5" fill="#eef3f7" stroke="{GOLD}" stroke-width="1.4"/>'
    out+=f'<circle cx="{f(cx-1.5)}" cy="{f(top+32.5)}" r="1.6" fill="#ffffff"/>'
    out+=f'<circle cx="{f(cx)}" cy="{f(top+22)}" r="2.6" fill="#16807a" stroke="{GOLD}" stroke-width="0.8"/>'
    return out
'''
toran=toran.replace("c=W/2\nparts=[]",pend+"\nc=W/2\nparts=[]")
exec(toran)

# ---- denser mandala tile
_src=open("gen.py").read()
exec(_src.split("# ---------------------------------------------------------------- mandala (gold line art)")[1].split("T=240")[0])
T=240
tile=mandala(T/2,T/2,86)+"".join(mandala(x,y,42,True) for x,y in [(0,0),(T,0),(0,T),(T,T)])
open("bg-brocade.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {T} {T}" width="{T}" height="{T}">{tile}</svg>')

# ---- ornate paisley (kalka)
def paisley(stroke=GOLD):
    s=[]; st=f'fill="none" stroke="{stroke}" stroke-linecap="round" stroke-linejoin="round"'
    cx=110
    outer=drop_segs(cx,22,232,80)
    s.append(f'<path d="{seg_path(outer)}" {st} stroke-width="3"/>')
    # comb fringe hugging the outer outline
    pts=sample(outer,14)
    for i,(x,y) in enumerate(pts):
        if y<30: continue
        nx,ny=normal(pts,i,cx,150)
        L=10 if y<200 else 8
        ex,ey=x+nx*L,y+ny*L
        px,py=-ny,nx
        s.append(f'<path d="M{f(x)} {f(y)} Q{f((x+ex)/2+px*3.2)} {f((y+ey)/2+py*3.2)} {f(ex)} {f(ey)} Q{f((x+ex)/2-px*3.2)} {f((y+ey)/2-py*3.2)} {f(x)} {f(y)}" fill="{stroke}"/>')
    # finial at the tip
    s.append(f'<path d="M{cx} 22 C {cx-5} 12 {cx-2} 6 {cx} 0 C {cx+2} 6 {cx+5} 12 {cx} 22 Z" fill="{stroke}"/>')
    # rice-grain band between two drops
    band_o=drop_segs(cx,40,220,66); band_i=drop_segs(cx,58,206,52)
    s.append(f'<path d="{seg_path(band_o)}" {st} stroke-width="2"/>')
    s.append(f'<path d="{seg_path(band_i)}" {st} stroke-width="2"/>')
    mid=drop_segs(cx,49,213,59)
    mp=sample(mid,10)
    for i,(x,y) in enumerate(mp):
        if y<54: continue
        nx,ny=normal(mp,i,cx,150)
        ang=math.degrees(math.atan2(ny,nx))
        s.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="4.2" ry="1.8" transform="rotate({f(ang)} {f(x)} {f(y)})" fill="{stroke}"/>')
    # inner drop with fern and twin flowers
    inner=drop_segs(cx,86,196,36)
    s.append(f'<path d="{seg_path(inner)}" {st} stroke-width="1.8"/>')
    s.append(f'<path d="M{cx} 104 V186" {st} stroke-width="1.6"/>')
    for k in range(7):
        y=110+k*9; w=6+k*2.2
        s.append(f'<path d="M{cx} {y+6} Q {f(cx-w*0.6)} {y+2} {f(cx-w)} {y-4} M{cx} {y+6} Q {f(cx+w*0.6)} {y+2} {f(cx+w)} {y-4}" {st} stroke-width="1.3"/>')
    for x in (cx-16,cx+16):
        for i in range(6):
            a=2*math.pi*i/6
            px,py=x+math.cos(a)*4.5,176+math.sin(a)*4.5
            s.append(f'<ellipse cx="{f(px)}" cy="{f(py)}" rx="3" ry="1.8" transform="rotate({f(math.degrees(a))} {f(px)} {f(py)})" {st} stroke-width="1"/>')
        s.append(f'<circle cx="{x}" cy="176" r="1.6" fill="{stroke}"/>')
    # base: scroll leaves curling outwards and three flowers
    for sgn in (-1,1):
        x0=cx; 
        s.append(f'<path d="M{x0} 236 C {f(x0+sgn*30)} 238 {f(x0+sgn*56)} 250 {f(x0+sgn*64)} 274 C {f(x0+sgn*66)} 284 {f(x0+sgn*54)} 288 {f(x0+sgn*50)} 278" {st} stroke-width="2.2"/>')
        for k in range(5):
            t=0.2+k*0.16
            bx=x0+sgn*(30+k*8); by=240+k*7
            s.append(f'<path d="M{f(bx)} {f(by)} q {f(sgn*2)} -10 {f(sgn*10)} -14 q {f(-sgn*1)} 9 {f(-sgn*10)} 14 Z" fill="{stroke}"/>')
    for x,y,r in ((cx-28,262,8),(cx,256,10),(cx+28,262,8)):
        for i in range(8):
            a=2*math.pi*i/8
            px,py=x+math.cos(a)*r*0.8,y+math.sin(a)*r*0.8
            s.append(f'<ellipse cx="{f(px)}" cy="{f(py)}" rx="{f(r*0.55)}" ry="{f(r*0.3)}" transform="rotate({f(math.degrees(a))} {f(px)} {f(py)})" {st} stroke-width="1.3"/>')
        s.append(f'<circle cx="{x}" cy="{y}" r="{f(r*0.3)}" fill="{stroke}"/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 292" width="220" height="292">{"".join(s)}</svg>'
open("paisley.svg","w").write(paisley())
print("ok")
