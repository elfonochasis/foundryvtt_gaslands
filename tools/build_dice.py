"""Genera las caras del dado de derrape (iconos SVG). Dibujo propio con los símbolos de la p. 12.
Necesita: pip install fonttools brotli
Después, las imágenes del chat y de Dice So Nice, con copias de los SVG sin el prefijo «dado-»:
python3 tools/caras_dado.py <carpeta>/*.svg --caras 6 --tinta "#ffffff" --fondo "#17191b" --relieve --salida assets/dados"""
import math, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = TTFont(f"{R}/fonts/barlow-condensed-latin-700-normal.woff2"); GS, CM = F.getGlyphSet(), F.getBestCmap()
def word(t, cx, base, h, sx=1.32):
    s = h / F["OS/2"].sCapHeight; w = sum(GS[CM[ord(c)]].width for c in t) * s * sx; x = cx - w / 2; out = ""
    for c in t:
        p = SVGPathPen(GS, lambda v: f"{v:.1f}"); GS[CM[ord(c)]].draw(TransformPen(p, (s * sx, 0, 0, -s, x, base))); out += p.getCommands(); x += GS[CM[ord(c)]].width * s * sx
    return f'<path d="{out}"/>'
P = lambda a, r, cx=256, cy=256: (cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
pt = lambda q: f"{q[0]:.1f} {q[1]:.1f}"
def arrow(a0, a1, r, cy, w):   # arco que engorda hacia la punta
    n = 24; o = [P(a0 + (a1 - a0) * i / n, r + w * (.35 + .65 * i / n) / 2, cy=cy) for i in range(n + 1)]; k = [P(a0 + (a1 - a0) * i / n, r - w * (.35 + .65 * i / n) / 2, cy=cy) for i in range(n, -1, -1)]
    d = 1 if a1 > a0 else -1; head = [P(a1, r + w * 1.25, cy=cy), P(a1 + d * 17, r, cy=cy), P(a1, r - w * 1.25, cy=cy)]
    return "".join(f'<path d="M{"L".join(pt(q) for q in L)}Z"/>' for L in (o + k, head))
def wave(y):
    f = lambda x, s: y + s + 20 * math.sin((x - 60) / 392 * 2 * math.pi) - (x - 256) * .02; X = [60 + i * 392 / 40 for i in range(41)]
    return f'<path d="M{"L".join(pt((x, f(x, -20 * min(1, (x - 40) / 90)))) for x in X)}L{"L".join(pt((x, f(x, 20 * min(1, (472 - x) / 90)))) for x in X[::-1])}Z"/>'
def gauge():
    o = ""
    for i in range(9):
        a = 180 + i * 22.5; w = 5.2; o += f'<path d="M{pt(P(a - w, 196, cy=262))}L{pt(P(a - w * .7, 240, cy=262))}L{pt(P(a + w * .7, 240, cy=262))}L{pt(P(a + w, 196, cy=262))}Z"/>'
    A = [P(180 + i * 5, 206, cy=262) for i in range(37)] + [P(360 - i * 5, 178, cy=262) for i in range(37)]; tip = P(-48, 158, cy=262)
    return o + f'<path d="M{"L".join(pt(q) for q in A)}Z"/><path d="M{pt(P(42, 26, cy=250))}L{pt(tip)}L{pt(P(222, 26, cy=250))}Z"/><circle cx="256" cy="250" r="34"/>'
FACES = {
    "peligro": '<path fill-rule="evenodd" d="M256 62c14 0 25 7 32 19l182 316c15 26-2 55-32 55H74c-30 0-47-29-32-55L224 81c7-12 18-19 32-19zm0 62L104 396h304z"/><path d="M231 196h50l-9 116h-32z"/><circle cx="256" cy="350" r="24"/>',
    "trompo": arrow(204, 318, 206, 268, 40) + arrow(24, 138, 206, 244, 40) + word("GIR", 256, 311, 112),
    "patinazo": wave(118) + wave(402) + word("PAT", 256, 318, 116),
    "cambio": gauge() + word("CAM", 256, 452, 124)}
for n, g in FACES.items():
    svg = lambda col, pad=0: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} {-pad} {512 + 2 * pad} {512 + 2 * pad}"><g fill="{col}">{g}</g></svg>'
    open(f"{R}/icons/dado-{n}.svg", "w").write(svg("#efe3c8"))
