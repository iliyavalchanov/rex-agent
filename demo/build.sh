#!/bin/zsh
# Make the files in site/assets from the pictures of demo/record.py: `build.sh FOLDER`. The places are for a Rex window of 3024 x 1766 pixels.
set -e
O=${1:a}; D=${0:a:h}; A=$D/../site/assets; V=$O/out
F=(ffmpeg -loglevel error -y)
WEB=(-c:v libx264 -preset slow -pix_fmt yuv420p -movflags +faststart)

if [ -f $O/s0.png ]; then
  cp $O/s0.png $O/s1.png; cp $O/s_api.png $O/s_api1.png
  python3 -B $D/video.py $O $V 1969,218 1932,414 1366,4,1190
  ZONES="zones=15,45,b=0.4/85,116,b=0.4"
  $F -i $V/full.mp4 -vf scale=1920:-2:flags=lanczos $WEB -crf 24 -x264-params $ZONES $A/demo.mp4
  $F -i $V/full.mp4 -vf scale=1440:-2:flags=lanczos $WEB -crf 20 -x264-params $ZONES $A/demo-social.mp4
  $F -i $V/full.mp4 -filter_complex "fps=10,scale=1200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" $A/demo.gif
  $F -i $O/s0.png -vf scale=1920:-2:flags=lanczos -q:v 3 -frames:v 1 $A/poster.jpg
  $F -i $O/s0.png -vf scale=2400:-2:flags=lanczos -frames:v 1 $A/screenshot.png
  $F -i $O/s_api.png -vf scale=2400:-2:flags=lanczos -frames:v 1 $A/screenshot-jump.png
  $F -i $O/s0.png -vf crop=846:816:1702:10 -frames:v 1 $A/list.png
  $F -i $O/phone.png -vf crop=1060:784:1480:10 -frames:v 1 $A/marks.png
  $F -i $O/phone.png -vf crop=700:1165:22:80 -frames:v 1 $A/phone-list.png
  $F -i $O/phone.png -vf crop=700:1165:768:80 -frames:v 1 $A/phone-orchestrator.png
fi

# One clip: its name, the part of the pictures that it shows, the frame for the still picture, another part for the last frame, and the place in the first two frames where the pointer clicks.
clip() {
  PYTHONPATH=$D python3 -B - $O $1 $2 ${4:-$2} ${5:-} <<'P'
import json, os, subprocess, sys
import video
folder, name, part, last, *click = sys.argv[1:]
with open(os.path.join(folder, name + ".json")) as f:
    frames = json.load(f)
cut = os.path.join(folder, "cut")
os.makedirs(cut, exist_ok=True)
width, height = (int(n) for n in part.split(":")[:2])
size = "%d:%d" % (1400, round(1400 * height / width / 2) * 2)
if click:
    (x, y), steps = video.numbers(click[0]), 24
    for picture, size_of, pixel in (("cursor", (48, 70), video.arrow), ("ring", (120, 120), video.ring)):
        video.png(os.path.join(cut, picture + ".png"), *size_of, pixel)

    def pointed(frame, new, at, ring=False):
        put = [("cursor", at[0] - 4, at[1] - 4)] if not ring else [("ring", at[0] - 60, at[1] - 60), ("cursor", at[0] - 4, at[1] - 4)]
        graph = "".join("[%d]overlay=%d:%d," % (n + 1, left, top) if n == 0 else "null[b];[b][%d]overlay=%d:%d," % (n + 1, left, top) for n, (_, left, top) in enumerate(put))
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(folder, frame + ".png")]
                       + [word for picture, _, _ in put for word in ("-i", os.path.join(cut, picture + ".png"))]
                       + ["-filter_complex", "[0]" + graph + "null", "-frames:v", "1", os.path.join(folder, new + ".png")], check=True)
        return new

    (rest, wait), (picked, hold) = frames[:2]
    path = []
    for n in range(steps + 1):
        u = n / steps
        far = 1 - u * u * (3 - 2 * u)
        path.append([pointed(rest, "%s-move-%02d" % (name, n), (x + 420 * far, y + 520 * far)), 1 / 30])
    path[0][1] = wait - steps / 30
    frames[:2] = path + [[pointed(picked, name + "-over", (x, y)), hold], [pointed(picked, name + "-click", (x, y), True), 0.3]]
with open(os.path.join(folder, name + ".txt"), "w") as f:
    for n, (frame, seconds) in enumerate(frames):
        path = os.path.join(cut, frame + ".png")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(folder, frame + ".png"), "-vf",
                        "crop=%s,scale=%s:flags=lanczos" % (last if n == len(frames) - 1 else part, size), "-frames:v", "1", path], check=True)
        f.write("file '%s'\nduration %s\n" % (path, seconds))
    f.write("file '%s'\n" % path)
P
  $F -f concat -safe 0 -i $O/$1.txt -vf fps=30 $WEB -crf 22 $A/$1.mp4
  $F -i $O/cut/$1-$3.png -q:v 3 -frames:v 1 $A/$1.jpg
}
clip orchestrate 1526:1432:1030:0 039 1526:1432:1030:0 1190,134
clip sessions 1526:716:1030:0 010 2130:1000:0:770
