#!/usr/bin/env python3
"""Prepara las caras de un dado: WebP de 256 x 256 con fondo transparente, para Dice So Nice y para el chat.

  caras_dado.py simbolos/*.svg --caras 6 --tinta "#ffffff" --salida assets/dados/derrape
  caras_dado.py simbolos/*.svg --caras 8 --relieve          además, <nombre>-relieve.webp
  caras_dado.py arte/*.png --caras 12 --color               conserva los colores del dibujo
  caras_dado.py s/*.svg --junta exito+exito,exito+ventaja   además, caras con dos símbolos: exito-exito.webp…

Cada archivo es un símbolo y su nombre, el de la cara. El dibujo se centra y se encoge para que no lo corte la forma
de la cara (un d8, un d10 o un d20 tienen mucho menos sitio que un d6). <nombre>-chat.webp es el mismo dibujo, ajustado,
para el chat. Crea prueba.png: mírala antes de seguir. Los huecos del dibujo tienen que ser transparentes, no blancos.
Dice So Nice no lee SVG. Necesita Pillow y numpy, y Playwright solo si las entradas son SVG.
"""
import argparse, base64
from io import BytesIO
from pathlib import Path
import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter

L = 256
# Parte de la cara que puede ocupar el dibujo, según la forma.
HUECO = {2: .70, 4: .55, 6: .74, 8: .50, 10: .48, 12: .58, 14: .44, 16: .42, 20: .44, 24: .42, 30: .44}
p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("imagenes", nargs="+", type=Path)
p.add_argument("--caras", type=int, choices=sorted(HUECO), default=6)
p.add_argument("--junta", default="", help="caras con varios símbolos, por nombre de archivo")
p.add_argument("--hueco", type=float, help="cambia la parte de la cara que ocupa el dibujo (0 a 1)")
p.add_argument("--tinta", default="#ffffff"); p.add_argument("--fondo", default="#2a2d31", help="color del dado en la prueba")
p.add_argument("--color", action="store_true", help="no lo pases a una sola tinta"); p.add_argument("--relieve", action="store_true")
p.add_argument("--salida", type=Path, default=Path("dados"))
a = p.parse_args(); a.salida.mkdir(parents=True, exist_ok=True)

def leer_svg(rutas):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        n = pw.chromium.launch(); g = n.new_page(viewport={"width": 1024, "height": 1024}); sal = {}
        for r in rutas:
            u = base64.b64encode(r.read_bytes()).decode()
            g.set_content(f'<body style="margin:0;background:transparent"><img style="width:1024px;height:1024px;object-fit:contain" src="data:image/svg+xml;base64,{u}">')
            g.wait_for_function("document.images[0].complete")
            if not g.evaluate("document.images[0].naturalWidth"): raise SystemExit(f"{r}: SVG no válido")
            sal[r] = Image.open(BytesIO(g.screenshot(omit_background=True))).convert("RGBA")
        n.close()
    return sal

svg = leer_svg([r for r in a.imagenes if r.suffix.lower() == ".svg"]) if any(r.suffix.lower() == ".svg" for r in a.imagenes) else {}
hechas, recortes = [], []
for r in a.imagenes:
    im = svg.get(r) or Image.open(r).convert("RGBA"); alfa = np.asarray(im.getchannel("A"), float)
    if alfa.min() > 250:  # sin transparencia: lo oscuro es dibujo y lo claro, papel
        if a.color: raise SystemExit(f"{r}: con --color hace falta fondo transparente")
        alfa = 255 - np.asarray(im.convert("L"), float); im.putalpha(Image.fromarray(np.uint8(alfa)))
    caja = im.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox()
    if not caja: raise SystemExit(f"{r}: está vacía")
    recortes.append((r.stem, im.crop(caja)))

sueltos = dict(recortes)
for junta in filter(None, a.junta.split(",")):  # uno al lado del otro, a la misma altura
    try: partes = [sueltos[n.strip()] for n in junta.split("+")]
    except KeyError as e: raise SystemExit(f"--junta: no hay ningún símbolo llamado {e}")
    partes = [q.resize((max(1, round(q.width * 400 / max(q.size))), max(1, round(q.height * 400 / max(q.size)))), Image.LANCZOS) for q in partes]
    alto = max(q.height for q in partes); im = Image.new("RGBA", (sum(q.width for q in partes) + 50 * (len(partes) - 1), alto)); x = 0
    for q in partes: im.paste(q, (x, (alto - q.height) // 2)); x += q.width + 50
    recortes.append(("-".join(n.strip() for n in junta.split("+")), im))

for nombre, im in recortes:
    hueco = a.hueco or HUECO[a.caras]
    # El dibujo cabe en un círculo: así no toca los bordes en ninguna forma de cara.
    k = min(L * hueco / max(im.size), L * hueco * 1.18 / (im.width ** 2 + im.height ** 2) ** .5)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    cara = Image.new("RGBA", (L, L)); cara.paste(im, ((L - im.width) // 2, (L - im.height) // 2), im)
    if not a.color:
        m = cara.getchannel("A"); cara = Image.new("RGBA", (L, L), ImageColor.getrgb(a.tinta) + (0,)); cara.putalpha(m)
    cara.save(a.salida / f"{nombre}.webp", lossless=True)
    q = cara.crop(cara.getchannel("A").getbbox()); k = 82 / max(q.size); q = q.resize((max(1, round(q.width * k)), max(1, round(q.height * k))), Image.LANCZOS)
    chat = Image.new("RGBA", (96, 96), (0, 0, 0, 0)); chat.paste(q, ((96 - q.width) // 2, (96 - q.height) // 2)); chat.save(a.salida / f"{nombre}-chat.webp", lossless=True)
    if a.relieve:  # blanco = alto, negro = hundido: el símbolo queda grabado
        m = cara.getchannel("A").filter(ImageFilter.GaussianBlur(1.2)); rel = Image.new("L", (L, L), 255); rel.paste(0, mask=m)
        rel.convert("RGB").save(a.salida / f"{nombre}-relieve.webp", quality=90)
    hechas.append((nombre, cara, chat))

# Prueba: cada cara en grande, y a 24 px como se ve en el chat, sobre el color del dado, claro y oscuro.
W, H = 200, 250; col = min(6, len(hechas)); hoja = Image.new("RGB", (W * col, H * -(-len(hechas) // col)), "#8a8a8a"); d = ImageDraw.Draw(hoja)
for i, (n, c, chat) in enumerate(hechas):
    x, y = i % col * W, i // col * H
    d.rectangle([x + 10, y + 10, x + 190, y + 190], fill=a.fondo); g = c.resize((180, 180), Image.LANCZOS); hoja.paste(g, (x + 10, y + 10), g)
    for j, f in enumerate([a.fondo, "#f2efe6", "#15171a"]):
        d.rectangle([x + 10 + j * 32, y + 196, x + 38 + j * 32, y + 224], fill=f); q = chat.resize((24, 24), Image.LANCZOS); hoja.paste(q, (x + 12 + j * 32, y + 198), q)
    d.text((x + 10, y + 230), n, fill="#000")
hoja.save(a.salida / "prueba.png")
print(f"{len(hechas)} caras en {a.salida}. Mira {a.salida / 'prueba.png'}, compruébalas y borra la prueba antes de publicar.")
