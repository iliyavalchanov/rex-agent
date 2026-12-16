#!/bin/zsh
# Make the files in site/assets from the pictures of demo/record.py: `build.sh FOLDER`. The places are for a Rex window of 3024 x 1766 pixels.
set -e
O=${1:a}; D=${0:a:h}; A=$D/../site/assets; V=$O/out
F=(ffmpeg -loglevel error -y)
WEB=(-c:v libx264 -preset slow -pix_fmt yuv420p -movflags +faststart)

if [ -f $O/s0.png ]; then
  cp $O/s0.png $O/s1.png; cp $O/s_api.png $O/s_api1.png
  python3 -B $D/video.py $O $V 1969,165 1932,305 1466,4,1090
  ZONES="zones=15,45,b=0.4/85,116,b=0.4"
  $F -i $V/full.mp4 -vf scale=1920:-2:flags=lanczos $WEB -crf 24 -x264-params $ZONES $A/demo.mp4
  $F -i $V/full.mp4 -vf scale=1440:-2:flags=lanczos $WEB -crf 20 -x264-params $ZONES $A/demo-social.mp4
  $F -i $V/full.mp4 -filter_complex "fps=10,scale=1200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" $A/demo.gif
  $F -i $O/s0.png -vf scale=1920:-2:flags=lanczos -q:v 3 -frames:v 1 $A/poster.jpg
  $F -i $O/s0.png -vf scale=2400:-2:flags=lanczos -frames:v 1 $A/screenshot.png
  $F -i $O/s_api.png -vf scale=2400:-2:flags=lanczos -frames:v 1 $A/screenshot-jump.png
  $F -i $O/s0.png -vf crop=846:750:1702:10 -frames:v 1 $A/list.png
  $F -i $O/s0.png -vf "crop=1692:888:858:4,scale=1200:630:flags=lanczos" -frames:v 1 $A/og.png
  $F -i $O/phone.png -vf crop=1060:784:1480:10 -frames:v 1 $A/marks.png
  $F -i $O/phone.png -vf crop=700:1165:22:80 -frames:v 1 $A/phone-list.png
  $F -i $O/phone.png -vf crop=700:1165:768:80 -frames:v 1 $A/phone-orchestrator.png
fi

# One clip: its name, the part of the picture that it shows, and the frame for the still picture.
clip() {
  python3 - $O $1 $2 <<'P'
import json, sys
folder, name, _ = sys.argv[1:]
frames = json.load(open("%s/%s.json" % (folder, name)))
with open("%s/%s.txt" % (folder, name), "w") as f:
    for frame, seconds in frames:
        f.write("file '%s/%s.png'\nduration %s\n" % (folder, frame, seconds))
    f.write("file '%s/%s.png'\n" % (folder, frames[-1][0]))
P
  $F -f concat -safe 0 -i $O/$1.txt -vf "crop=$2,scale=1400:-2:flags=lanczos,fps=30" $WEB -crf 22 $A/$1.mp4
  $F -i $O/$1-$3.png -vf "crop=$2,scale=1400:-2:flags=lanczos" -q:v 3 -frames:v 1 $A/$1.jpg
}
