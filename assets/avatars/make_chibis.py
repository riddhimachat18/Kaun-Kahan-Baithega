"""Generate 8 original chibi avatars (Indian festive wear, head + torso) as SVG,
in two expressions (happy, stressed). Render with rsvg-convert to PNG."""
import os, subprocess

OUT = os.path.join(os.path.dirname(__file__), "out")
os.makedirs(OUT, exist_ok=True)

SKIN = {"wheat": ("#F3CBA5", "#E2A983"), "warm": ("#E8B48A", "#CF946A"),
        "tan": ("#D9A074", "#BE8257"), "fair": ("#F7D6B8", "#E7B596")}
BLUSH = "#F2898C"
EYE = "#3A2218"
LINE = "#5A3524"
GOLD = "#E9B949"
GOLD_D = "#B8862B"


def darker(hexc, f=0.78):
    h = hexc.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return "#%02X%02X%02X" % (int(r * f), int(g * f), int(b * f))


# ---------- body / attire ----------
def torso_base(color, stroke):
    # rounded torso with small shoulders, cut at bottom of canvas
    return (f'<path d="M128 512 C126 440 140 392 186 372 C214 360 236 356 256 356 '
            f'C276 356 298 360 326 372 C372 392 386 440 384 512 Z" fill="{color}" '
            f'stroke="{stroke}" stroke-width="4"/>')


def hands(skin, skin_d):
    return (f'<ellipse cx="146" cy="478" rx="24" ry="22" fill="{skin}" stroke="{skin_d}" stroke-width="4"/>'
            f'<ellipse cx="366" cy="478" rx="24" ry="22" fill="{skin}" stroke="{skin_d}" stroke-width="4"/>')


def neck(skin, skin_d):
    return f'<rect x="232" y="330" width="48" height="40" rx="14" fill="{skin_d}"/>'


def mandarin_collar(color, stroke):
    return (f'<path d="M214 366 C228 384 284 384 298 366 L292 352 C278 362 234 362 220 352 Z" '
            f'fill="{color}" stroke="{stroke}" stroke-width="3"/>')


def buttons(x, ys, color=GOLD, stroke=GOLD_D):
    return "".join(f'<circle cx="{x}" cy="{y}" r="6" fill="{color}" stroke="{stroke}" stroke-width="2"/>' for y in ys)


def nehru_jacket(color, kurta):
    st = darker(color)
    return (torso_base(kurta, darker(kurta, 0.85)) +
            # jacket panels leaving a V of kurta
            f'<path d="M134 512 C132 444 146 396 190 376 C206 370 220 366 232 364 L256 430 L256 512 Z" fill="{color}" stroke="{st}" stroke-width="4"/>'
            f'<path d="M378 512 C380 444 366 396 322 376 C306 370 292 366 280 364 L256 430 L256 512 Z" fill="{color}" stroke="{st}" stroke-width="4"/>'
            # brocade dots
            + "".join(f'<circle cx="{x}" cy="{y}" r="3" fill="{GOLD}" opacity="0.7"/>' for x, y in
                      [(170, 420), (196, 452), (172, 486), (342, 420), (316, 452), (340, 486), (206, 404), (306, 404)])
            + f'<rect x="292" y="400" width="34" height="8" rx="3" fill="{GOLD}" opacity="0.9"/>'  # pocket trim
            + buttons(256, [446, 472, 498]))


def sherwani(color, trim, stole):
    st = darker(color, 0.82)
    out = torso_base(color, st)
    out += f'<path d="M256 362 L256 512" stroke="{trim}" stroke-width="10"/>'
    out += f'<path d="M256 362 L256 512" stroke="{GOLD_D}" stroke-width="2" stroke-dasharray="6 6"/>'
    out += buttons(256, [400, 432, 464, 496], "#FFF4DC", GOLD_D)
    # embroidered chest motif
    out += f'<path d="M188 404 q14 -14 28 0 q-14 14 -28 0 z" fill="{trim}" opacity="0.9"/>'
    out += f'<path d="M296 404 q14 -14 28 0 q-14 14 -28 0 z" fill="{trim}" opacity="0.9"/>'
    # stole over right shoulder
    out += (f'<path d="M300 366 C330 372 360 392 372 430 L380 512 L346 512 C342 470 330 420 290 386 Z" '
            f'fill="{stole}" stroke="{darker(stole)}" stroke-width="4"/>')
    out += f'<path d="M352 512 C350 470 338 424 300 392" fill="none" stroke="{GOLD}" stroke-width="4"/>'
    return out


