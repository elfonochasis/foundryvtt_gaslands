#!/bin/bash
# Fichas (vista cenital) y retratos con Blender: pip install bpy; python3 polyhaven.py; python3 cars.py; python3 props.py; ./a-webp.sh (ImageMagick). Mapas: python3 mapas.py
cd "$(dirname "$0")"; D=../../assets; mkdir -p $D/tokens $D/retratos
for f in out/*-t.png; do n=$(basename $f -t.png); [ $D/tokens/$n.webp -nt $f ] || convert $f \( +clone -background black -shadow 55x5+0+3 \) +swap -background none -layers merge +repage -gravity center -background none -extent $(identify -format '%wx%h' $f) -quality 86 -define webp:alpha-quality=95 $D/tokens/$n.webp; done
for f in out/*-p.png; do n=$(basename $f -p.png); [ $D/retratos/$n.webp -nt $f ] || convert $f -channel A -level 30%,100% +channel -trim +repage -resize 940x700 -background none -gravity center -extent 960x720 -quality 86 $D/retratos/$n.webp; done
# Salpicadero y radio: python3 salpicadero.py green_metal_rust.jpg 72 (textura de Poly Haven, CC0)
if [ -f out/salpicadero.png ]; then
  convert out/paisaje.png -background none -gravity north -extent 1440x800 out/salpicadero.png -composite -quality 84 $D/ui/salpicadero.webp
  convert out/pintura.png -quality 80 $D/ui/pintura.webp; convert out/radio.png -quality 88 $D/ui/radio.webp; convert out/tornillo.png -quality 90 $D/ui/tornillo.webp
fi
