"""Watercolour every rig part: textures/<part>.png -> textures_wc/<part>.png (+ art/parts_wc.json).
Each part is padded so the bled wash is not clipped; bbox grows by the same amount.
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watercolor as WC

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
PARTS = json.load(open(os.path.join(ROOT, "art", "parts.json")))
OUT = os.path.join(ROOT, "textures_wc")
os.makedirs(OUT, exist_ok=True)
SCALE = 3.0            # texture px per canvas unit
S = 4.2                # watercolour pixel scale for these textures
PAD = 60               # px
INK = np.array([0.13, 0.10, 0.16])

info = {}
only = set(sys.argv[1:])
for k, (name, p) in enumerate(PARTS.items()):
    if only and name not in only:
        continue
    im = np.asarray(Image.open(os.path.join(ROOT, "textures", name + ".png")).convert("RGBA")).astype(np.float32) / 255
    im = np.pad(im, ((PAD, PAD), (PAD, PAD), (0, 0)))
    small = name.startswith(("mouth", "eyes", "irises", "brow", "star"))
    wash, ink = WC.treat(im, seed=100 + k, s=S * (0.45 if small else 1.0),
                         bleed=0 if small else 7, simplify=1.6 if small else 2.0,
                         pool=0.5, density=0.95, ink_dark=0.2, ink_soft=0.5, ink_close=0 if small else 11,
                         shade=(0.62, 0.6, 0.85), shade_k=0.0 if small else 0.5)
    kk = (ink * 0.85)[..., None]
    rgb = wash[..., :3] * (1 - kk) + INK * kk
    a = np.maximum(wash[..., 3] * 0.97, kk[..., 0])
    if small:          # facial features must stay put: keep the original silhouette
        a = np.minimum(a, ndi.maximum_filter(im[..., 3], 5))
    out = np.dstack([rgb, a])
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, name + ".png"), optimize=True)
    x0, y0, x1, y1 = p["bbox"]
    d = PAD / SCALE
    info[name] = dict(p, bbox=[x0 - d, y0 - d, x1 + d, y1 + d], px=[out.shape[1], out.shape[0]])
    print(name, end=" ", flush=True)

if not only:
    json.dump(info, open(os.path.join(ROOT, "art", "parts_wc.json"), "w"), indent=1)
print()