def kurta(color, trim):
    st = darker(color, 0.82)
    out = torso_base(color, st)
    out += f'<path d="M256 364 L256 430" stroke="{trim}" stroke-width="8" stroke-linecap="round"/>'
    out += buttons(256, [384, 406], "#FFF4DC", GOLD_D)
    out += f'<path d="M150 500 Q256 488 362 500" fill="none" stroke="{trim}" stroke-width="6"/>'
    return out


def saree(blouse, saree_c, border):
    out = torso_base(blouse, darker(blouse))
    # pallu across from left shoulder to right hip
    out += (f'<path d="M168 380 C196 366 222 362 236 364 L384 470 L384 512 L300 512 Z" '
            f'fill="{saree_c}" stroke="{darker(saree_c)}" stroke-width="4"/>')
    out += f'<path d="M174 384 L306 512" stroke="{border}" stroke-width="12"/>'
    out += f'<path d="M232 368 L384 478" stroke="{border}" stroke-width="10"/>'
    out += "".join(f'<circle cx="{x}" cy="{y}" r="3.5" fill="{border}"/>' for x, y in
                   [(272, 430), (300, 456), (330, 480), (300, 420), (330, 446), (356, 470), (250, 404)])
    return out


def lehenga_choli(choli, dupatta, border):
    out = torso_base(choli, darker(choli))
    # sweetheart neckline embroidery
    out += f'<path d="M206 380 Q230 404 256 392 Q282 404 306 380" fill="none" stroke="{border}" stroke-width="6"/>'
    out += "".join(f'<circle cx="{x}" cy="{y}" r="3.5" fill="{border}"/>' for x, y in
                   [(190, 430), (220, 456), (190, 482), (322, 430), (292, 456), (322, 482), (256, 470)])
    # sheer dupatta over left shoulder
    out += (f'<path d="M150 512 C140 450 150 400 196 374 L228 368 C206 400 196 450 204 512 Z" '
            f'fill="{dupatta}" stroke="{darker(dupatta)}" stroke-width="4" opacity="0.95"/>')
    out += f'<path d="M200 512 C192 452 200 404 224 372" fill="none" stroke="{border}" stroke-width="5"/>'
    out += "".join(f'<circle cx="{x}" cy="{y}" r="3" fill="#FFF4DC"/>' for x, y in [(172, 420), (168, 460), (180, 496)])
    return out


def kids_lehenga(choli, trim):
    out = torso_base(choli, darker(choli))
    out += f'<path d="M210 372 Q256 404 302 372" fill="none" stroke="{trim}" stroke-width="7"/>'
    out += f'<path d="M140 470 Q256 452 372 470" fill="none" stroke="{trim}" stroke-width="8"/>'
    out += "".join(f'<path d="M{x} 486 l6 -10 l6 10 z" fill="{trim}"/>' for x in range(160, 352, 28))
    return out


def necklace(color=GOLD, pendant="#C0392B"):
    return (f'<path d="M222 370 Q256 410 290 370" fill="none" stroke="{color}" stroke-width="6"/>'
            f'<circle cx="256" cy="396" r="8" fill="{pendant}" stroke="{color}" stroke-width="3"/>')


# ---------- head ----------
def head(skin, skin_d):
    return (f'<ellipse cx="104" cy="236" rx="26" ry="28" fill="{skin}" stroke="{skin_d}" stroke-width="4"/>'
            f'<ellipse cx="408" cy="236" rx="26" ry="28" fill="{skin}" stroke="{skin_d}" stroke-width="4"/>'
            f'<ellipse cx="256" cy="214" rx="152" ry="140" fill="{skin}" stroke="{skin_d}" stroke-width="4"/>')


