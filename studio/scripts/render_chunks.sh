#!/bin/bash
# Renders projects/<name>/final.json in frame chunks with N separate browsers (each has its own software GPU process,
# which is the bottleneck), resumable; then joins the chunks and lays the mixed audio under.
#   bash scripts/render_chunks.sh projects/order-3am out/order3am <mix.wav> [chunk=200] [workers=3]
proj=$1; out=$2; mix=$3; chunk=${4:-200}; workers=${5:-3}
total=$(python3 -c "import json;print(sum(s['frames'] for s in json.load(open('$proj/final.json'))['shots']['shots']))")
mkdir -p $out/chunks $out/locks
FF=$(.venv/bin/python -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())")
worker() {
  for ((a=0; a<total; a+=chunk)); do
    b=$((a+chunk-1)); [ $b -ge $total ] && b=$((total-1))
    f=$out/chunks/$(printf %05d $a).mp4
    [ -f $f ] && continue
    mkdir $out/locks/$a 2>/dev/null || continue          # another worker has it
    echo "w$1 chunk $a-$b of $total start $(date +%T)"
    for try in 1 2 3; do
      npx remotion render src/index.ts Final $f.tmp.mp4 --props=$proj/final.json --frames=$a-$b --muted --gl=angle --concurrency=1 \
        --timeout=240000 --crf=16 --browser-executable=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell \
        > $out/locks/$a/log.txt 2>&1 && mv $f.tmp.mp4 $f && break
      echo "w$1 chunk $a failed (try $try): $(grep -v PCFSoft $out/locks/$a/log.txt | tail -2 | tr '\n' ' ')"
    done
    echo "w$1 chunk $a-$b done $(date +%T)"
  done
}
for ((w=1; w<=workers; w++)); do worker $w & sleep 20; done
wait
n=$(ls $out/chunks/*.mp4 | wc -l); need=$(( (total + chunk - 1) / chunk ))
[ $n -lt $need ] && { echo "only $n of $need chunks rendered"; exit 1; }
ls $out/chunks/*.mp4 | sed "s|^|file '$PWD/|;s|$|'|" > $out/chunks/list.txt
$FF -y -v error -f concat -safe 0 -i $out/chunks/list.txt -i $mix -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k $out/final.mp4
echo "done $out/final.mp4 $(date +%T)"
