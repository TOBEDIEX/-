"""Render frames of a scene .blend (EEVEE).
usage: python3 render_scene.py (or: blender -b --python render_scene.py --) <scene.blend> <out_dir> <frames: 1,50,90 | all | a-b[:step]> [res%] [samples]
Existing frames are skipped, so an interrupted render can be resumed.
"""
import os
import sys
import time

import bpy

# works both as `python3 render_scene.py ...` (bpy module) and
# `blender -b --python render_scene.py -- ...` (Blender app)
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
blend, outdir, fr = argv[0], argv[1], argv[2]
pct = int(argv[3]) if len(argv) > 3 else 100
samples = int(argv[4]) if len(argv) > 4 else None
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
sc = bpy.context.scene
sc.render.resolution_percentage = pct
if samples:
    sc.eevee.taa_render_samples = samples
os.makedirs(outdir, exist_ok=True)
if fr == "all":
    frames = range(sc.frame_start, sc.frame_end + 1)
elif "-" in fr:                       # a-b or a-b:step
    rng, _, step = fr.partition(":")
    a, b = rng.split("-")
    frames = range(int(a), int(b) + 1, int(step or 1))
else:
    frames = [int(x) for x in fr.split(",")]
for f in frames:
    path = os.path.join(outdir, f"{f:05d}.png")
    if os.path.exists(path):
        continue
    t = time.time()
    sc.frame_set(f)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"frame {f} {time.time() - t:.1f}s", flush=True)