def face(expr, glasses=False, mustache=None, wrinkles=False, kid=False):
    o = ""
    ey = 238
    if expr == "happy":
        o += (f'<ellipse cx="200" cy="{ey}" rx="15" ry="19" fill="{EYE}"/>'
              f'<ellipse cx="312" cy="{ey}" rx="15" ry="19" fill="{EYE}"/>'
              f'<circle cx="205" cy="{ey - 7}" r="5.5" fill="#fff"/><circle cx="317" cy="{ey - 7}" r="5.5" fill="#fff"/>'
              f'<circle cx="195" cy="{ey + 6}" r="2.5" fill="#fff"/><circle cx="307" cy="{ey + 6}" r="2.5" fill="#fff"/>')
        # brows
        o += (f'<path d="M180 204 Q200 196 218 204" fill="none" stroke="{LINE}" stroke-width="5" stroke-linecap="round"/>'
              f'<path d="M294 204 Q312 196 332 204" fill="none" stroke="{LINE}" stroke-width="5" stroke-linecap="round"/>')
    else:  # stressed / surprised
        o += (f'<circle cx="200" cy="{ey}" r="21" fill="#fff" stroke="{LINE}" stroke-width="4"/>'
              f'<circle cx="312" cy="{ey}" r="21" fill="#fff" stroke="{LINE}" stroke-width="4"/>'
              f'<circle cx="200" cy="{ey + 2}" r="8" fill="{EYE}"/><circle cx="312" cy="{ey + 2}" r="8" fill="{EYE}"/>'
              f'<circle cx="203" cy="{ey - 1}" r="2.5" fill="#fff"/><circle cx="315" cy="{ey - 1}" r="2.5" fill="#fff"/>')
        o += (f'<path d="M178 198 L220 186" fill="none" stroke="{LINE}" stroke-width="5" stroke-linecap="round"/>'
              f'<path d="M292 186 L334 198" fill="none" stroke="{LINE}" stroke-width="5" stroke-linecap="round"/>')
    # blush
    o += (f'<ellipse cx="168" cy="282" rx="26" ry="14" fill="{BLUSH}" opacity="0.55"/>'
          f'<ellipse cx="344" cy="282" rx="26" ry="14" fill="{BLUSH}" opacity="0.55"/>')
    if wrinkles:
        o += f'<path d="M232 142 q12 -6 24 0 q12 6 24 0" fill="none" stroke="{LINE}" stroke-width="3" opacity="0.5"/>'
        o += f'<path d="M240 156 q8 -4 16 0 q8 4 16 0" fill="none" stroke="{LINE}" stroke-width="3" opacity="0.4"/>'
    # mustache
    my = 282
    if mustache:
        o += (f'<path d="M256 {my - 4} C238 {my - 14} 214 {my - 10} 206 {my + 4} C222 {my - 2} 240 {my + 4} 256 {my + 2} '
              f'C272 {my + 4} 290 {my - 2} 306 {my + 4} C298 {my - 10} 274 {my - 14} 256 {my - 4} Z" fill="{mustache}"/>')
    mouth_y = 300 if mustache else 290
    if expr == "happy":
        o += (f'<path d="M238 {mouth_y} Q256 {mouth_y + 18} 274 {mouth_y}" fill="#B9473F" stroke="{LINE}" '
              f'stroke-width="4" stroke-linejoin="round"/>')
    else:
        o += (f'<path d="M232 {mouth_y + 6} q6 -8 12 0 q6 8 12 0 q6 -8 12 0 q6 8 12 0" fill="none" '
              f'stroke="{LINE}" stroke-width="4.5" stroke-linecap="round"/>')
        # sweat drop
        o += ('<path d="M392 150 C404 170 412 182 412 192 a14 14 0 0 1 -28 0 C384 182 384 172 392 150 Z" '
              'fill="#8FD3F4" stroke="#3E8DB8" stroke-width="3"/>'
              '<path d="M392 178 q-3 8 2 14" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>')
    if glasses:
        gc = "#8B6A4E"
        o += (f'<rect x="166" y="210" width="68" height="56" rx="18" fill="#fff" fill-opacity="0.18" stroke="{gc}" stroke-width="5"/>'
              f'<rect x="278" y="210" width="68" height="56" rx="18" fill="#fff" fill-opacity="0.18" stroke="{gc}" stroke-width="5"/>'
              f'<path d="M234 232 Q256 222 278 232" fill="none" stroke="{gc}" stroke-width="5"/>'
              f'<path d="M166 230 L126 222" stroke="{gc}" stroke-width="5"/><path d="M346 230 L386 222" stroke="{gc}" stroke-width="5"/>')
    return o


