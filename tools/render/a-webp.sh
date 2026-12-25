#!/bin/bash
# Fichas (vista cenital) y retratos con Blender: pip install bpy; python3 cars.py; python3 props.py; ./a-webp.sh (ImageMagick)
cd "$(dirname "$0")"; D=../../assets; mkdir -p $D/tokens $D/retratos
for f in out/*-t.png; do n=$(basename $f -t.png); [ $D/tokens/$n.webp -nt $f ] || convert $f \( +clone -background black -shadow 55x5+0+3 \) +swap -background none -layers merge +repage -gravity center -background none -extent $(identify -format '%wx%h' $f) -quality 88 -define webp:alpha-quality=95 $D/tokens/$n.webp; done
for f in out/*-p.png; do n=$(basename $f -p.png); [ $D/retratos/$n.webp -nt $f ] || convert $f -quality 86 $D/retratos/$n.webp; done
