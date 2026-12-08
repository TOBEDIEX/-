# Cut the SVG film (out/physics.mp4 + out/sfx.wav) at act boundaries and splice in the Manim inserts.
#   python3 assemble.py [manim_media_dir]  ->  out/full.mp4
# Each piece gets a short fade through black (picture and sound), then they are joined with the concat demuxer.
import json, subprocess, sys
from pathlib import Path

MEDIA = Path(sys.argv[1] if len(sys.argv) > 1 else "manim/media")
S = json.load(open("out/fx.json"))["story"]
TMP = Path("out/parts"); TMP.mkdir(parents=True, exist_ok=True)
FADE = 0.45

cuts = [0, 37.7, 60.0, S["T5"], S["T7"], S["T_END_CARD"], S["T_END"]]
inserts = ["M1Velocity", "M2Vectors", "M3Kinematics", "M4FreeFall", "M5Equilibrium"]
ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30",
       "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-ac", "2"]


def run(args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def fades(d, fade_in=True, fade_out=True):
    v, a = [], []
    if fade_in: v.append(f"fade=t=in:st=0:d={FADE}"); a.append(f"afade=t=in:st=0:d={FADE}")
    if fade_out: v.append(f"fade=t=out:st={d - FADE:.3f}:d={FADE}"); a.append(f"afade=t=out:st={d - FADE:.3f}:d={FADE}")
    return ",".join(v) or "null", ",".join(a) or "anull"


parts = []
for i in range(len(cuts) - 1):
    a, b = cuts[i], cuts[i + 1]
    d = b - a
    vf, af = fades(d, fade_in=i > 0, fade_out=i < len(cuts) - 2)
    out = TMP / f"s{i}.mp4"
    run(["-ss", f"{a:.3f}", "-t", f"{d:.3f}", "-i", "out/physics.mp4", "-ss", f"{a:.3f}", "-t", f"{d:.3f}", "-i", "out/sfx.wav",
         "-map", "0:v", "-map", "1:a", "-vf", vf, "-af", af, *ENC, str(out)])
    parts.append(out)
    if i < len(inserts):
        name = inserts[i]
        src = next(MEDIA.glob(f"videos/*/1080p30/{name}.mp4"))
        d2 = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(src)],
                                  capture_output=True, text=True).stdout)
        vf, af = fades(d2)
        out = TMP / f"m{i}.mp4"
        run(["-i", str(src), "-i", f"out/inserts/{name}.wav", "-map", "0:v", "-map", "1:a", "-t", f"{d2:.3f}",
             "-vf", vf, "-af", f"volume=5dB,apad,{af}", *ENC, str(out)])
        parts.append(out)

(TMP / "list.txt").write_text("".join(f"file '{p.name}'\n" for p in parts))
run(["-f", "concat", "-safe", "0", "-i", str(TMP / "list.txt"), "-c:v", "copy", "-af", "loudnorm=I=-18:TP=-1.5", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "out/full.mp4"])
print("out/full.mp4", [str(p) for p in parts])