def bindi(color="#C8102E", y=170, r=7):
    return f'<circle cx="256" cy="{y}" r="{r}" fill="{color}"/>'


def jhumkas(color=GOLD):
    out = ""
    for x in (104, 408):
        out += (f'<circle cx="{x}" cy="266" r="5" fill="{color}"/>'
                f'<path d="M{x - 11} 286 Q{x} 268 {x + 11} 286 Z" fill="{color}" stroke="{GOLD_D}" stroke-width="2"/>'
                + "".join(f'<circle cx="{x + dx}" cy="290" r="2.6" fill="{GOLD_D}"/>' for dx in (-8, 0, 8)))
    return out


def studs(color=GOLD):
    return f'<circle cx="104" cy="262" r="6" fill="{color}"/><circle cx="408" cy="262" r="6" fill="{color}"/>'


# ---------- hair ----------
def hair_short(color, swoop=False, spike=False, receding=False):
    st = darker(color, 0.8)
    if receding:
        # side hair + small top tuft for dada
        return (f'<path d="M106 252 C96 176 126 120 176 100 C164 136 160 160 168 184 C140 196 118 220 106 252 Z" fill="{color}" stroke="{st}" stroke-width="4"/>'
                f'<path d="M406 252 C416 176 386 120 336 100 C348 136 352 160 344 184 C372 196 394 220 406 252 Z" fill="{color}" stroke="{st}" stroke-width="4"/>'
                f'<path d="M206 82 C226 64 286 64 306 82 C286 92 226 92 206 82 Z" fill="{color}" stroke="{st}" stroke-width="3"/>')
    d = ("M104 250 C92 132 172 64 256 64 C340 64 420 132 408 250 "
         "C398 206 380 180 350 166 C330 178 300 180 282 168 C262 182 222 184 196 168 C160 180 120 206 104 250 Z")
    out = f'<path d="{d}" fill="{color}" stroke="{st}" stroke-width="4"/>'
    if swoop:
        # side-swept quiff: a raised lobe above the forehead plus a parting line
        out += f'<path d="M168 92 C200 40 300 30 352 70 C330 60 290 58 262 72 C236 84 200 92 168 92 Z" fill="{color}" stroke="{st}" stroke-width="4"/>'
        out += f'<path d="M300 170 C292 140 300 112 326 92" fill="none" stroke="{darker(color, 0.6)}" stroke-width="4" stroke-linecap="round"/>'
        out += f'<path d="M210 70 C250 50 300 48 330 60" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="6" stroke-linecap="round"/>'
    if spike:
        out += f'<path d="M236 70 C232 40 250 30 262 22 C258 40 270 50 284 46 C280 60 270 70 260 72 Z" fill="{color}" stroke="{st}" stroke-width="4"/>'
    out += f'<path d="M180 96 C210 80 250 76 280 80" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="7" stroke-linecap="round"/>'
    return out


def hair_bun_back(color):
    st = darker(color, 0.8)
    return f'<circle cx="256" cy="74" r="54" fill="{color}" stroke="{st}" stroke-width="4"/>'


def hair_parted(color, greying=False):
    st = darker(color, 0.8)
    d = ("M104 256 C90 130 170 66 256 66 C342 66 422 130 408 256 "
         "C400 200 372 152 320 136 C296 130 270 136 256 150 C242 136 216 130 192 136 C140 152 112 200 104 256 Z")
    out = f'<path d="{d}" fill="{color}" stroke="{st}" stroke-width="4"/>'
    out += f'<path d="M256 76 L256 148" stroke="{darker(color, 0.65)}" stroke-width="4"/>'
    out += f'<path d="M170 100 C196 84 226 78 244 80" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="7" stroke-linecap="round"/>'
    if greying:
        out += f'<path d="M112 230 C110 190 124 160 150 142" fill="none" stroke="#D9D9D9" stroke-width="6" stroke-linecap="round"/>'
    return out


