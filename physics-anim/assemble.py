# Cut the SVG film (out/physics.mp4 + out/sfx.wav) and splice in the Manim inserts and the three.js bridge shots.
#   python3 assemble.py [manim_media_dir]  ->  out/full.mp4
# A 3D shot that hands over to the film ends on the exact film frame, so those joins are plain cuts.
# Other joins fade through black (picture and sound). Every join gets a tiny audio fade against clicks.
import json, subprocess, sys
from pathlib import Path

MEDIA = Path(sys.argv[1] if len(sys.argv) > 1 else "manim/media")
S = json.load(open("out/fx.json"))["story"]
TMP = Path("out/parts"); TMP.mkdir(parents=True, exist_ok=True)
T5, T7, T8, TEC, TE = S["T5"], S["T7"], S["T8"], S["T_END_CARD"], S["T_END"]

# (kind, source, fade_in, fade_out)   film: source = (start, end) in film seconds
PIECES = [
    ("film", (0, 37.7), True, False), ("shot", "lift_m1", False, False), ("manim", "M1Velocity", True, False), ("shot", "out_m1", False, False),
    ("film", (37.7, 60.0), False, False), ("shot", "lift_m2", False, False), ("manim", "M2Vectors", True, False), ("shot", "out_m2", False, False),
    ("film", (60.0, 105.3), False, False), ("shot", "lift_m3", False, False), ("manim", "M3Kinematics", True, False),
    ("shot", "crane", False, False), ("film", (T5 + 0.5, T7), False, False),
    ("shot", "drop", False, False), ("manim", "M4FreeFall", True, False),
    ("shot", "ice", False, False), ("film", (T7 + 1.0, T8), False, False),
    ("shot", "seesaw", False, False), ("film", (T8 + 1.0, TEC - 1.3), False, False),
    ("shot", "lift_m5", False, False), ("manim", "M5Equilibrium", True, False),
    ("film", (TEC, TE), True, False),
]
FADE, CLICK = 0.4, 0.04
ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30",
       "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-ac", "2"]


def run(args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def dur(f):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)], capture_output=True, text=True).stdout)


def filters(d, fin, fout, gain=""):
    v, a = [], [gain] if gain else []
    a.append("apad")
    v.append(f"fade=t=in:st=0:d={FADE}" if fin else "null")
    a.append(f"afade=t=in:st=0:d={FADE if fin else CLICK}")
    if fout: v.append(f"fade=t=out:st={d - FADE:.3f}:d={FADE}")
    a.append(f"afade=t=out:st={d - (FADE if fout else CLICK):.3f}:d={FADE if fout else CLICK}")
    return ",".join(v), ",".join(a)


parts = []
for i, (kind, src, fin, fout) in enumerate(PIECES):
    out = TMP / f"p{i:02d}.mp4"
    if kind == "film":
        a, b = src; d = b - a
        vf, af = filters(d, fin, fout)
        run(["-ss", f"{a:.3f}", "-t", f"{d:.3f}", "-i", "out/physics.mp4", "-ss", f"{a:.3f}", "-t", f"{d:.3f}", "-i", "out/sfx.wav",
             "-map", "0:v", "-map", "1:a", "-t", f"{d:.3f}", "-vf", vf, "-af", af, *ENC, str(out)])
    else:
        if kind == "manim":
            v, w, gain = next(MEDIA.glob(f"videos/*/1080p30/{src}.mp4")), f"out/inserts/{src}.wav", "volume=5dB"
        else:
            v, w, gain = Path(f"out/shots/{src}.mp4"), f"out/shots/{src}.wav", ""
        d = dur(v)
        vf, af = filters(d, fin, fout, gain)
        run(["-i", str(v), "-i", w, "-map", "0:v", "-map", "1:a", "-t", f"{d:.3f}", "-vf", vf, "-af", af, *ENC, str(out)])
    parts.append(out)

(TMP / "list.txt").write_text("".join(f"file '{p.name}'\n" for p in parts))
run(["-f", "concat", "-safe", "0", "-i", str(TMP / "list.txt"), "-c:v", "copy", "-af", "loudnorm=I=-18:TP=-1.5", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "out/full.mp4"])
print("out/full.mp4", round(dur("out/full.mp4"), 1), "s,", len(parts), "pieces")
