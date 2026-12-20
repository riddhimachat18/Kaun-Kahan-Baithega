import math
GOLD="#d4a64a"
def f(x): return f"{x:.1f}"

# ---------------------------------------------------------------- toran unit (seamless repeat-x)
W,H=150,176
def leaf(cx,cy,angle,length=58,width=17,fill="#3f8f3a",dark="#2a6627",rib="#86c25e"):
    # leaf hangs from (cx,cy) pointing down at `angle` degrees from vertical
    L,w=length,width
    p=(f"M0 0 C {f(w)} {f(L*0.25)} {f(w*0.95)} {f(L*0.7)} 0 {f(L)} "
       f"C {f(-w*0.95)} {f(L*0.7)} {f(-w)} {f(L*0.25)} 0 0 Z")
    return (f'<g transform="translate({f(cx)} {f(cy)}) rotate({f(-angle)})">'
            f'<path d="{p}" fill="{fill}" stroke="{dark}" stroke-width="1.2"/>'
            f'<path d="M0 3 Q {f(w*0.12)} {f(L*0.5)} 0 {f(L-4)}" fill="none" stroke="{rib}" stroke-width="1.1"/>'
            + "".join(f'<path d="M0 {f(L*t)} q {f(s*w*0.55)} {f(L*0.05)} {f(s*w*0.7)} {f(L*0.12)}" fill="none" stroke="{rib}" stroke-width="0.7" opacity="0.8"/>'
                      for t in (0.25,0.42,0.6) for s in (1,-1)) +
            '</g>')
def marigold(cx,cy,r,col,dark):
    pet="".join(f'<circle cx="{f(cx+math.cos(a)*r*0.78)}" cy="{f(cy+math.sin(a)*r*0.78)}" r="{f(r*0.42)}" fill="{col}" stroke="{dark}" stroke-width="0.6"/>'
                for a in [i*math.pi/5 for i in range(10)])
    inner="".join(f'<circle cx="{f(cx+math.cos(a)*r*0.4)}" cy="{f(cy+math.sin(a)*r*0.4)}" r="{f(r*0.3)}" fill="{col}" stroke="{dark}" stroke-width="0.5"/>'
                for a in [i*math.pi/3+0.3 for i in range(6)])
    return pet+inner+f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r*0.25)}" fill="{dark}" opacity="0.55"/>'
ORANGE,ORANGE_D="#f28c28","#c45f0c"
YELLOW,YELLOW_D="#f7c948","#c9951a"
def bead(cx,cy,r,col="#fff4dc",st=GOLD): return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{col}" stroke="{st}" stroke-width="0.8"/>'
def tassel(cx,top,col,dark,length=20):
    strands="".join(f'<path d="M{f(cx)} {f(top+4)} Q {f(cx+d*0.6)} {f(top+length*0.6)} {f(cx+d)} {f(top+length)}" stroke="{col}" stroke-width="2.2" fill="none" stroke-linecap="round"/>' for d in (-4,-2,0,2,4))
    return f'<rect x="{f(cx-3.5)}" y="{f(top-2)}" width="7" height="6" rx="2" fill="{GOLD}"/>'+strands+f'<circle cx="{f(cx)}" cy="{f(top+3)}" r="3.4" fill="{dark}"/>'