def hair_long_back(color):
    st = darker(color, 0.8)
    return (f'<path d="M100 220 C90 120 170 58 256 58 C342 58 422 120 412 220 L420 430 C400 450 360 452 340 440 '
            f'L172 440 C152 452 112 450 92 430 Z" fill="{color}" stroke="{st}" stroke-width="4"/>')


def pigtails(color, ribbon):
    st = darker(color, 0.8)
    out = ""
    for cx, s in ((86, -1), (426, 1)):
        out += f'<ellipse cx="{cx}" cy="186" rx="40" ry="52" fill="{color}" stroke="{st}" stroke-width="4"/>'
        bx = cx - s * 26
        out += (f'<path d="M{bx} 150 l-18 -14 l0 28 z" fill="{ribbon}" stroke="{darker(ribbon)}" stroke-width="2"/>'
                f'<path d="M{bx} 150 l18 -14 l0 28 z" fill="{ribbon}" stroke="{darker(ribbon)}" stroke-width="2"/>'
                f'<circle cx="{bx}" cy="150" r="7" fill="{ribbon}" stroke="{darker(ribbon)}" stroke-width="2"/>')
    return out


def hair_bangs(color):
    st = darker(color, 0.8)
    d = ("M104 250 C92 132 172 64 256 64 C340 64 420 132 408 250 "
         "C400 210 388 186 368 172 C352 184 334 186 318 176 C300 188 274 190 256 178 "
         "C238 190 212 188 194 176 C178 186 160 184 144 172 C124 186 112 210 104 250 Z")
    return (f'<path d="{d}" fill="{color}" stroke="{st}" stroke-width="4"/>'
            f'<path d="M180 96 C210 80 250 76 280 80" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="7" stroke-linecap="round"/>')


def maang_tikka():
    return (f'<path d="M256 78 L256 150" stroke="{GOLD}" stroke-width="3"/>'
            f'<circle cx="256" cy="158" r="10" fill="#2E8B7A" stroke="{GOLD}" stroke-width="4"/>'
            f'<path d="M246 168 L256 182 L266 168 Z" fill="{GOLD}"/>')


def gajra(x, y):
    return "".join(f'<circle cx="{x + dx}" cy="{y + dy}" r="7" fill="#FFFDF5" stroke="#E8DFC8" stroke-width="2"/>'
                   for dx, dy in [(-30, 10), (-15, 0), (0, -4), (15, 0), (30, 10)])


def pagdi(color, trim):
    st = darker(color, 0.8)
    return (f'<path d="M100 196 C96 104 170 46 256 46 C342 46 416 104 412 196 C380 168 330 150 256 150 C182 150 132 168 100 196 Z" '
            f'fill="{color}" stroke="{st}" stroke-width="4"/>'
            f'<path d="M120 170 C170 120 340 110 392 160" fill="none" stroke="{trim}" stroke-width="7"/>'
            f'<path d="M140 132 C190 96 320 90 372 124" fill="none" stroke="{darker(color, 0.85)}" stroke-width="5"/>'
            f'<circle cx="256" cy="104" r="14" fill="{trim}" stroke="{GOLD_D}" stroke-width="3"/>'
            f'<path d="M256 90 C262 62 280 50 292 46 C282 64 272 78 266 96 Z" fill="#FFF4DC" stroke="{GOLD_D}" stroke-width="2"/>')


def topi(color):
    st = darker(color, 0.85)
    return (f'<path d="M150 118 C176 70 336 70 362 118 L350 128 C320 108 192 108 162 128 Z" fill="{color}" stroke="{st}" stroke-width="4"/>'
            f'<path d="M256 76 L256 118" stroke="{st}" stroke-width="3"/>')


