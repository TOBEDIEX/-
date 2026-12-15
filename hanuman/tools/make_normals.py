"""Generate tangent-space normal maps for every cut-out texture so the flat
planes react to real scene lights (2.5D shading).

height = rounded "pillow" bulge from the distance to the silhouette edge
       + fine relief from the painted luminance (fur strands, ornaments)
usage: python3 make_normals.py            -> textures/normal/<part>.png
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
VARIANT = os.environ.get("HANUMAN_VARIANT", "")      # "wc" -> watercolour textures
TEX = os.path.normpath(os.path.join(HERE, "..", "textures_" + VARIANT if VARIANT else "textures"))
OUT = os.path.join(TEX, "normal")
os.makedirs(OUT, exist_ok=True)

# bulge radius in pixels (textures are 3x canvas); flat parts get small radius
RADIUS = {"default": 70, "trident": 14, "eyes_open": 10, "eyes_half": 8, "eyes_closed": 4,
          "irises": 10, "diadem": 18, "collar": 24, "earring": 12, "head_back": 18}
DETAIL = 0.35 if VARIANT == "wc" else 0.9   # painted relief (low for wc: grain is not relief)
# broad dome height as a fraction of the part size (flat props get less)
DOME = {"trident": 0.02, "eyes_open": 0.05, "eyes_half": 0.05, "eyes_closed": 0.0,
        "irises": 0.08, "collar": 0.10, "diadem": 0.06}
STRENGTH = 2.2        # overall slope scale


def build(name):
    im = Image.open(os.path.join(TEX, name + ".png")).convert("RGBA")
    a = np.asarray(im, np.float32) / 255.0
    alpha = a[..., 3]
    inside = alpha > 0.5
    r = RADIUS.get(name, RADIUS["default"])
    d = ndimage.distance_transform_edt(inside)
    x = np.clip(d / r, 0, 1)
    bulge = np.sqrt(1 - (1 - x) ** 2) * r * 0.55       # circular profile, px units
    lum = a[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    relief = lum - ndimage.gaussian_filter(lum, 6)      # high-pass detail
    # broad dome over the whole part so the middle turns towards the light too
    size = min(alpha.shape)
    dome = ndimage.gaussian_filter(inside.astype(np.float32), max(size / 5, 4))
    dome = dome / (dome.max() + 1e-6) * size * DOME.get(name, 0.22)
    h = bulge + dome + relief * 40 * DETAIL
    h = ndimage.gaussian_filter(h, 1.2)
    gy, gx = np.gradient(h)
    nx, ny = -gx * STRENGTH / 10, gy * STRENGTH / 10    # image y is down; normal map y is up
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / ln, ny / ln, nz / ln], -1)
    rgb = ((n * 0.5 + 0.5) * 255).astype(np.uint8)
    rgb[~(alpha > 0.02)] = (128, 128, 255)
    Image.fromarray(rgb, "RGB").save(os.path.join(OUT, name + ".png"), optimize=True)


if __name__ == "__main__":
    names = sorted(f[:-4] for f in os.listdir(TEX) if f.endswith(".png"))
    for nm in names:
        build(nm)
    print("normal maps:", len(names))
