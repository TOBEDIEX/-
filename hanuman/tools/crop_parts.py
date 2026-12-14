"""Crop the full-canvas part renders to their alpha bbox.

usage: python3 crop_parts.py <raw_dir> <scale>
Writes textures/<part>.png and art/parts.json (bbox in canvas units).
"""
import json
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
raw, scale = sys.argv[1], float(sys.argv[2])
PAD = 8

rig = json.load(open(os.path.join(ROOT, "art", "rig.json")))
os.makedirs(os.path.join(ROOT, "textures"), exist_ok=True)
info = {}
for p in rig["parts"]:
    im = Image.open(os.path.join(raw, p["name"] + ".png")).convert("RGBA")
    bb = im.getchannel("A").getbbox()
    x0, y0, x1, y1 = bb
    x0, y0 = max(x0 - PAD, 0), max(y0 - PAD, 0)
    x1, y1 = min(x1 + PAD, im.width), min(y1 + PAD, im.height)
    crop = im.crop((x0, y0, x1, y1))
    crop.save(os.path.join(ROOT, "textures", p["name"] + ".png"), optimize=True)
    info[p["name"]] = {"bbox": [x0 / scale, y0 / scale, x1 / scale, y1 / scale],
                       "px": [crop.width, crop.height]}
    print(p["name"], crop.size)
json.dump(info, open(os.path.join(ROOT, "art", "parts.json"), "w"), indent=1)
