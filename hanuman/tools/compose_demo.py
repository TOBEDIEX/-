"""Compose a demo clip: rendered frames + overlays (subtitles, place card, title)
+ narration audio -> mp4.

usage: python3 compose_demo.py <frames_dir> <scene_meta.json> <out.mp4> [render_fps]
"""
import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
frames, meta_p, out = sys.argv[1], sys.argv[2], sys.argv[3]
rfps = float(sys.argv[4]) if len(sys.argv) > 4 else 24
meta = json.load(open(meta_p))
T = json.load(open(os.path.join(ROOT, "story", "audio", "timing.json")))
end_t = (meta["frame_end"] - 1) / 24
shot_t = {s["shot"]: (s["frame"] - 1) / 24 for s in meta["shots"]}

tmp = tempfile.mkdtemp()
# no subtitles while a title card is on screen (the title already says it)
blocked = [(o["t0"], o["t1"]) for o in meta.get("overlays", []) if o.get("kind") == "title"]
spec, items = [], []          # items: (png, t0, t1, fade)
for i, l in enumerate(T["lines"]):
    if l["start"] >= end_t:
        break
    t0, t1 = l["start"], min(l["end"] + 0.25, end_t)
    for b0, b1 in blocked:
        if t0 < b0 < t1:
            t1 = b0
        elif b0 <= t0 < b1:
            t0 = b1
    if t1 - t0 < 0.3:
        continue
    nm = f"sub_{i:03d}"
    spec.append({"name": nm, "kind": "sub", "text": l["text"]})
    items.append((nm, t0, t1, 0.12))
for o in meta.get("overlays", []):
    spec.append({k: v for k, v in o.items() if k not in ("t0", "t1")})
    items.append((o["name"], o["t0"], o["t1"], 0.4))
json.dump(spec, open(os.path.join(tmp, "spec.json"), "w"), ensure_ascii=False)
subprocess.run(["node", os.path.join(HERE, "overlays.js"), os.path.join(tmp, "spec.json"), tmp], check=True)

# frames are numbered by blender frame (1-based); feed them at render fps
files = sorted(f for f in os.listdir(frames) if f.endswith(".png"))
lst = os.path.join(tmp, "frames.txt")
with open(lst, "w") as f:
    for fn in files:
        f.write(f"file '{os.path.join(os.path.abspath(frames), fn)}'\nduration {1 / rfps:.6f}\n")
    f.write(f"file '{os.path.join(os.path.abspath(frames), files[-1])}'\n")
args = ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst]
for nm, *_ in items:
    args += ["-loop", "1", "-framerate", "24", "-i", os.path.join(tmp, nm + ".png")]
args += ["-i", os.path.join(ROOT, "story", "audio", "narration_v1.mp3")]
W, H = 1920, 1080
chain = [f"[0:v]fps=24,scale={W}:{H}:flags=lanczos,format=rgba[v0]"]
prev = "v0"
for k, (nm, t0, t1, fade) in enumerate(items, start=1):
    chain.append(f"[{k}:v]format=rgba,fade=t=in:st={t0:.2f}:d={fade}:alpha=1,"
                 f"fade=t=out:st={max(t1 - fade, t0):.2f}:d={fade}:alpha=1[o{k}]")
    chain.append(f"[{prev}][o{k}]overlay=enable='between(t,{t0:.2f},{t1:.2f})':shortest=1[v{k}]")
    prev = f"v{k}"
chain.append(f"[{prev}]fade=t=in:st=0:d=0.8,fade=t=out:st={end_t - 1.0:.2f}:d=1.0,format=yuv420p[vout]")
aidx = len(items) + 1
chain.append(f"[{aidx}:a]atrim=0:{end_t:.2f},afade=t=out:st={end_t - 1.2:.2f}:d=1.2[aout]")
args += ["-filter_complex", ";".join(chain), "-map", "[vout]", "-map", "[aout]",
         "-t", f"{end_t:.2f}", "-c:v", "libx264", "-crf", "20", "-preset", "medium",
         "-c:a", "aac", "-b:a", "160k", out]
subprocess.run(args, check=True)
print("wrote", out, f"{end_t:.1f}s")
