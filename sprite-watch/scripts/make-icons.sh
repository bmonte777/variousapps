#!/usr/bin/env bash
# Regenerates every launcher icon and splash image from assets/icon.svg and assets/icon-foreground.svg.
# Needs rsvg-convert and ImageMagick.
set -euo pipefail
cd "$(dirname "$0")/.."
RES=android/app/src/main/res
BG="#0B0714"
rsvg-convert -w 1024 -h 1024 assets/icon.svg -o assets/icon.png
rsvg-convert -w 1024 -h 1024 assets/icon-foreground.svg -o assets/icon-foreground.png
rsvg-convert -w 256 -h 256 assets/icon.svg -o public/icon.png
for d in "mdpi 48 108" "hdpi 72 162" "xhdpi 96 216" "xxhdpi 144 324" "xxxhdpi 192 432"; do
  set -- $d
  rsvg-convert -w "$2" -h "$2" assets/icon.svg -o "$RES/mipmap-$1/ic_launcher.png"
  convert "$RES/mipmap-$1/ic_launcher.png" \( -size "$2x$2" xc:none -fill white -draw "circle $(( $2 / 2 )),$(( $2 / 2 )) $(( $2 / 2 )),0" \) -alpha set -compose DstIn -composite "$RES/mipmap-$1/ic_launcher_round.png"
  rsvg-convert -w "$3" -h "$3" assets/icon-foreground.svg -o "$RES/mipmap-$1/ic_launcher_foreground.png"
done
splash() { # file width height
  convert -size "$2x$3" "xc:$BG" \( assets/icon-foreground.png -resize "$(( $3 < $2 ? $3 / 3 : $2 / 3 ))x" \) -gravity center -composite "$1"
}
for f in $(find "$RES" -name splash.png); do
  dim=$(identify -format '%wx%h' "$f"); splash "$f" "${dim%x*}" "${dim#*x}"
done
sed -i "s/#[0-9A-Fa-f]\{6\}/$BG/" "$RES/values/ic_launcher_background.xml"
echo "icons done"
