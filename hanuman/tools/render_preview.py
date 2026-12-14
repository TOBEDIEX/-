"""Render preview frames from hanuman_rig.blend with Cycles (CPU, headless).

usage: python3 render_preview.py <outdir> <action|ALL> [frames e.g. 1,10,20 | all] [res%]
"""
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
outdir, which = sys.argv[1], sys.argv[2]
frames_arg = sys.argv[3] if len(sys.argv) > 3 else "1"
pct = int(sys.argv[4]) if len(sys.argv) > 4 else 50

bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, "hanuman_rig.blend"))
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 6
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 0
sc.cycles.transparent_max_bounces = 64
sc.render.resolution_percentage = pct
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new("bg")
sc.world.color = (0.30, 0.38, 0.52)
sc.render.image_settings.file_format = "PNG"
arm = bpy.data.objects["Hanuman_Rig"]
os.makedirs(outdir, exist_ok=True)

acts = ([a.name for a in bpy.data.actions if a.name != "rest_pose"]
        if which == "ALL" else [which])
for name in acts:
    act = bpy.data.actions[name]
    arm.animation_data.action = act
    if arm.animation_data.action_slot is None and act.slots:
        arm.animation_data.action_slot = act.slots[0]
    start, end = int(act.frame_start), int(act.frame_end)
    if frames_arg == "all":
        frames = range(start, end + 1)
    else:
        frames = [int(x) for x in frames_arg.split(",")]
    for f in frames:
        sc.frame_set(f)
        sc.render.filepath = os.path.join(outdir, f"{name}_{f:03d}.png")
        bpy.ops.render.render(write_still=True)
    print("rendered", name, len(list(frames)))