def pendant(cx,top):
    o=(f"M{f(cx)} {f(top)} C {f(cx-17)} {f(top+20)} {f(cx-20)} {f(top+36)} {f(cx)} {f(top+52)} "
       f"C {f(cx+20)} {f(top+36)} {f(cx+17)} {f(top+20)} {f(cx)} {f(top)} Z")
    i=(f"M{f(cx)} {f(top+8)} C {f(cx-11)} {f(top+22)} {f(cx-13)} {f(top+34)} {f(cx)} {f(top+45)} "
       f"C {f(cx+13)} {f(top+34)} {f(cx+11)} {f(top+22)} {f(cx)} {f(top+8)} Z")
    dots="".join(bead(cx+math.sin(t)*15.2*(0.55+0.45*math.sin(t*0.5+0.2)), top+6+t*14.2,1.5,"#b8283a","#7a0e1a") for t in [k*0.33 for k in range(1,10)])
    dots2="".join(bead(cx-math.sin(t)*15.2*(0.55+0.45*math.sin(t*0.5+0.2)), top+6+t*14.2,1.5,"#b8283a","#7a0e1a") for t in [k*0.33 for k in range(1,10)])
    return (f'<path d="{o}" fill="#d9874a" stroke="{GOLD}" stroke-width="2"/>'
            f'<path d="{i}" fill="#f2c38f" stroke="#9c5a24" stroke-width="1"/>'
            + dots + dots2 +
            f'<circle cx="{f(cx)}" cy="{f(top+30)}" r="5" fill="#eef3f7" stroke="{GOLD}" stroke-width="1.4"/>'
            f'<circle cx="{f(cx-1.5)}" cy="{f(top+28.5)}" r="1.6" fill="#ffffff"/>'
            f'<circle cx="{f(cx)}" cy="{f(top+18)}" r="2.6" fill="#16807a" stroke="{GOLD}" stroke-width="0.8"/>'
            f'<circle cx="{f(cx)}" cy="{f(top+41)}" r="2.6" fill="#b8283a" stroke="{GOLD}" stroke-width="0.8"/>')
c=W/2
parts=[]
# leaves first (behind), from rope
for x,a,L in [(c-22,38,50),(c-10,14,60),(c+10,-14,60),(c+22,-38,50),(4,22,52),(W-4,-22,52),(c-48,8,44),(c+48,-8,44)]:
    parts.append(leaf(x,15,a,L,15 if L<50 else 17))
# rope (twisted)
parts.append(f'<path d="M0 14 H{W}" stroke="#a5793a" stroke-width="4" stroke-linecap="round"/>')
parts.append(f'<path d="M0 14 H{W}" stroke="#e8c98a" stroke-width="2" stroke-dasharray="3 3"/>')
# beads along rope
for x in (20,34,116,130): parts.append(bead(x,14,3.2))
for x in (27,123): parts.append(bead(x,14,3,"#b8283a","#7a0e1a"))
# hanging string with two small marigolds
parts.append(f'<path d="M{c} 18 V72" stroke="{GOLD}" stroke-width="1.6"/>')
parts.append(marigold(c,44,7,ORANGE,ORANGE_D))
parts.append(marigold(c,58,6.5,YELLOW,YELLOW_D))
parts.append(bead(c,68,2.6,"#e0457b","#a52a5a"))
parts.append(pendant(c,72))
parts.append(tassel(c-7,126,"#e0457b","#a52a5a",22))
parts.append(tassel(c+7,126,YELLOW,YELLOW_D,22))
parts.append(tassel(c,128,ORANGE,ORANGE_D,24))
# marigold clusters on the rope: centre and split across tile edges (seamless)
parts.append(marigold(c,16,11,ORANGE,ORANGE_D))
parts.append(marigold(c-14,22,8,YELLOW,YELLOW_D))
parts.append(marigold(c+14,22,8,YELLOW,YELLOW_D))
for x in (0,W):
    parts.append(marigold(x,16,10,ORANGE,ORANGE_D))
    parts.append(marigold(x,28,7,YELLOW,YELLOW_D))