# ---------- characters ----------
def svg_wrap(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">{body}</svg>'


def dada(expr):
    s, sd = SKIN["warm"]
    b = nehru_jacket("#7A2E3B", "#FFF8EC") + mandarin_collar("#FFF8EC", "#D9CDB8") + hands(s, sd)
    b += neck(s, sd) + head(s, sd) + hair_short("#E9E9E9", receding=True)
    b += face(expr, glasses=True, mustache="#F2F2F2", wrinkles=True)
    return b


def dadi(expr):
    s, sd = SKIN["wheat"]
    b = hair_bun_back("#CFCFCF") + saree("#8E2453", "#FFF3D6", "#D9A23A") + hands(s, sd)
    b += neck(s, sd) + head(s, sd) + hair_parted("#D6D6D6")
    b += face(expr, glasses=True, wrinkles=True) + bindi(y=176) + studs()
    return b


def papa(expr):
    s, sd = SKIN["tan"]
    b = nehru_jacket("#1F4E5F", "#F6EBD5") + mandarin_collar("#F6EBD5", "#D8CBAF") + hands(s, sd)
    b += neck(s, sd) + head(s, sd) + hair_short("#2B2024")
    b += f'<path d="M110 236 C108 210 114 192 124 180" fill="none" stroke="#BDBDBD" stroke-width="6" stroke-linecap="round"/>'
    b += f'<path d="M402 236 C404 210 398 192 388 180" fill="none" stroke="#BDBDBD" stroke-width="6" stroke-linecap="round"/>'
    b += face(expr, mustache="#2B2024")
    return b


def mummy(expr):
    s, sd = SKIN["warm"]
    b = hair_bun_back("#2A1B1F") + saree("#1E6F5C", "#E0457B", "#F2C14E") + necklace() + hands(s, sd)
    b += neck(s, sd) + head(s, sd) + hair_parted("#2A1B1F")
    b += f'<path d="M256 78 L256 146" stroke="#C8102E" stroke-width="6" stroke-linecap="round"/>'  # sindoor
    b += face(expr) + bindi(y=178, r=8) + jhumkas()
    return b


def ladka(expr):
    s, sd = SKIN["wheat"]
    b = sherwani("#F4E4C1", "#C9952E", "#B8336A") + mandarin_collar("#F4E4C1", "#C9A86A") + hands(s, sd)
    b += neck(s, sd) + head(s, sd) + hair_short("#2A1A14", swoop=True)
    b += face(expr)
    return b


def ladki(expr):
    s, sd = SKIN["fair"]
    b = hair_long_back("#2B1A16") + lehenga_choli("#16807A", "#F07CA8", "#F2C14E") + necklace(pendant="#2E8B7A") + hands(s, sd)
    b += neck(s, sd) + head(s, sd) + hair_parted("#2B1A16") + gajra(378, 120)
    b += face(expr) + maang_tikka() + jhumkas()
    return b


def munna(expr):
    s, sd = SKIN["warm"]
    b = nehru_jacket("#2D5DA8", "#F7C548") + mandarin_collar("#F7C548", "#D9A631") + hands(s, sd)
    b += neck(s, sd) + head(s, sd) + hair_short("#2A1A14", spike=True)
    b += face(expr, kid=True)
    return b


def munni(expr):
    s, sd = SKIN["tan"]
    b = pigtails("#2A1A14", "#F2C14E") + kids_lehenga("#8E44AD", "#F2C14E") + hands(s, sd)
    b += neck(s, sd) + head(s, sd) + hair_bangs("#2A1A14")
    b += face(expr, kid=True) + bindi(y=196, r=6) + studs()
    return b


CHARS = {"dada": dada, "dadi": dadi, "papa": papa, "mummy": mummy,
         "ladka": ladka, "ladki": ladki, "munna": munna, "munni": munni}

if __name__ == "__main__":
    for name, fn in CHARS.items():
        for expr in ("happy", "stressed"):
            svg = svg_wrap(fn(expr))
            base = f"{name}" if expr == "happy" else f"{name}_stressed"
            p_svg = os.path.join(OUT, base + ".svg")
            with open(p_svg, "w") as f:
                f.write(svg)
            subprocess.run(["rsvg-convert", "-w", "512", "-h", "512", "-o",
                            os.path.join(OUT, base + ".png"), p_svg], check=True)
    print("done")
