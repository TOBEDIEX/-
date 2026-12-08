#!/usr/bin/env bash
# Join the rendered shots and the mixed sound into the finished files (out/final/).
#   ep01_16x9.mp4   full episode, landscape (YouTube)
#   ep01_9x16.mp4   full episode, portrait
#   short_9x16.mp4  the YouTube Short (~50 s), opening on the title
# Needs: node render.mjs --aspect h; node render.mjs --aspect v;
#        node render.mjs --aspect v --shots S01 --title-top 3 --name S01t; python3 mix.py full; python3 mix.py short
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out/final
SHOTS=$(python3 -c "import json;print(' '.join(s['id'] for s in json.load(open('out/timeline.json'))['shots']))")
SHORT=$(python3 -c "import mix;print(' '.join(mix.SHORT))")

join() { # $1 list file, $2 audio, $3 output
  ffmpeg -y -loglevel error -f concat -safe 0 -i "$1" -i "$2" -map 0:v -map 1:a -c:v copy \
    -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$3"
  echo "$3 $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$3") s"
}
for a in h v; do
  : > out/list_$a.txt
  for s in $SHOTS; do echo "file '$PWD/out/$a/$s.mp4'" >> out/list_$a.txt; done
done
join out/list_h.txt out/audio_full.wav out/final/ep01_16x9.mp4
join out/list_v.txt out/audio_full.wav out/final/ep01_9x16.mp4
: > out/list_short.txt
for s in $SHORT; do
  f=out/v/$s.mp4; [ "$s" = S01 ] && f=out/v/S01t.mp4
  echo "file '$PWD/$f'" >> out/list_short.txt
done
join out/list_short.txt out/audio_short.wav out/final/short_9x16.mp4
