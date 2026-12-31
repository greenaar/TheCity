#!/bin/bash
# Turns freshly generated textures (tools/gen-*.py write client/assets/tex/*.jpg and *.png) into the WebP files the client loads:
#   <name>.webp    full size, about a third of the bytes
#   s/<name>.webp  512 px, for the ground and the buildings on "low" and "medium" graphics
# Normal maps (*_n.jpg) stay as they are: lossy colour would show as dents. Usage: tools/webp.sh   (needs ffmpeg with libwebp)
set -euo pipefail
cd "$(dirname "$0")/../client/assets/tex"; mkdir -p s
SMALL=" grass meadow forest_floor riverbed sand rock field_soil field_wheat dirt_road cobble snow field_stubble plaster loam timber_frame wood_planks roof_tiles roof_slate roof_thatch roof_shingle stone_wall ashlar brick foliage "
one() {
  local f=$1 n=${1%.*}
  ffmpeg -v error -y -i "$f" -c:v libwebp -quality 84 -compression_level 6 "$n.webp"
  if [[ "$SMALL" == *" $n "* ]]; then ffmpeg -v error -y -i "$f" -vf scale=512:512:flags=lanczos -c:v libwebp -quality 84 -compression_level 6 "s/$n.webp"; fi
  rm "$f"
}
export -f one; export SMALL
find . -maxdepth 1 \( -name '*.jpg' -o -name '*.png' \) ! -name '*_n.jpg' -printf '%f\0' | xargs -0 -r -P 6 -I{} bash -c 'one "$1"' _ {}
du -ch *.webp *_n.jpg | tail -1; du -ch s/*.webp | tail -1