open("toran-unit.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{"".join(parts)}</svg>')

# ---------------------------------------------------------------- mandala (gold line art)
def mandala(cx,cy,R,detail=True):
    s=[]
    st=f'fill="none" stroke="{GOLD}" stroke-width="1.6"'
    n=12
    # outer scalloped petals with inner loops
    for i in range(n):
        a=2*math.pi*i/n; a1=a-math.pi/n; a2=a+math.pi/n
        p0=(cx+math.cos(a1)*R*0.62, cy+math.sin(a1)*R*0.62)
        p2=(cx+math.cos(a2)*R*0.62, cy+math.sin(a2)*R*0.62)
        tip=(cx+math.cos(a)*R, cy+math.sin(a)*R)
        c1=(cx+math.cos(a1+0.05)*R*0.98, cy+math.sin(a1+0.05)*R*0.98)
        c2=(cx+math.cos(a2-0.05)*R*0.98, cy+math.sin(a2-0.05)*R*0.98)
        s.append(f'<path d="M{f(p0[0])} {f(p0[1])} Q{f(c1[0])} {f(c1[1])} {f(tip[0])} {f(tip[1])} Q{f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}" {st}/>')
        if detail:
            # inner petal loop
            q=(cx+math.cos(a)*R*0.86, cy+math.sin(a)*R*0.86)
            b0=(cx+math.cos(a-0.16)*R*0.64, cy+math.sin(a-0.16)*R*0.64)
            b2=(cx+math.cos(a+0.16)*R*0.64, cy+math.sin(a+0.16)*R*0.64)
            s.append(f'<path d="M{f(b0[0])} {f(b0[1])} Q{f(q[0])} {f(q[1])} {f(b2[0])} {f(b2[1])}" fill="none" stroke="{GOLD}" stroke-width="1.1"/>')
            # dot beyond tip
            d=(cx+math.cos(a)*R*1.08, cy+math.sin(a)*R*1.08)
            s.append(f'<circle cx="{f(d[0])}" cy="{f(d[1])}" r="{f(R*0.025+0.8)}" fill="{GOLD}"/>')
            # radiating lines with dots (the "stamens" of the reference)
            for off in (-0.13,0.13):
                l0=(cx+math.cos(a+off)*R*0.48, cy+math.sin(a+off)*R*0.48)
                l1=(cx+math.cos(a+off)*R*0.6, cy+math.sin(a+off)*R*0.6)
                s.append(f'<path d="M{f(l0[0])} {f(l0[1])} L{f(l1[0])} {f(l1[1])}" stroke="{GOLD}" stroke-width="1"/><circle cx="{f(l1[0])}" cy="{f(l1[1])}" r="1.3" fill="{GOLD}"/>')
    # dotted ring
    for i in range(36):
        a=2*math.pi*i/36
        s.append(f'<circle cx="{f(cx+math.cos(a)*R*0.45)}" cy="{f(cy+math.sin(a)*R*0.45)}" r="1" fill="{GOLD}"/>')
    # inner heart-petal flower
    m=8
    for i in range(m):
        a=2*math.pi*i/m
        tip=(cx+math.cos(a)*R*0.38, cy+math.sin(a)*R*0.38)
        l=(cx+math.cos(a-0.5)*R*0.3, cy+math.sin(a-0.5)*R*0.3)
        r=(cx+math.cos(a+0.5)*R*0.3, cy+math.sin(a+0.5)*R*0.3)
        s.append(f'<path d="M{f(cx+math.cos(a)*R*0.12)} {f(cy+math.sin(a)*R*0.12)} Q{f(l[0])} {f(l[1])} {f(tip[0])} {f(tip[1])} Q{f(r[0])} {f(r[1])} {f(cx+math.cos(a)*R*0.12)} {f(cy+math.sin(a)*R*0.12)}" {st}/>')
    s.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R*0.12)}" {st}/><circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R*0.05)}" fill="{GOLD}"/>')
    return "".join(s)
