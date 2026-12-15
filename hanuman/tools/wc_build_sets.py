"""Watercolour the set layers: sets_src/<set>/*.png -> sets_wc/<set>/*.png (+ manifest with blend modes).

modes (how the layer combines in Blender, see scene script):
  base  - sky painted onto paper, opaque
  glaze - transparent watercolour glaze (multiplies what is behind)
  over  - near layers: mostly covers what is behind (opacity `opaque`)
  lift  - light things (moon, fire, glow, glints): painted over / reserved paper, opaque-ish
"""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watercolor as WC

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SRC, DST = os.path.join(ROOT, "sets_src"), os.path.join(ROOT, "sets_wc")
INK = np.array([0.13, 0.10, 0.16])
OPT = {
    "base":  (dict(bleed=0, simplify=8, pool=0.15, gran=0.30, keep_ink=False, density=0.85), 1.0),
    "glaze": (dict(bleed=6, simplify=4, pool=0.5, density=0.7), 0.0),
    "over":  (dict(bleed=5, simplify=2.5, pool=0.6, density=0.9), 0.55),
    "lift":  (dict(bleed=4, simplify=3, pool=0.3, keep_ink=False, density=1.0, gran=0.1), 0.9),
}
SPECIAL = {"smoke": dict(bleed=14, simplify=10, pool=0.1, keep_ink=False, density=0.55),
           "glow": dict(bleed=0, simplify=12, pool=0.0, keep_ink=False, density=0.8),
           "moon": dict(bleed=3, pool=0.35, keep_ink=False, density=0.45)}

man = json.load(open(os.path.join(SRC, "manifest.json")))
only = set(sys.argv[1:])
for set_name, sd in man.items():
    if only and set_name not in only:
        continue
    os.makedirs(os.path.join(DST, set_name), exist_ok=True)
    W, H = sd["size"]
    paper, tooth = WC.paper(H, W, seed=len(set_name))
    for li, L in enumerate(sd["layers"]):
        opt, opaque = OPT[L["mode"]]
        opt = dict(opt, **SPECIAL.get(L["name"], {}))
        L["opaque"] = opaque
        files = [f"{L['name']}_{v}.png" for v in range(L["variants"])] if L["variants"] > 1 else [L["name"] + ".png"]
        for v, fn in enumerate(files):
            img = WC.load(os.path.join(SRC, set_name, fn))
            wash, ink = WC.treat(img, seed=li * 10 + v, s=1.15, tooth=tooth, **opt)
            if L["mode"] == "base":
                rgb = WC.glaze(paper, wash, ink, opaque=0.0)
                out = np.dstack([rgb, np.ones((H, W))])
            else:
                k = (ink * 0.85)[..., None]
                rgb = wash[..., :3] * (1 - k) + INK * k
                out = np.dstack([rgb, np.maximum(wash[..., 3], k[..., 0])])
            Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(os.path.join(DST, set_name, fn))
        print(set_name, L["name"], flush=True)
json.dump(man, open(os.path.join(DST, "manifest.json"), "w"), indent=1)
