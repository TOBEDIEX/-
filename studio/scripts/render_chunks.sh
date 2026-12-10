#!/bin/bash
# Renders projects/<name>/final.json in frame chunks (resumable), then joins them and lays the mixed audio under.
#   bash scripts/render_chunks.sh projects/order-3am out/order3am <mix.wav> [chunk]
set -e
proj=$1; out=$2; mix=$3; chunk=${4:-400}
total=$(python3 -c "import json;print(sum(s['frames'] for s in json.load(open('$proj/final.json'))['shots']['shots']))")
mkdir -p $out/chunks
FF=$(.venv/bin/python -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())")
for ((a=0; a<total; a+=chunk)); do
  b=$((a+chunk-1)); [ $b -ge $total ] && b=$((total-1))
  f=$out/chunks/$(printf %05d $a).mp4
  [ -f $f ] && continue
  echo "chunk $a-$b of $total  $(date +%T)"
  npx remotion render src/index.ts Final $f.tmp.mp4 --props=$proj/final.json --frames=$a-$b --muted --gl=angle --concurrency=4 \
    --timeout=240000 --crf=16 --browser-executable=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell 2>&1 | grep -v PCFSoft | tail -1
  mv $f.tmp.mp4 $f
done
ls $out/chunks/*.mp4 | sed "s|^|file '$PWD/|;s|$|'|" > $out/chunks/list.txt
$FF -y -v error -f concat -safe 0 -i $out/chunks/list.txt -i $mix -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k $out/final.mp4
echo "done $out/final.mp4 $(date +%T)"