T=240
tile=mandala(T/2,T/2,74)+"".join(mandala(x,y,34,True) for x,y in [(0,0),(T,0),(0,T),(T,T)])
open("bg-brocade.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {T} {T}" width="{T}" height="{T}">{tile}</svg>')

# ---------------------------------------------------------------- ornate paisley (kalka) line art
def paisley_svg(stroke=GOLD):
    s=[]
    st=f'fill="none" stroke="{stroke}"'
    # teardrop: tip at top (100,10), bulb bottom centre (100,200)
    def drop(k,cy0=10,cy1=210,w=78):
        # scaled teardrop path around centre x=100
        top=cy0+(1-k)*60; bot=cy1-(1-k)*30; ww=w*k
        return (f"M100 {f(top)} C {f(100-ww*0.55)} {f(top+(bot-top)*0.35)} {f(100-ww)} {f(top+(bot-top)*0.65)} {f(100-ww*0.55)} {f(bot-10)} "
                f"Q 100 {f(bot+8)} {f(100+ww*0.55)} {f(bot-10)} C {f(100+ww)} {f(top+(bot-top)*0.65)} {f(100+ww*0.55)} {f(top+(bot-top)*0.35)} 100 {f(top)} Z")
    s.append(f'<path d="{drop(1)}" {st} stroke-width="3"/>')
    s.append(f'<path d="{drop(0.86)}" {st} stroke-width="1.6" stroke-dasharray="2 5" stroke-linecap="round"/>')
    s.append(f'<path d="{drop(0.72)}" {st} stroke-width="2.2"/>')
    s.append(f'<path d="{drop(0.5)}" {st} stroke-width="1.6"/>')
    # leaf fringe around the outer drop (approximate by sampling a parametric teardrop)
    for i in range(1,30):
        t=i/30
        # parametric: angle along outline from tip (t=0) round to tip (t=1)
        th=2*math.pi*t
        x=100+math.sin(th)*78*(0.15+0.85*math.sin(th/2)**1.2)
        y=10+(1-math.cos(th/2)**2)*0+ (210-10)*(math.sin(th/2)**0.9)
        nx,ny=x-100,(y-140)
        nl=math.hypot(nx,ny) or 1
        ex,ey=x+nx/nl*12, y+ny/nl*12
        s.append(f'<path d="M{f(x)} {f(y)} Q{f((x+ex)/2+ny/nl*4)} {f((y+ey)/2-nx/nl*4)} {f(ex)} {f(ey)} Q{f((x+ex)/2-ny/nl*4)} {f((y+ey)/2+nx/nl*4)} {f(x)} {f(y)}" fill="{stroke}" opacity="0.9"/>')
    # inner fern + twin flowers
    s.append(f'<path d="M100 110 V180" {st} stroke-width="1.8"/>')
    for k in range(6):
        y=118+k*10
        s.append(f'<path d="M100 {y} q -12 -4 -16 -12 M100 {y} q 12 -4 16 -12" {st} stroke-width="1.4"/>')
    for x in (82,118):
        for i in range(6):
            a=2*math.pi*i/6
            s.append(f'<ellipse cx="{f(x+math.cos(a)*5)}" cy="{f(166+math.sin(a)*5)}" rx="3.2" ry="2" transform="rotate({f(math.degrees(a))} {f(x+math.cos(a)*5)} {f(166+math.sin(a)*5)})" {st} stroke-width="1.1"/>')
        s.append(f'<circle cx="{x}" cy="166" r="1.8" fill="{stroke}"/>')
    # base flowers + leaves under the drop
    s.append(f'<path d="M100 214 C 70 214 52 232 40 250 M100 214 C 130 214 148 232 160 250" {st} stroke-width="2"/>')
    for x in (70,100,130):
        for i in range(8):
            a=2*math.pi*i/8
            s.append(f'<ellipse cx="{f(x+math.cos(a)*7)}" cy="{f(240+math.sin(a)*7)}" rx="4.5" ry="2.6" transform="rotate({f(math.degrees(a))} {f(x+math.cos(a)*7)} {f(240+math.sin(a)*7)})" {st} stroke-width="1.3"/>')
        s.append(f'<circle cx="{x}" cy="240" r="2.4" fill="{stroke}"/>')
    s.append(f'<circle cx="100" cy="4" r="3" fill="{stroke}"/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 262" width="200" height="262">{"".join(s)}</svg>'
open("paisley.svg","w").write(paisley_svg())
print("ok")
