"""Watercolour treatment for flat art layers (scenery cut-outs and character parts).

wash = simplified colour, warped + bled past the line art, pooled (darker) at its edges,
       uneven pigment density, granulation that follows the paper tooth
ink  = the dark line work of the source, kept crisp-ish with dry-brush breaks

python3 watercolor.py demo <layers_dir> <character.png> <out.png>
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

PAPER_RGB = np.array([0.965, 0.94, 0.88])


def _noise(shape, sigma, seed, lo=0.0, hi=1.0):
    """smooth noise in [lo, hi]; generated at reduced res for big sigmas"""
    rs = np.random.default_rng(seed)
    f = max(1, int(sigma // 4))
    small = (max(2, shape[0] // f + 2), max(2, shape[1] // f + 2))
    n = ndi.gaussian_filter(rs.random(small), sigma / f)
    if f > 1:
        n = ndi.zoom(n, (shape[0] / small[0] * 1.0001, shape[1] / small[1] * 1.0001), order=1)
    n = n[:shape[0], :shape[1]]
    n = (n - n.min()) / (np.ptp(n) + 1e-9)
    return lo + n * (hi - lo)


def paper(h, w, seed=1):
    tooth = _noise((h, w), 1.2, seed) * 0.6 + _noise((h, w), 3.5, seed + 1) * 0.4
    fibre = _noise((h, w), 0.7, seed + 2)
    mottle = _noise((h, w), 120, seed + 3)
    shade = 1 - 0.05 * tooth - 0.02 * fibre - 0.03 * mottle
    return PAPER_RGB[None, None, :] * shade[..., None], tooth


def _warp(arr, dx, dy, order=1):
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    co = [yy + dy, xx + dx]
    if arr.ndim == 2:
        return ndi.map_coordinates(arr, co, order=order, mode="nearest")
    return np.stack([ndi.map_coordinates(arr[..., c], co, order=order, mode="nearest")
                     for c in range(arr.shape[2])], -1)


def treat(img, seed=0, s=1.0, bleed=7.0, ink_dark=0.30, simplify=2.6, pool=0.45,
          density=0.92, gran=0.22, tooth=None, keep_ink=True, wash_lift=0.0,
          shade=None, shade_k=0.0, ink_soft=0.0, ink_close=0):
    """img: float RGBA HxWx4 (0..1). returns (wash_rgba, ink_alpha) at same size.
    s = pixel scale of the art (1 = ~1080p character height 800px)"""
    rgb, a = img[..., :3], img[..., 3]
    h, w = a.shape
    lum = rgb @ np.array([0.3, 0.59, 0.11])
    # --- ink: dark line work
    ink = np.clip((ink_dark - lum) / 0.16, 0, 1) * a if keep_ink else np.zeros_like(a)
    breaks = _noise((h, w), 2.2 * s, seed + 11)
    ink *= np.clip((breaks - 0.18) * 3.0, 0.35, 1.0)          # dry-brush breaks
    # --- colour without the lines (normalised blur fills the gaps the lines leave)
    wgt = a * (1 - ink) + 1e-4
    sig = simplify * s
    col = np.stack([ndi.gaussian_filter(rgb[..., c] * wgt, sig) for c in range(3)], -1)
    col /= ndi.gaussian_filter(wgt, sig)[..., None]
    col = 0.55 * col + 0.45 * np.where(ink[..., None] > 0.3, col, rgb)   # keep some local detail
    # --- warp + bleed: the wash is painted a little "off" the drawing
    amp = bleed * s
    dx = (_noise((h, w), 26 * s, seed + 1) - 0.5) * 2 * amp
    dy = (_noise((h, w), 26 * s, seed + 2) - 0.5) * 2 * amp
    dx += amp * 0.35; dy -= amp * 0.2                          # slight mis-registration
    aw = _warp(a, dx, dy)
    col = _warp(col, dx, dy)
    aw = np.clip(ndi.gaussian_filter(aw, 1.4 * s) * 1.25 - 0.1, 0, 1)
    edge_wobble = _noise((h, w), 6 * s, seed + 3)
    aw = np.clip(aw * (0.75 + 0.5 * edge_wobble), 0, 1) * (aw > 0.04)
    # --- pigment density (1 - colour), varied and pooled at the edges
    dens = (1 - col) * density
    mott = _noise((h, w), 40 * s, seed + 4, 0.78, 1.12)
    bloom = _noise((h, w), 14 * s, seed + 5)
    dens *= (mott * (0.92 + 0.16 * bloom))[..., None]
    inner = np.clip((aw - ndi.gaussian_filter(aw, 5 * s)) * 3.2, 0, 1)
    lb = ndi.gaussian_filter(lum, 1.6 * s)
    cedge = np.hypot(ndi.sobel(lb, 0), ndi.sobel(lb, 1))
    cedge = np.clip(cedge / (np.percentile(cedge, 99) + 1e-6), 0, 1)
    dens *= (1 + pool * inner + 0.35 * pool * cedge)[..., None]
    if shade is not None and shade_k > 0:      # painter's cool shadow wash on pale areas
        rim = np.clip((aw - ndi.gaussian_filter(aw, 14 * s)) * 2.2, 0, 1)
        pale = np.clip((col.mean(-1) - 0.55) * 2.5, 0, 1)
        body = (rim * 0.8 + 0.25 * _noise((h, w), 18 * s, seed + 8)) * pale * shade_k
        dens += (1 - np.array(shade))[None, None, :] * body[..., None]
    if tooth is None:
        tooth = _noise((h, w), 1.2, seed + 6)
    dens *= (1 + gran * (tooth - 0.5) * 2 * np.clip(dens.mean(-1) * 2, 0.3, 1))[..., None]
    dens *= (1 - wash_lift)
    if ink_close:                                 # join broken fur strokes into one brush line
        ink = np.maximum(ink * 0.6, ndi.grey_closing(ink, size=(ink_close, ink_close)) * 0.9)
    if ink_soft > 0:
        ink = ndi.gaussian_filter(ink, ink_soft * s)
    wash = np.clip(1 - dens, 0, 1)
    return np.dstack([wash, aw]), ink


def glaze(canvas, wash_rgba, ink=None, opaque=0.0, ink_col=(0.13, 0.10, 0.14), ink_k=0.85):
    """watercolour layering: multiply (transparent glaze); opaque>0 mixes toward normal-over
    so foreground figures stay readable"""
    c, a = wash_rgba[..., :3], wash_rgba[..., 3:4]
    mult = canvas * (1 - a + a * c)
    over = canvas * (1 - a) + c * a
    out = mult * (1 - opaque) + over * opaque
    if ink is not None:
        k = (ink * ink_k)[..., None]
        out = out * (1 - k) + np.array(ink_col)[None, None, :] * k
    return out


def load(p, size=None):
    im = Image.open(p).convert("RGBA")
    if size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255


def demo(layers_dir, char_png, out):
    W, H = 1920, 1080
    canvas, tooth = paper(H, W)
    order = [  # name, seed, opts, opaque
        ("sky", 1, dict(bleed=0, simplify=8, pool=0.15, gran=0.30, keep_ink=False, density=0.85), 0.0),
        ("moon", 2, dict(bleed=3, pool=0.35, keep_ink=False, density=0.5), 1.0),
        ("far", 3, dict(bleed=5, simplify=5, pool=0.5, keep_ink=False, density=0.55), 0.0),
        ("smoke", 4, dict(bleed=12, simplify=10, pool=0.1, keep_ink=False, density=0.5), 0.0),
        ("east", 5, dict(bleed=5, pool=0.55, density=0.75), 0.0),
        ("glow", 6, dict(bleed=0, simplify=12, pool=0.0, keep_ink=False, density=0.75), 0.75),
        ("main", 7, dict(bleed=6, pool=0.6), 0.15),
        ("houses", 8, dict(bleed=4, pool=0.6), 0.2),
        ("fires", 9, dict(bleed=5, pool=0.3, keep_ink=False, density=1.0, gran=0.1), 0.9),
        ("wall", 10, dict(bleed=4, pool=0.5, density=0.85), 0.3),
    ]
    for name, seed, opt, opq in order:
        p = os.path.join(layers_dir, name + ".png")
        if not os.path.exists(p):
            continue
        wash, ink = treat(load(p), seed=seed, tooth=tooth, **opt)
        canvas = glaze(canvas, wash, ink, opaque=opq)
        print(name, end=" ", flush=True)
    # character: placed like the style frames (x=250, scale .46 of the 1200x1800 canvas)
    HS, HX = 0.46, 250
    HY = int(900 - 1668 * HS + 6)
    ch = load(char_png, (int(1200 * HS), int(1800 * HS)))
    full = np.zeros((H, W, 4), np.float32)
    y0, x0 = HY, HX
    hh, ww = ch.shape[:2]
    full[y0:y0 + hh, x0:x0 + ww] = ch[:max(0, min(hh, H - y0))]
    wash, ink = treat(full, seed=21, s=0.8, bleed=9, simplify=2.0, pool=0.55, density=0.95,
                      tooth=tooth, ink_dark=0.2, ink_soft=0.7, ink_close=4, shade=(0.62, 0.6, 0.85), shade_k=0.55)
    canvas = glaze(canvas, wash, ink, opaque=0.72)
    # splatter flecks around the hero (the "flair")
    rs = np.random.default_rng(5)
    yy, xx = np.mgrid[0:H, 0:W]
    spl = np.zeros((H, W), np.float32)
    for _ in range(16):
        cx = HX + ww * rs.uniform(0.0, 1.0) + rs.normal(0, 160)
        cy = HY + hh * rs.uniform(0.7, 1.0) + rs.normal(0, 25)
        r = rs.uniform(1.5, 6) if rs.random() < 0.85 else rs.uniform(8, 14)
        spl = np.maximum(spl, np.clip(r - np.hypot(xx - cx, yy - cy), 0, 1))
    fleck = np.dstack([np.broadcast_to(np.array([0.97, 0.5, 0.2]), (H, W, 3)), spl * 0.5])
    canvas = glaze(canvas, fleck.astype(np.float32))
    Image.fromarray((np.clip(canvas, 0, 1) * 255).astype(np.uint8)).save(out)
    print("->", out)


if __name__ == "__main__":
    if sys.argv[1] == "demo":
        demo(*sys.argv[2:5])
