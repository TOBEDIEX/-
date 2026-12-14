"""Generate the layered Hanuman character art as one SVG.

Every rig part is a <g id="part_NAME"> drawn in the same global canvas
(1200 x 1800 units, y down).  render_parts.js renders each group alone,
crop_parts.py crops it, build_blend.py turns it into a rigged Blender file.

Also writes rig.json: joint positions, bones, parts (bones they follow,
draw order).
"""
import json
import math
import os
import random

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, ".."))
W, H = 1200, 1800

INK = "#2a1f3d"          # main outline
INK2 = "#4b3a66"         # inner detail lines
FUR = "#fbfcff"
FUR_SH = "#c7cfe6"
FUR_DEEP = "#9aa5c9"
SKIN = "#f6ebef"
SKIN_SH = "#ddc3d0"

rnd = random.Random(7)


# --------------------------------------------------------------- geometry
def catmull(points, closed=True, n=12):
    """Catmull-Rom spline through points -> dense polyline (numpy Nx2)."""
    p = np.array(points, float)
    if closed:
        p = np.vstack([p[-1], p, p[0], p[1]])
    else:
        p = np.vstack([p[0], p, p[-1]])
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for t in np.linspace(0, 1, n, endpoint=False):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t +
                              (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                              (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    if not closed:
        out.append(p[-2])
    return np.array(out)


def resample(poly, step, closed=True):
    pts = np.vstack([poly, poly[:1]]) if closed else poly
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    total = cum[-1]
    n = max(int(total / step), 3)
    ts = np.linspace(0, total, n, endpoint=not closed)
    x = np.interp(ts, cum, pts[:, 0])
    y = np.interp(ts, cum, pts[:, 1])
    return np.stack([x, y], 1)


def area(poly):
    x, y = poly[:, 0], poly[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def poly_d(poly, closed=True):
    s = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in poly)
    return s + (" Z" if closed else "")


def smooth_d(points, closed=True, n=10):
    return poly_d(catmull(points, closed, n), closed)


def inside(poly, x, y):
    """ray cast point-in-polygon for many points."""
    xs, ys = poly[:, 0], poly[:, 1]
    x2, y2 = np.roll(xs, -1), np.roll(ys, -1)
    res = np.zeros(len(x), bool)
    for i in range(len(xs)):
        cond = ((ys[i] > y) != (y2[i] > y))
        xi = (x2[i] - xs[i]) * (y - ys[i]) / (y2[i] - ys[i] + 1e-9) + xs[i]
        res ^= cond & (x < xi)
    return res


# --------------------------------------------------------------- fur
def furry_d(points, amp=12, step=11, amp_fn=None, lean=0.45, seed=1, n=14):
    """Closed path with soft fur tufts along the outline."""
    r = random.Random(seed)
    poly = resample(catmull(points, True, n), step)
    if area(poly) < 0:      # make clockwise in screen space (y down)
        poly = poly[::-1]
    m = len(poly)
    d = []
    for i in range(m):
        p = poly[i]
        a, b = poly[i - 1], poly[(i + 1) % m]
        t = b - a
        t /= (np.linalg.norm(t) + 1e-9)
        nrm = np.array([t[1], -t[0]])   # outward for clockwise (y down)
        A = amp if amp_fn is None else amp_fn(p)
        L = A * (0.55 + 0.75 * r.random())
        base1 = p - t * step * 0.5
        base2 = p + t * step * 0.5
        tip = p + nrm * L + t * L * lean * (0.6 + 0.8 * r.random())
        c1 = base1 + nrm * L * 0.55
        c2 = tip - t * L * 0.15 - nrm * L * 0.35
        if i == 0:
            d.append(f"M{base1[0]:.1f},{base1[1]:.1f}")
        else:
            d.append(f"L{base1[0]:.1f},{base1[1]:.1f}")
        if L < 1.5:
            continue
        d.append(f"Q{c1[0]:.1f},{c1[1]:.1f} {tip[0]:.1f},{tip[1]:.1f}")
        d.append(f"Q{c2[0]:.1f},{c2[1]:.1f} {base2[0]:.1f},{base2[1]:.1f}")
    return " ".join(d) + " Z", poly


def strand(x, y, ang, L, w, bend=0.25):
    """tapered fur strand as filled path"""
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    ex, ey = x + dx * L, y + dy * L
    cx, cy = x + dx * L * 0.5 + nx * L * bend, y + dy * L * 0.5 + ny * L * bend
    return (f"M{x - nx * w:.1f},{y - ny * w:.1f} "
            f"Q{cx - nx * w * 0.6:.1f},{cy - ny * w * 0.6:.1f} {ex:.1f},{ey:.1f} "
            f"Q{cx + nx * w * 0.6:.1f},{cy + ny * w * 0.6:.1f} {x + nx * w:.1f},{y + ny * w:.1f} Z")


def fur_strands(poly, count, flow, seed=3, L=(10, 22), w=1.3,
                color=FUR_DEEP, opacity=0.55, margin=6):
    """scatter strands inside polygon; flow(x,y)->angle"""
    r = np.random.default_rng(seed)
    x0, y0 = poly.min(0)
    x1, y1 = poly.max(0)
    xs = r.uniform(x0, x1, count * 4)
    ys = r.uniform(y0, y1, count * 4)
    ok = inside(poly, xs, ys)
    xs, ys = xs[ok][:count], ys[ok][:count]
    paths = []
    for x, y in zip(xs, ys):
        a = flow(x, y) + r.normal(0, 0.18)
        ln = r.uniform(*L)
        paths.append(strand(x, y, a, ln, w * r.uniform(0.7, 1.2),
                            bend=r.normal(0, 0.18)))
    return (f'<path d="{" ".join(paths)}" fill="{color}" '
            f'opacity="{opacity}"/>')


def sparkles(poly, count, seed=5, size=(3, 7)):
    """ขนเพชร: tiny diamond glints"""
    r = np.random.default_rng(seed)
    x0, y0 = poly.min(0)
    x1, y1 = poly.max(0)
    xs = r.uniform(x0, x1, count * 5)
    ys = r.uniform(y0, y1, count * 5)
    ok = inside(poly, xs, ys)
    out = []
    for x, y in list(zip(xs[ok], ys[ok]))[:count]:
        s = r.uniform(*size)
        out.append(f"M{x:.1f},{y - s:.1f} Q{x:.1f},{y:.1f} {x + s * .55:.1f},{y:.1f} "
                   f"Q{x:.1f},{y:.1f} {x:.1f},{y + s:.1f} Q{x:.1f},{y:.1f} {x - s * .55:.1f},{y:.1f} "
                   f"Q{x:.1f},{y:.1f} {x:.1f},{y - s:.1f} Z")
    return (f'<path d="{" ".join(out)}" fill="#ffffff" opacity="0.95" '
            f'filter="url(#glow)"/>'
            f'<path d="{" ".join(out)}" fill="#bfe6ff" opacity="0.6" '
            f'transform="translate(0.6 0.6)"/>')


# --------------------------------------------------------------- ornaments
_uid = [0]


def uid(p="c"):
    _uid[0] += 1
    return f"{p}{_uid[0]}"


def clip_group(clip_d, inner):
    cid = uid("clip")
    return (f'<clipPath id="{cid}"><path d="{clip_d}"/></clipPath>'
            f'<g clip-path="url(#{cid})">{inner}</g>')


def shade_blobs(blobs):
    """blobs: list of (cx,cy,rx,ry,rot,color,opacity)"""
    out = []
    for cx, cy, rx, ry, rot, col, op in blobs:
        out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" '
                   f'transform="rotate({rot} {cx} {cy})" fill="{col}" '
                   f'opacity="{op}" filter="url(#soft)"/>')
    return "".join(out)


def gem(x, y, r, kind="red"):
    g = {"red": "gemR", "green": "gemG", "blue": "gemB"}[kind]
    return (f'<circle cx="{x}" cy="{y}" r="{r * 1.38:.1f}" fill="url(#gold)" '
            f'stroke="{INK}" stroke-width="1.6"/>'
            + "".join(f'<circle cx="{x + r * 1.38 * math.cos(a):.1f}" '
                      f'cy="{y + r * 1.38 * math.sin(a):.1f}" r="{r * 0.2:.1f}" '
                      f'fill="#fff3b8" stroke="#7a4a10" stroke-width="0.6"/>'
                      for a in np.linspace(0, 2 * math.pi, 12, endpoint=False))
            + f'<circle cx="{x}" cy="{y}" r="{r}" fill="url(#{g})" '
            f'stroke="{INK}" stroke-width="1.2"/>'
            f'<ellipse cx="{x - r * .35:.1f}" cy="{y - r * .38:.1f}" rx="{r * .32:.1f}" '
            f'ry="{r * .2:.1f}" fill="#fff" opacity=".85" '
            f'transform="rotate(-30 {x - r * .35:.1f} {y - r * .38:.1f})"/>'
            f'<circle cx="{x + r * .4:.1f}" cy="{y + r * .35:.1f}" r="{r * .1:.1f}" '
            f'fill="#fff" opacity=".6"/>')


def kranok(x, y, s, ang=0, flip=False, fill="url(#gold)"):
    """Thai flame (กนก) motif, base at (x,y), pointing up, height s."""
    sx = -1 if flip else 1
    d = ("M-0.26,0 C-0.40,-0.32 -0.16,-0.58 0.02,-0.78 C0.10,-0.88 0.06,-0.96 "
         "-0.04,-1.02 C0.18,-1.0 0.28,-0.86 0.22,-0.70 C0.32,-0.60 0.36,-0.42 "
         "0.26,-0.26 C0.30,-0.14 0.30,-0.04 0.26,0 Z")
    d2 = "M-0.12,-0.06 C-0.20,-0.30 -0.02,-0.52 0.10,-0.70"
    tr = f'translate({x} {y}) rotate({ang}) scale({sx * s} {s})'
    return (f'<g transform="{tr}"><path d="{d}" fill="{fill}" stroke="{INK}" '
            f'stroke-width="{1.4 / s:.3f}" stroke-linejoin="round"/>'
            f'<path d="{d2}" fill="none" stroke="#fff6c8" '
            f'stroke-width="{1.3 / s:.3f}" stroke-linecap="round" opacity=".9"/>'
            f'<path d="M0.02,-0.30 C0.12,-0.36 0.16,-0.46 0.12,-0.56" fill="none" '
            f'stroke="#8a4f0c" stroke-width="{1.0 / s:.3f}"/></g>')


def flower(x, y, r, petal="url(#gold)", center="red"):
    """ประจำยาม: four petal flower"""
    out = []
    for a in (0, 90, 180, 270):
        out.append(f'<ellipse cx="{x}" cy="{y - r * .55:.1f}" rx="{r * .34:.1f}" '
                   f'ry="{r * .55:.1f}" transform="rotate({a + 45} {x} {y})" '
                   f'fill="{petal}" stroke="{INK}" stroke-width="0.9"/>')
    out.append(gem(x, y, r * 0.28, center) if center else "")
    return "".join(out)


def band(poly_pts, width, beads=True, gems=0, gem_kind="red", seed=0,
         flames=0, flame_size=None, flame_side=-1):
    """gold band along an open centerline"""
    c = catmull(poly_pts, False, 16)
    c = resample(c, 3, closed=False)
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    nrm = np.stack([t[:, 1], -t[:, 0]], 1)
    a = c + nrm * width / 2
    b = c - nrm * width / 2
    outline = np.vstack([a, b[::-1]])
    out = []
    flames_svg = []
    if flames:
        idx = np.linspace(4, len(c) - 5, flames).astype(int)
        fs = flame_size or width * 1.3
        for k, i in enumerate(idx):
            p = c[i] + nrm[i] * width / 2 * flame_side * -1 * -1
            base = c[i] + nrm[i] * (width / 2) * (1 if flame_side < 0 else -1)
            ang = math.degrees(math.atan2(nrm[i][1], nrm[i][0])) + 90
            if flame_side > 0:
                ang += 180
            flames_svg.append(kranok(base[0], base[1], fs, ang, flip=k % 2 == 1))
    out.extend(flames_svg)
    out.append(f'<path d="{poly_d(outline)}" fill="url(#gold)" stroke="{INK}" '
               f'stroke-width="2"/>')
    # inner engraved lines
    for f in (0.28, -0.28):
        l = c + nrm * width * f
        out.append(f'<path d="{poly_d(l, False)}" fill="none" stroke="#8a4f0c" '
                   f'stroke-width="1"/>')
    hl = c + nrm * width * 0.38
    out.append(f'<path d="{poly_d(hl, False)}" fill="none" stroke="#fff7cf" '
               f'stroke-width="1.2" opacity=".9"/>')
    if beads:
        step = max(int(width * 0.9 / 3), 2)
        for i in range(2, len(c) - 2, step):
            p = c[i]
            out.append(f'<circle cx="{p[0]:.1f}" cy="{p[1]:.1f}" r="{width * .14:.1f}" '
                       f'fill="#fff0a8" stroke="#7a4a10" stroke-width=".7"/>')
    if gems:
        idx = np.linspace(0, len(c) - 1, gems + 2)[1:-1].astype(int)
        for k, i in enumerate(idx):
            kind = gem_kind if isinstance(gem_kind, str) else gem_kind[k % len(gem_kind)]
            out.append(gem(c[i][0], c[i][1], width * 0.36, kind))
    return "".join(out)


def outline_path(d, fill, sw=3, extra=""):
    return (f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{sw}" '
            f'stroke-linejoin="round" {extra}/>')


# --------------------------------------------------------------- joints
J = {
    "root": (610, 1668),
    "hips": (600, 930), "spine": (598, 800), "chest": (602, 650),
    "neck": (612, 545), "head": (628, 470), "head_top": (628, 190),
    "shoulder_n": (482, 590), "elbow_n": (450, 812), "wrist_n": (444, 1005),
    "hand_n_end": (444, 1085),
    "shoulder_f": (735, 590), "elbow_f": (772, 800), "wrist_f": (786, 985),
    "hand_f_end": (796, 1070),
    "hip_n": (548, 965), "knee_n": (512, 1232), "ankle_n": (500, 1530),
    "toe_n": (590, 1650),
    "hip_f": (664, 965), "knee_f": (704, 1222), "ankle_f": (724, 1515),
    "toe_f": (808, 1630),
}
TAIL = [(520, 950), (430, 1010), (330, 1000), (262, 920), (240, 810),
        (262, 700), (318, 625), (372, 600)]

BONES = []   # (name, head, tail, parent)


def bone(name, h, t, parent):
    BONES.append((name, list(h), list(t), parent))


bone("root", (610, 1668), (610, 1568), None)
bone("hips", J["hips"], J["spine"], "root")
bone("spine", J["spine"], J["chest"], "hips")
bone("chest", J["chest"], J["neck"], "spine")
bone("neck", J["neck"], J["head"], "chest")
bone("head", J["head"], J["head_top"], "neck")
bone("brow_n", (640, 285), (640, 255), "head")
bone("brow_f", (742, 285), (742, 255), "head")
bone("eye_look", (690, 320), (690, 300), "head")
bone("jaw", (735, 432), (735, 470), "head")
bone("earring", (512, 372), (512, 440), "head")
bone("upperarm_n", J["shoulder_n"], J["elbow_n"], "chest")
bone("forearm_n", J["elbow_n"], J["wrist_n"], "upperarm_n")
bone("hand_n", J["wrist_n"], J["hand_n_end"], "forearm_n")
bone("trident", (444, 1048), (444, 760), "hand_n")
bone("upperarm_f", J["shoulder_f"], J["elbow_f"], "chest")
bone("forearm_f", J["elbow_f"], J["wrist_f"], "upperarm_f")
bone("hand_f", J["wrist_f"], J["hand_f_end"], "forearm_f")
bone("thigh_n", J["hip_n"], J["knee_n"], "hips")
bone("shin_n", J["knee_n"], J["ankle_n"], "thigh_n")
bone("foot_n", J["ankle_n"], J["toe_n"], "shin_n")
bone("thigh_f", J["hip_f"], J["knee_f"], "hips")
bone("shin_f", J["knee_f"], J["ankle_f"], "thigh_f")
bone("foot_f", J["ankle_f"], J["toe_f"], "shin_f")
bone("sash_1", (610, 925), (610, 1035), "hips")
bone("sash_2", (610, 1035), (612, 1150), "sash_1")
prev = "hips"
for i in range(len(TAIL) - 1):
    bone(f"tail_{i + 1}", TAIL[i], TAIL[i + 1], prev)
    prev = f"tail_{i + 1}"
STAR_POS = [(745, 450)] * 4
for i in range(4):
    bone(f"star_{i + 1}", STAR_POS[i], (STAR_POS[i][0], STAR_POS[i][1] - 30), "head")

PARTS = []   # dicts: name, bones, z (draw order index), svg, switch


def part(name, bones, svg, switch=None):
    PARTS.append({"name": name, "bones": bones, "svg": svg, "switch": switch})


# =============================================================== DRAWING
def fur_part(points, flow, amp=11, amp_fn=None, seed=1, strands=140,
             blobs=(), extra_top="", extra_bottom="", spark=10, L=(9, 20)):
    d, poly = furry_d(points, amp=amp, amp_fn=amp_fn, seed=seed)
    inner = (shade_blobs(blobs)
             + fur_strands(poly, strands, flow, seed=seed + 11, L=L)
             + fur_strands(poly, strands // 3, flow, seed=seed + 12, L=L,
                           color="#ffffff", opacity=0.9, w=1.1)
             + extra_bottom)
    return (outline_path(d, "url(#furG)")
            + clip_group(d, inner + sparkles(poly, spark, seed=seed + 3))
            + extra_top)


# ---------------------------------------------------------------- tail
def draw_tail():
    c = catmull(TAIL, False, 18)
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    nrm = np.stack([t[:, 1], -t[:, 0]], 1)
    ws = np.linspace(34, 20, len(c))
    a = c + nrm * ws[:, None] / 2
    b = c - nrm * ws[:, None] / 2
    shape = np.vstack([a, b[::-1]])
    pts = shape[::6].tolist()
    flow = lambda x, y: _tail_flow(c, t, x, y)
    body = fur_part(pts, flow, amp=7, seed=21, strands=160,
                    blobs=[(300, 980, 70, 25, 20, FUR_SH, .8),
                           (245, 820, 18, 80, 0, FUR_SH, .7)], spark=12)
    # tuft
    tip = c[-1]
    tuft = []
    tp = []
    for k in range(16):
        ang = -0.9 + k * 0.17
        L = 42 + 18 * math.sin(k * 1.7)
        tp.append((tip[0] + math.cos(ang) * L, tip[1] + math.sin(ang) * L * 0.8))
    tuft_pts = [(tip[0] - 15, tip[1] - 10)] + tp + [(tip[0] - 15, tip[1] + 12)]
    td, tpoly = furry_d(tuft_pts, amp=10, seed=33)
    tuft.append(outline_path(td, "url(#furG)"))
    tuft.append(clip_group(td, fur_strands(tpoly, 70,
                                           lambda x, y: math.atan2(y - tip[1], x - tip[0]),
                                           seed=34, L=(12, 26))
                           + sparkles(tpoly, 5, seed=35)))
    # gold ring near tip
    ring = band([c[-20] + nrm[-20] * 16, c[-20] - nrm[-20] * 16], 13, beads=False)
    return body + "".join(tuft) + ring


def _tail_flow(c, t, x, y):
    i = np.argmin((c[:, 0] - x) ** 2 + (c[:, 1] - y) ** 2)
    return math.atan2(t[i][1], t[i][0])


# ---------------------------------------------------------------- arms
def limb_shape(p0, p1, w0, w1, bulge=0.0, bulge_at=0.4, cap=True):
    """capsule-ish limb outline from p0 to p1"""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    d = p1 - p0
    L = np.linalg.norm(d)
    t = d / L
    n = np.array([t[1], -t[0]])
    pts = []
    k = 7
    for s in np.linspace(0, 1, k):
        w = w0 + (w1 - w0) * s + bulge * math.exp(-((s - bulge_at) / 0.3) ** 2)
        pts.append(p0 + d * s + n * w / 2)
    # end cap
    for a in np.linspace(0, math.pi, 5)[1:-1]:
        pts.append(p1 + n * math.cos(a) * w1 / 2 + t * math.sin(a) * w1 / 2)
    for s in np.linspace(1, 0, k):
        w = w0 + (w1 - w0) * s + bulge * 0.6 * math.exp(-((s - bulge_at) / 0.3) ** 2)
        pts.append(p0 + d * s - n * w / 2)
    for a in np.linspace(math.pi, 2 * math.pi, 5)[1:-1]:
        pts.append(p0 + n * math.cos(a) * w0 / 2 + t * math.sin(a) * w0 / 2)
    return [tuple(p) for p in pts]


def along(p0, p1):
    a = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
    return lambda x, y: a


def armlet(p0, p1, s, width=20, flames=True):
    """band across limb at fraction s"""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    c = p0 + (p1 - p0) * s
    t = (p1 - p0) / np.linalg.norm(p1 - p0)
    n = np.array([t[1], -t[0]])
    a, b = c + n * width * 1.55, c - n * width * 1.55
    mid = c + t * 4
    svg = band([a.tolist(), mid.tolist(), b.tolist()], width, gems=1,
               gem_kind="green", flames=3 if flames else 0,
               flame_size=width * 1.6)
    return svg


def draw_upperarm(side):
    sh, el = (J["shoulder_n"], J["elbow_n"]) if side == "n" else (J["shoulder_f"], J["elbow_f"])
    pts = limb_shape(sh, el, 92, 62, bulge=18, bulge_at=0.3)
    poly = np.array(pts)
    flow = along(sh, el)
    bl = [(sh[0] + (8 if side == "n" else 20), sh[1] + 120, 25, 90, 0, FUR_SH, .9)]
    top = armlet(sh, el, 0.42, 22)
    # deltoid / bicep line
    mx = (sh[0] + el[0]) / 2
    det = (f'<path d="M{mx + 14},{sh[1] + 40} Q{mx + 26},{sh[1] + 90} {mx + 14},{sh[1] + 140}" '
           f'fill="none" stroke="{INK2}" stroke-width="2" opacity=".55"/>')
    return fur_part(pts, flow, amp=9, seed=40 if side == "n" else 50,
                    strands=120, blobs=bl, extra_top=top, extra_bottom=det, spark=7)


def draw_forearm(side):
    el, wr = (J["elbow_n"], J["wrist_n"]) if side == "n" else (J["elbow_f"], J["wrist_f"])
    pts = limb_shape(el, wr, 64, 46, bulge=16, bulge_at=0.25)
    flow = along(el, wr)
    bl = [(el[0] - 8, el[1] + 90, 16, 80, 0, FUR_SH, .9)]
    # elbow fur tufts
    top = armlet(el, wr, 0.86, 18, flames=False)
    top += armlet(el, wr, 0.74, 10, flames=False)
    return fur_part(pts, flow, amp=10, seed=60 if side == "n" else 70,
                    strands=100, blobs=bl, extra_top=top, spark=6)


def finger(x0, y0, x1, y1, w):
    pts = limb_shape((x0, y0), (x1, y1), w, w * 0.8)
    return outline_path(smooth_d(pts), "url(#skinG)", sw=2.2)


def draw_hand_fist():
    """near hand, fist wrapped around trident staff (staff at x=444)"""
    x, y = J["wrist_n"]
    out = []
    # back of palm
    palm = [(x - 34, y + 2), (x + 30, y), (x + 40, y + 40), (x + 34, y + 78),
            (x - 30, y + 84), (x - 42, y + 46)]
    d, poly = furry_d(palm, amp=4, seed=81)
    out.append(outline_path(d, "url(#furG)"))
    out.append(clip_group(d, shade_blobs([(x - 30, y + 60, 25, 40, 0, FUR_SH, .9)])
                          + fur_strands(poly, 30, lambda a, b: math.pi / 2, seed=82)))
    # curled fingers wrapping staff (four knuckle rows, front)
    for k in range(4):
        yy = y + 40 + k * 15
        out.append(f'<path d="M{x - 38},{yy - 6} Q{x - 46},{yy + 4} {x - 36},{yy + 12} '
                   f'L{x + 24},{yy + 12} Q{x + 34},{yy + 3} {x + 24},{yy - 6} Z" '
                   f'fill="url(#skinG)" stroke="{INK}" stroke-width="2.2"/>')
        out.append(f'<path d="M{x - 6},{yy - 4} L{x - 6},{yy + 10}" stroke="{SKIN_SH}" '
                   f'stroke-width="1.6"/>')
        out.append(f'<ellipse cx="{x + 18}" cy="{yy + 2}" rx="5" ry="4" fill="#e9b9c5" '
                   f'stroke="{INK2}" stroke-width="1"/>')
    # thumb over fingers
    out.append(f'<path d="M{x + 30},{y + 22} Q{x + 6},{y + 30} {x - 26},{y + 38} '
               f'Q{x - 36},{y + 46} {x - 24},{y + 52} Q{x + 8},{y + 50} {x + 36},{y + 44} Z" '
               f'fill="url(#skinG)" stroke="{INK}" stroke-width="2.4"/>')
    out.append(f'<ellipse cx="{x - 22}" cy="{y + 45}" rx="6" ry="4.5" fill="#e9b9c5" '
               f'stroke="{INK2}" stroke-width="1"/>')
    return "".join(out)


def draw_hand_open():
    x, y = J["wrist_f"]
    out = []
    palm = [(x - 24, y + 2), (x + 26, y + 4), (x + 34, y + 46), (x + 26, y + 74),
            (x - 22, y + 74), (x - 32, y + 40)]
    fingers = []
    for k, (dx, L) in enumerate([(-18, 62), (-4, 70), (10, 66), (22, 54)]):
        fingers.append(finger(x + dx, y + 64, x + dx + 4 + k * 2, y + 64 + L, 14))
    out.extend(fingers)
    d, poly = furry_d(palm, amp=4, seed=91)
    out.append(outline_path(d, "url(#furG)"))
    out.append(clip_group(d, shade_blobs([(x + 25, y + 50, 18, 35, 0, FUR_SH, .9)])
                          + fur_strands(poly, 30, lambda a, b: math.pi / 2, seed=92)))
    # thumb (in front, pointing forward-right)
    out.append(finger(x - 20, y + 36, x - 34, y + 92, 16))
    return "".join(out)


# ---------------------------------------------------------------- legs
def pant_leg(p0, p1, w0, w1, seed):
    pts = limb_shape(p0, p1, w0, w1, bulge=10, bulge_at=0.3)
    d = smooth_d(pts)
    poly = catmull(pts)
    folds = []
    r = random.Random(seed)
    for k in range(6):
        s = 0.15 + k * 0.13
        cx = p0[0] + (p1[0] - p0[0]) * s + r.uniform(-25, 25)
        cy = p0[1] + (p1[1] - p0[1]) * s
        folds.append(f'<path d="M{cx - 20},{cy} Q{cx},{cy + 14} {cx + 24},{cy + 4}" '
                     f'fill="none" stroke="#5a0715" stroke-width="2.4" opacity=".55"/>')
    inner = (f'<rect x="0" y="0" width="{W}" height="{H}" fill="url(#patRed)"/>'
             + shade_blobs([(p0[0] - w0 / 2 + 10, (p0[1] + p1[1]) / 2, 22, 160, 0, "#3a0410", .55),
                            (p0[0] + w0 / 2 - 8, (p0[1] + p1[1]) / 2, 10, 140, 0, "#ff8a8a", .35)])
             + "".join(folds))
    hem = band([(p1[0] - w1 / 2 - 4, p1[1] - 16), (p1[0], p1[1] - 6),
                (p1[0] + w1 / 2 + 4, p1[1] - 14)], 26, gems=3,
               gem_kind=["red", "green", "red"])
    # little lace fringe under hem
    fringe = "".join(
        kranok(p1[0] - w1 / 2 + 6 + i * (w1 - 6) / 5, p1[1] + 4, 16, 180, flip=i % 2)
        for i in range(6))
    return outline_path(d, "#a3142a") + clip_group(d, inner) + fringe + hem


def draw_thigh(side):
    hp, kn = (J["hip_n"], J["knee_n"]) if side == "n" else (J["hip_f"], J["knee_f"])
    return pant_leg(hp, (kn[0], kn[1] + 14), 116, 104, seed=1 if side == "n" else 2)


def draw_shin(side):
    kn, an = (J["knee_n"], J["ankle_n"]) if side == "n" else (J["knee_f"], J["ankle_f"])
    pts = limb_shape(kn, an, 74, 48, bulge=22, bulge_at=0.3)
    top = armlet(kn, an, 0.9, 20, flames=False)
    top += armlet(kn, an, 0.82, 9, flames=False)
    return fur_part(pts, along(kn, an), amp=10, seed=100 if side == "n" else 110,
                    strands=120,
                    blobs=[(kn[0] - 22, kn[1] + 160, 16, 120, 0, FUR_SH, .9)],
                    extra_top=top, spark=8)


def toe(x0, y0, x1, y1, w):
    pts = limb_shape((x0, y0), (x1, y1), w, w * 0.78)
    nail = (f'<ellipse cx="{x1 - 3:.1f}" cy="{y1 - w * .18:.1f}" rx="{w * .32:.1f}" '
            f'ry="{w * .22:.1f}" fill="#e9b9c5" stroke="{INK2}" stroke-width="1"/>')
    knuck = (f'<path d="M{(x0 + x1) / 2:.1f},{(y0 + y1) / 2 - w * .45:.1f} '
             f'q3,{w * .3:.1f} 0,{w * .6:.1f}" stroke="{SKIN_SH}" stroke-width="1.6" fill="none"/>')
    return outline_path(smooth_d(pts), "url(#skinG)", sw=2.2) + knuck + nail


def draw_foot(side):
    an, to = (J["ankle_n"], J["toe_n"]) if side == "n" else (J["ankle_f"], J["toe_f"])
    ax, ay = an
    tx, ty = to
    gy = ty + 18          # ground line
    out = []
    # opposable big toe (behind, pointing forward)
    out.append(toe(ax + 4, gy - 22, ax + 46, gy - 6, 22))
    heel = [(ax - 32, ay - 12), (ax + 30, ay - 14), (ax + 44, ay + 36),
            (tx - 34, gy - 56), (tx - 18, gy - 30), (tx - 34, gy - 6),
            (ax + 10, gy - 2), (ax - 34, gy - 8), (ax - 44, gy - 40),
            (ax - 40, ay + 40)]
    d, poly = furry_d(heel, amp=7, seed=120 if side == "n" else 130)
    out.append(outline_path(d, "url(#furG)"))
    out.append(clip_group(d, shade_blobs([(ax, gy - 6, 80, 16, 0, FUR_SH, 1),
                                          (ax - 30, ay + 60, 14, 50, 0, FUR_SH, .8)])
                          + fur_strands(poly, 70, lambda x, y: 0.6, seed=121)
                          + sparkles(poly, 4, seed=122)))
    # four long toes, front ones overlapping
    for k in range(4):
        y = gy - 44 + k * 11
        out.append(toe(tx - 46 + k * 4, y, tx + 8 - k * 10, y + 14 + k * 2, 19 - k))
    return "".join(out)


# ---------------------------------------------------------------- torso
TORSO = [(560, 515), (612, 505), (668, 512), (716, 538), (760, 570),
         (774, 620), (748, 680), (722, 722), (710, 800), (700, 880),
         (706, 960), (660, 990), (600, 998), (540, 990), (500, 962),
         (508, 880), (498, 800), (486, 722), (456, 672), (446, 612),
         (470, 558), (514, 532)]


def draw_torso():
    def flow(x, y):
        return math.pi / 2 + (600 - x) * 0.004

    poly_s = catmull(TORSO)
    muscles = []
    # pecs
    muscles.append(shade_blobs([(568, 708, 52, 14, 6, FUR_DEEP, .75),
                                (690, 702, 34, 12, -8, FUR_DEEP, .7),
                                (600, 800, 16, 90, 0, FUR_SH, .8),
                                (540, 640, 40, 50, 0, "#ffffff", .9)]))
    muscles.append(f'<path d="M512,640 Q548,712 604,706 Q640,700 652,652" fill="none" '
                   f'stroke="{INK2}" stroke-width="3.4" opacity=".7" stroke-linecap="round"/>')
    muscles.append(f'<path d="M652,652 Q676,706 726,690" fill="none" stroke="{INK2}" '
                   f'stroke-width="3.2" opacity=".7" stroke-linecap="round"/>')
    muscles.append(f'<path d="M478,600 Q470,650 492,690" fill="none" stroke="{INK2}" '
                   f'stroke-width="2.6" opacity=".55" stroke-linecap="round"/>')
    # abs
    for k in range(3):
        y = 735 + k * 52
        muscles.append(f'<path d="M566,{y} Q584,{y + 10} 598,{y + 4} M602,{y + 4} '
                       f'Q616,{y + 10} 632,{y - 2}" fill="none" '
                       f'stroke="{INK2}" stroke-width="2.6" opacity=".6" stroke-linecap="round"/>')
    muscles.append('<path d="M600,712 Q596,800 600,880" fill="none" '
                   f'stroke="{INK2}" stroke-width="2.6" opacity=".6"/>')
    muscles.append(f'<path d="M540,720 Q560,800 548,880" fill="none" stroke="{INK2}" '
                   f'stroke-width="2" opacity=".4"/>')
    blobs = [(495, 760, 30, 200, 0, FUR_SH, .95), (580, 712, 60, 18, 8, FUR_SH, .7),
             (690, 760, 22, 160, 0, "#e7ecfa", .8), (610, 530, 80, 22, 0, FUR_SH, .9)]
    body = fur_part(TORSO, flow, amp=9, seed=200, strands=320, blobs=blobs,
                    extra_bottom="".join(muscles), spark=22)
    # สังวาล: crossing chains
    s1 = band([(495, 600), (560, 720), (618, 820), (670, 905)], 13, gems=3,
              gem_kind=["red", "green", "red"])
    s2 = band([(735, 605), (690, 720), (618, 820), (545, 905)], 13, gems=3,
              gem_kind=["green", "red", "green"])
    clasp = (f'<circle cx="618" cy="820" r="26" fill="url(#gold)" stroke="{INK}" '
             f'stroke-width="2"/>' + flower(618, 820, 34, center="red"))
    return body + s2 + s1 + clasp


def draw_neck():
    pts = [(568, 450), (660, 450), (672, 560), (560, 560)]
    return fur_part(pts, lambda x, y: math.pi / 2, amp=6, seed=210, strands=50,
                    blobs=[(600, 540, 60, 18, 0, FUR_DEEP, .8)], spark=3)


def draw_collar():
    """กรองคอ: crescent jeweled collar lying on the chest"""
    out = []
    shape = [(490, 566), (550, 584), (612, 594), (676, 584), (738, 566),
             (764, 598), (736, 638), (676, 668), (612, 680), (549, 668),
             (488, 638), (462, 600)]
    bottom = catmull([(488, 638), (549, 668), (612, 680), (676, 668), (736, 638)], False, 12)
    bottom = resample(bottom, 26, closed=False)
    tt = np.gradient(bottom, axis=0)
    for k, (p, t) in enumerate(zip(bottom, tt)):
        ang = math.degrees(math.atan2(t[1], t[0]))
        out.append(kranok(p[0], p[1] - 6, 34, ang + 180, flip=k % 2))
    d = smooth_d(shape)
    out.append(outline_path(d, "url(#gold)", sw=2.6))
    inlay = [(506, 592), (560, 606), (612, 614), (664, 606), (720, 592),
             (726, 616), (670, 640), (612, 652), (554, 640), (500, 616)]
    di = smooth_d(inlay)
    out.append(f'<path d="{di}" fill="#9e1028" stroke="#5a0715" stroke-width="1.6"/>')
    out.append(clip_group(di, shade_blobs([(612, 600, 120, 10, 0, "#3a0410", .6)])))
    mid = resample(catmull([(508, 604), (560, 622), (612, 632), (664, 622), (718, 604)],
                           False, 12), 26, closed=False)
    for k, p in enumerate(mid):
        out.append(gem(p[0], p[1], 7.5, "green" if k % 2 else "red"))
    for p in resample(catmull(shape), 11):
        out.append(f'<circle cx="{p[0]:.1f}" cy="{p[1]:.1f}" r="3" fill="#fff2b0" '
                   f'stroke="#7a4a10" stroke-width=".7"/>')
    # pendant
    out.append(f'<path d="M596,676 Q612,668 628,676 Q632,710 612,730 Q592,710 596,676 Z" '
               f'fill="url(#gold)" stroke="{INK}" stroke-width="2"/>')
    out.append(gem(612, 700, 11, "red"))
    out.append(kranok(612, 728, 26, 180))
    return "".join(out)


def draw_hipwrap():
    """สนับเพลา seat + belt + ชายแครง side flaps"""
    out = []
    seat = [(505, 880), (700, 880), (712, 970), (690, 1030), (612, 1050),
            (530, 1030), (496, 970)]
    d = smooth_d(seat)
    out.append(outline_path(d, "#a3142a"))
    out.append(clip_group(d, f'<rect width="{W}" height="{H}" fill="url(#patRed)"/>'
                          + shade_blobs([(520, 990, 30, 80, 0, "#3a0410", .5),
                                         (612, 1040, 90, 16, 0, "#3a0410", .5)])))
    # side flaps (ชายแครง)
    for x0, fl in ((520, True), (688, False)):
        sx = -1 if fl else 1
        flap = [(x0 - 24, 905), (x0 + 24, 905), (x0 + 30 * sx + 10, 1000),
                (x0 + 6 * sx, 1050), (x0 - 18 * sx, 1000)]
        fd = smooth_d(flap)
        out.append(outline_path(fd, "#1f6e4a", sw=2.4))
        out.append(clip_group(fd, f'<rect width="{W}" height="{H}" fill="url(#patGreen)"/>'))
        out.append(f'<path d="{fd}" fill="none" stroke="url(#gold)" stroke-width="7"/>'
                   f'<path d="{fd}" fill="none" stroke="{INK}" stroke-width="1.4"/>')
    # belt (ปั้นเหน่ง)
    out.append(band([(500, 900), (600, 912), (706, 898)], 30, gems=4,
                    gem_kind=["green", "red", "red", "green"]))
    out.append(f'<ellipse cx="610" cy="910" rx="46" ry="34" fill="url(#gold)" '
               f'stroke="{INK}" stroke-width="2.5"/>')
    for a in range(0, 360, 30):
        x = 610 + 46 * math.cos(math.radians(a))
        y = 910 + 34 * math.sin(math.radians(a))
        out.append(kranok(x, y, 14, a + 90))
    out.append(f'<ellipse cx="610" cy="910" rx="46" ry="34" fill="url(#gold)" '
               f'stroke="{INK}" stroke-width="2.5"/>')
    out.append(f'<ellipse cx="610" cy="910" rx="34" ry="24" fill="none" '
               f'stroke="#8a4f0c" stroke-width="1.5"/>')
    out.append(gem(610, 910, 16, "red"))
    return "".join(out)


def draw_sash():
    """ชายไหว: hanging front panel"""
    out = []
    pts = [(578, 930), (644, 930), (650, 1080), (640, 1160), (612, 1190),
           (584, 1160), (574, 1080)]
    d = smooth_d(pts, n=8)
    out.append(outline_path(d, "#a3142a"))
    inner = (f'<rect width="{W}" height="{H}" fill="url(#patRed)"/>'
             + flower(612, 1000, 30, center="green") + flower(612, 1090, 26, center="red")
             + shade_blobs([(582, 1060, 10, 120, 0, "#3a0410", .5)]))
    out.append(clip_group(d, inner))
    out.append(f'<path d="{d}" fill="none" stroke="url(#gold)" stroke-width="10"/>'
               f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="1.6"/>')
    out.append(kranok(612, 1185, 40, 180))
    out.append(gem(612, 1150, 9, "green"))
    return "".join(out)


# ---------------------------------------------------------------- head
HEAD_OUT = [(612, 168), (686, 172), (748, 210), (782, 272), (800, 340),
            (812, 412), (792, 470), (744, 506), (684, 512), (626, 496),
            (560, 474), (506, 440), (468, 386), (470, 318), (494, 244),
            (548, 186)]
MASK = [(604, 252), (650, 246), (690, 280), (728, 250), (772, 270), (796, 320),
        (804, 370), (806, 418), (784, 466), (738, 494), (676, 494), (626, 468),
        (598, 420), (588, 350), (590, 292)]


def mask_amp(p):
    x, y = p
    if x > 700 and y > 330:
        return 0.0
    return -9.0


def draw_head_back():
    """กรรเจียก: ear-wing ornament behind head"""
    out = []
    pts = [(520, 250), (470, 200), (420, 190), (446, 230), (398, 238), (440, 268),
           (404, 300), (470, 300), (510, 320)]
    d = smooth_d(pts, n=8)
    out.append(outline_path(d, "url(#gold)", sw=2.6))
    for k, (x, y, a) in enumerate([(430, 196, -60), (410, 240, -95), (414, 296, -125)]):
        out.append(kranok(x, y, 34, a, flip=k % 2))
    out.append(f'<path d="M505,262 Q460,240 430,225 M505,280 Q455,270 420,262 '
               f'M505,298 Q460,296 425,295" stroke="#8a4f0c" stroke-width="2" fill="none"/>')
    out.append(gem(482, 262, 10, "green"))
    return "".join(out)


def head_amp(p):
    x, y = p
    if x > 735 and y > 300:
        return 1.0          # bare muzzle
    if y > 400 and x < 600:
        return 22           # jowl tufts
    if x < 520:
        return 16
    return 10


def draw_head():
    out = []
    d, poly = furry_d(HEAD_OUT, amp_fn=head_amp, seed=300, lean=0.6)
    out.append(outline_path(d, "url(#furG)", sw=3.2))

    def flow(x, y):
        return math.atan2(y - 340, x - 650)

    inner = (shade_blobs([(520, 400, 60, 90, 0, FUR_SH, .95),
                          (600, 470, 90, 30, 0, FUR_SH, .9),
                          (560, 200, 70, 30, -20, "#ffffff", .9)])
             + fur_strands(poly, 260, flow, seed=301, L=(10, 24))
             + fur_strands(poly, 90, flow, seed=302, L=(10, 22), color="#fff",
                           opacity=.9, w=1.1)
             + sparkles(poly, 14, seed=303))
    out.append(clip_group(d, inner))

    # face mask (skin)
    md, _ = furry_d(MASK, amp_fn=mask_amp, seed=305, step=9, lean=0.3)
    out.append(outline_path(md, "url(#skinG)", sw=2.2))
    mask_inner = shade_blobs([(600, 400, 30, 70, 0, SKIN_SH, .9),
                              (700, 480, 80, 20, 0, SKIN_SH, .8),
                              (770, 300, 30, 30, 0, "#fff", .7),
                              (690, 360, 22, 40, 0, SKIN_SH, .6)])
    # khon style ornamental lining around brow & eyes
    lin = (f'<path d="M588,300 Q620,262 668,268 Q700,276 712,300 Q728,272 760,270 '
           f'Q786,276 796,306" fill="none" stroke="#c8102e" stroke-width="5" '
           f'stroke-linecap="round"/>'
           f'<path d="M588,300 Q620,262 668,268 Q700,276 712,300 Q728,272 760,270 '
           f'Q786,276 796,306" fill="none" stroke="url(#gold)" stroke-width="2.2" '
           f'transform="translate(0 -6)"/>'
           f'<path d="M600,370 Q640,392 680,368" fill="none" stroke="#c8102e" '
           f'stroke-width="2.4" opacity=".8"/>'
           f'<path d="M712,360 Q740,382 772,360" fill="none" stroke="#c8102e" '
           f'stroke-width="2" opacity=".8"/>'
           f'<path d="M694,250 Q704,232 714,250 Q704,262 694,250 Z" fill="#1aa55a" '
           f'stroke="{INK}" stroke-width="1.2"/>')
    # muzzle
    muz = (f'<path d="M700,380 Q760,360 806,392 Q818,440 790,470 Q740,492 690,470 '
           f'Q672,430 700,380 Z" fill="#fffafb" opacity=".95" filter="url(#soft)"/>'
           f'<path d="M688,372 Q668,420 690,470" fill="none" stroke="{SKIN_SH}" '
           f'stroke-width="9" opacity=".8" filter="url(#soft)"/>'
           f'<path d="M694,388 Q680,424 696,460" fill="none" stroke="#c9a7b8" '
           f'stroke-width="2.4" stroke-linecap="round"/>'
           f'<path d="M776,398 Q778,414 772,426" fill="none" stroke="{SKIN_SH}" '
           f'stroke-width="3" stroke-linecap="round"/>'
           f'<ellipse cx="740" cy="488" rx="46" ry="12" fill="{SKIN_SH}" opacity=".8" '
           f'filter="url(#soft)"/>')
    # nose bridge + nostrils
    nose = (f'<path d="M704,312 Q722,350 762,372" fill="none" stroke="{SKIN_SH}" '
            f'stroke-width="5" stroke-linecap="round"/>'
            f'<path d="M760,378 Q774,368 790,374 Q796,388 784,394 Q770,398 760,390 Z" '
            f'fill="#e7b3c2" stroke="{INK}" stroke-width="2"/>'
            f'<path d="M768,388 q4,-6 9,-1" fill="none" stroke="{INK}" stroke-width="2.6" '
            f'stroke-linecap="round"/>'
            f'<path d="M782,388 q3,-5 7,0" fill="none" stroke="{INK}" stroke-width="2.4" '
            f'stroke-linecap="round"/>'
            f'<ellipse cx="772" cy="374" rx="6" ry="3" fill="#fff" opacity=".8"/>')
    # cheek blush & whisker dots
    cheek = (f'<ellipse cx="640" cy="418" rx="34" ry="18" fill="#f2a6bb" opacity=".45" '
             f'filter="url(#soft)"/>'
             + "".join(f'<circle cx="{650 + i * 12}" cy="{430 + (i % 2) * 6}" r="2" '
                       f'fill="{INK2}" opacity=".5"/>' for i in range(4)))
    # eye sockets shading
    sock = shade_blobs([(648, 322, 44, 34, 0, SKIN_SH, .8),
                        (742, 318, 30, 30, 0, SKIN_SH, .8)])
    out.append(clip_group(md, mask_inner + sock + muz + cheek + lin))
    out.append(nose)
    # ear (near side)
    ear = (f'<path d="M520,300 Q474,282 462,330 Q456,382 506,392 Q520,370 512,350 '
           f'Q500,330 520,318 Z" fill="url(#skinG)" stroke="{INK}" stroke-width="2.6"/>'
           f'<path d="M506,312 Q478,318 478,346 Q482,370 502,374" fill="none" '
           f'stroke="#d79aae" stroke-width="5" stroke-linecap="round"/>')
    out.append(ear)
    return "".join(out)


def draw_diadem():
    """กระบังหน้า: forehead diadem with kranok crest"""
    out = []
    c = [(500, 262), (540, 222), (612, 200), (690, 206), (752, 232), (780, 262)]
    # crest flames on top
    cc = catmull(c, False, 20)
    cc = resample(cc, 22, closed=False)
    for k, p in enumerate(cc[1:-1]):
        tilt = (p[0] - 640) * 0.18
        size = 40 + 18 * math.exp(-((p[0] - 690) / 60) ** 2)
        out.append(kranok(p[0], p[1] - 6, size, tilt, flip=p[0] < 690))
    out.append(band(c, 26, gems=5, gem_kind=["green", "red", "green", "red", "green"]))
    # central jewel medallion
    out.append(f'<path d="M690,160 Q712,190 706,214 Q690,230 674,214 Q668,190 690,160 Z" '
               f'fill="url(#gold)" stroke="{INK}" stroke-width="2"/>')
    out.append(gem(690, 200, 11, "red"))
    out.append(gem(690, 172, 6, "green"))
    return "".join(out)


def draw_earring():
    """กุณฑล"""
    x, y = 512, 380
    out = [f'<path d="M{x},{y - 8} L{x},{y + 18}" stroke="url(#gold)" stroke-width="5"/>']
    out.append(gem(x, y + 26, 9, "green"))
    out.append(f'<path d="M{x - 18},{y + 44} Q{x},{y + 34} {x + 18},{y + 44} '
               f'Q{x + 16},{y + 80} {x},{y + 100} Q{x - 16},{y + 80} {x - 18},{y + 44} Z" '
               f'fill="url(#gold)" stroke="{INK}" stroke-width="2"/>')
    out.append(gem(x, y + 62, 8, "red"))
    out.append(kranok(x, y + 98, 20, 180))
    return "".join(out)


EYE_N = (648, 322)
EYE_F = (742, 318)


def eye_shape(cx, cy, rx, ry, angry=6):
    return (f"M{cx - rx},{cy + 2} Q{cx - rx * .4},{cy - ry - angry * .3} {cx + rx * .2},{cy - ry + angry * .4} "
            f"Q{cx + rx * .8},{cy - ry * .7 + angry} {cx + rx},{cy + 1} "
            f"Q{cx + rx * .4},{cy + ry} {cx - rx * .1},{cy + ry * .9} "
            f"Q{cx - rx * .7},{cy + ry * .8} {cx - rx},{cy + 2} Z")


def draw_eyes_open():
    out = []
    for (cx, cy), rx, ry in ((EYE_N, 34, 26), (EYE_F, 24, 24)):
        d = eye_shape(cx, cy, rx, ry)
        out.append(f'<path d="{d}" fill="#fffdf6" stroke="{INK}" stroke-width="3.2"/>')
        out.append(clip_group(d, shade_blobs([(cx, cy - ry, rx, ry * .5, 0, "#c9c3dd", .9)])))
        # upper lid thick line + red liner (khon)
        out.append(f'<path d="M{cx - rx - 4},{cy + 2} Q{cx - rx * .4},{cy - ry - 3} '
                   f'{cx + rx * .2},{cy - ry + 3} Q{cx + rx * .8},{cy - ry * .7 + 6} '
                   f'{cx + rx + 6},{cy - 2}" fill="none" stroke="{INK}" stroke-width="6" '
                   f'stroke-linecap="round"/>')
        out.append(f'<path d="M{cx + rx},{cy} l14,-10" stroke="#c8102e" stroke-width="3.5" '
                   f'stroke-linecap="round"/>')
    return "".join(out)


def draw_irises():
    out = []
    for (cx, cy), r in ((EYE_N, 15), (EYE_F, 12)):
        cx += 6
        cy += 1
        d = eye_shape(cx - 6, cy - 1, 34 if r == 15 else 24, 26 if r == 15 else 24)
        iris = (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#iris)" stroke="{INK}" '
                f'stroke-width="1.6"/>'
                f'<circle cx="{cx}" cy="{cy}" r="{r * .5}" fill="#120a1c"/>'
                + "".join(f'<path d="M{cx + r * .55 * math.cos(a):.1f},{cy + r * .55 * math.sin(a):.1f} '
                          f'L{cx + r * .92 * math.cos(a):.1f},{cy + r * .92 * math.sin(a):.1f}" '
                          f'stroke="#7a4a00" stroke-width=".8" opacity=".7"/>'
                          for a in np.linspace(0, 6.28, 18))
                + f'<circle cx="{cx - r * .35}" cy="{cy - r * .38}" r="{r * .28}" fill="#fff"/>'
                f'<circle cx="{cx + r * .38}" cy="{cy + r * .3}" r="{r * .12}" fill="#fff"/>')
        out.append(iris)
    return "".join(out)


def draw_eyes_half():
    out = []
    for (cx, cy), rx, ry, r in ((EYE_N, 34, 26, 15), (EYE_F, 24, 24, 12)):
        d = (f"M{cx - rx},{cy + 2} Q{cx},{cy - 4} {cx + rx},{cy + 1} "
             f"Q{cx + rx * .4},{cy + ry} {cx - rx * .1},{cy + ry * .9} "
             f"Q{cx - rx * .7},{cy + ry * .8} {cx - rx},{cy + 2} Z")
        out.append(f'<path d="{d}" fill="#fffdf6" stroke="{INK}" stroke-width="3"/>')
        out.append(clip_group(d, f'<circle cx="{cx + 6}" cy="{cy + 4}" r="{r}" fill="url(#iris)"/>'
                              f'<circle cx="{cx + 6}" cy="{cy + 4}" r="{r * .5}" fill="#120a1c"/>'))
        out.append(f'<path d="M{cx - rx - 4},{cy + 2} Q{cx},{cy - 6} {cx + rx + 6},{cy}" '
                   f'fill="none" stroke="{INK}" stroke-width="6" stroke-linecap="round"/>')
    return "".join(out)


def draw_eyes_closed():
    out = []
    for (cx, cy), rx in ((EYE_N, 34), (EYE_F, 24)):
        out.append(f'<path d="M{cx - rx - 4},{cy + 2} Q{cx},{cy + 16} {cx + rx + 6},{cy}" '
                   f'fill="none" stroke="{INK}" stroke-width="6" stroke-linecap="round"/>')
        for k in range(3):
            x = cx - rx * .5 + k * rx * .5
            out.append(f'<path d="M{x},{cy + 10} l-2,8" stroke="{INK}" stroke-width="2.4" '
                       f'stroke-linecap="round"/>')
    return "".join(out)


def draw_brow(side):
    if side == "n":
        pts = [(596, 290), (626, 270), (664, 268), (688, 290), (660, 286), (624, 292)]
    else:
        pts = [(716, 292), (734, 272), (764, 270), (782, 292), (760, 286), (734, 294)]
    d, poly = furry_d(pts, amp=7, seed=310 if side == "n" else 311, lean=1.0)
    return (outline_path(d, "url(#furG)", sw=2.6)
            + clip_group(d, fur_strands(poly, 30, lambda x, y: -0.1, seed=312,
                                        L=(8, 16)))
            + f'<path d="{smooth_d(pts)}" fill="none" stroke="url(#gold)" '
              f'stroke-width="2" opacity=".8"/>')


# mouth shapes: 0 closed-smirk, 1 A open, 2 E wide, 3 O, 4 smile-fangs, 5 yawn
MOUTH_C = (740, 446)


def fang(x, y, h, up=False):
    s = -1 if up else 1
    return (f'<path d="M{x - 5},{y} L{x + 5},{y} L{x + 1},{y + h * s} Z" fill="#ffffff" '
            f'stroke="{INK}" stroke-width="1.6" stroke-linejoin="round"/>'
            f'<path d="M{x - 2},{y + 1 * s} L{x},{y + h * .7 * s}" stroke="#bfe6ff" '
            f'stroke-width="1.2"/>')


def mouth_open(rx, ry, wide=0, teeth_top=True, tongue=True, fangs=True, dy=0):
    cx, cy = MOUTH_C
    cy += dy
    d = (f"M{cx - rx},{cy - ry * .2} Q{cx},{cy - ry * .55 - wide * .2} {cx + rx},{cy - ry * .3} "
         f"Q{cx + rx * .9},{cy + ry} {cx},{cy + ry} Q{cx - rx * .9},{cy + ry} "
         f"{cx - rx},{cy - ry * .2} Z")
    inner = f'<rect width="{W}" height="{H}" fill="#5a0d1e"/>'
    inner += f'<ellipse cx="{cx}" cy="{cy - ry * .2}" rx="{rx}" ry="{ry * .4}" fill="#2b0510"/>'
    if tongue:
        inner += (f'<ellipse cx="{cx + 4}" cy="{cy + ry * .75}" rx="{rx * .6}" ry="{ry * .45}" '
                  f'fill="#e2526e"/><path d="M{cx + 4},{cy + ry * .45} l0,{ry * .3}" '
                  f'stroke="#a8203d" stroke-width="2"/>')
    if teeth_top:
        inner += (f'<path d="M{cx - rx},{cy - ry * .4} L{cx + rx},{cy - ry * .45} '
                  f'L{cx + rx},{cy - ry * .2} Q{cx},{cy - ry * .05} {cx - rx},{cy - ry * .1} Z" '
                  f'fill="#fff" stroke="#c9c3dd" stroke-width="1"/>')
    out = (f'<path d="{d}" fill="#5a0d1e" stroke="{INK}" stroke-width="3.2" '
           f'stroke-linejoin="round"/>' + clip_group(d, inner))
    if fangs:
        out += fang(cx - rx * .62, cy - ry * .3, 16 + ry * .12)
        out += fang(cx + rx * .62, cy - ry * .35, 14 + ry * .12)
        out += fang(cx - rx * .55, cy + ry * .85, 10, up=True)
        out += fang(cx + rx * .55, cy + ry * .85, 9, up=True)
    # lip line chin
    out += (f'<path d="M{cx - rx * .7},{cy + ry + 10} Q{cx},{cy + ry + 18} {cx + rx * .7},{cy + ry + 9}" '
            f'fill="none" stroke="{SKIN_SH}" stroke-width="3" stroke-linecap="round"/>')
    return out


def draw_mouth(i):
    cx, cy = MOUTH_C
    if i == 0:   # closed heroic smirk with fangs out
        return (f'<path d="M{cx - 44},{cy + 4} Q{cx - 8},{cy + 16} {cx + 30},{cy + 4} '
                f'Q{cx + 42},{cy - 2} {cx + 48},{cy - 12}" fill="none" stroke="{INK}" '
                f'stroke-width="4" stroke-linecap="round"/>'
                f'<path d="M{cx - 44},{cy + 4} q-6,-6 -4,-12" fill="none" stroke="{INK}" '
                f'stroke-width="3" stroke-linecap="round"/>'
                + fang(cx - 26, cy + 10, 16) + fang(cx + 22, cy + 6, 14)
                + f'<path d="M{cx - 30},{cy + 30} Q{cx},{cy + 38} {cx + 26},{cy + 28}" '
                  f'fill="none" stroke="{SKIN_SH}" stroke-width="3" stroke-linecap="round"/>')
    if i == 1:
        return mouth_open(46, 34)
    if i == 2:
        cxx, cyy = cx, cy
        d = (f"M{cxx - 60},{cyy} Q{cxx},{cyy - 8} {cxx + 60},{cyy - 8} "
             f"Q{cxx + 40},{cyy + 26} {cxx},{cyy + 26} Q{cxx - 44},{cyy + 26} {cxx - 60},{cyy} Z")
        inner = (f'<rect width="{W}" height="{H}" fill="#5a0d1e"/>'
                 f'<path d="M{cxx - 60},{cyy} Q{cxx},{cyy - 8} {cxx + 60},{cyy - 8} '
                 f'L{cxx + 60},{cyy + 6} Q{cxx},{cyy + 6} {cxx - 60},{cyy + 12} Z" fill="#fff"/>'
                 f'<path d="M{cxx - 60},{cyy + 30} Q{cxx},{cyy + 12} {cxx + 60},{cyy + 20} '
                 f'L{cxx + 60},{cyy + 40} L{cxx - 60},{cyy + 40} Z" fill="#fff"/>')
        return (f'<path d="{d}" fill="#5a0d1e" stroke="{INK}" stroke-width="3.2"/>'
                + clip_group(d, inner) + fang(cxx - 38, cyy + 2, 16) + fang(cxx + 36, cyy - 2, 14))
    if i == 3:
        return mouth_open(24, 30, teeth_top=False, fangs=False, dy=4)
    if i == 4:   # big grin
        d = (f"M{cx - 62},{cy - 8} Q{cx},{cy + 4} {cx + 62},{cy - 20} "
             f"Q{cx + 40},{cy + 44} {cx},{cy + 44} Q{cx - 44},{cy + 40} {cx - 62},{cy - 8} Z")
        inner = (f'<rect width="{W}" height="{H}" fill="#5a0d1e"/>'
                 f'<path d="M{cx - 62},{cy - 8} Q{cx},{cy + 4} {cx + 62},{cy - 20} '
                 f'L{cx + 62},{cy - 4} Q{cx},{cy + 16} {cx - 62},{cy + 6} Z" fill="#fff"/>'
                 f'<ellipse cx="{cx + 4}" cy="{cy + 40}" rx="30" ry="14" fill="#e2526e"/>')
        return (f'<path d="{d}" fill="#5a0d1e" stroke="{INK}" stroke-width="3.2"/>'
                + clip_group(d, inner) + fang(cx - 40, cy - 2, 20) + fang(cx + 38, cy - 8, 18)
                + f'<path d="M{cx - 68},{cy - 16} q-6,8 2,14 M{cx + 66},{cy - 28} q8,4 4,14" '
                  f'fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round"/>')
    if i == 5:   # yawn
        return mouth_open(56, 62, dy=10)


def star_path(cx, cy, r1, r2, n=5, rot=-90):
    pts = []
    for k in range(n * 2):
        r = r1 if k % 2 == 0 else r2
        a = math.radians(rot + k * 180 / n)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return poly_d(np.array(pts))


def draw_star(i):
    cx, cy = STAR_POS[i]
    if i == 3:   # crescent moon (เดือน)
        return (f'<circle cx="{cx}" cy="{cy}" r="44" fill="#fff6c8" opacity=".35" '
                f'filter="url(#glowBig)"/>'
                f'<path d="M{cx + 10},{cy - 36} A36,36 0 1 0 {cx + 10},{cy + 36} '
                f'A28,28 0 1 1 {cx + 10},{cy - 36} Z" fill="url(#gold)" stroke="{INK}" '
                f'stroke-width="2"/>')
    r = [30, 22, 26][i]
    d = star_path(cx, cy, r, r * .45)
    return (f'<circle cx="{cx}" cy="{cy}" r="{r * 1.4}" fill="#fff6c8" opacity=".35" '
            f'filter="url(#glowBig)"/>'
            f'<path d="{d}" fill="url(#gold)" stroke="{INK}" stroke-width="2" '
            f'stroke-linejoin="round"/>'
            f'<path d="{star_path(cx, cy, r * .5, r * .22)}" fill="#fffbe0"/>')


def draw_trident():
    x = 444
    out = []
    # staff
    out.append(f'<rect x="{x - 9}" y="330" width="18" height="1330" rx="8" fill="url(#staff)" '
               f'stroke="{INK}" stroke-width="2.4"/>')
    for y in list(range(470, 1650, 120)):
        out.append(f'<rect x="{x - 12}" y="{y}" width="24" height="12" rx="4" fill="url(#gold)" '
                   f'stroke="{INK}" stroke-width="1.6"/>')
    out.append(f'<path d="M{x - 12},1650 L{x + 12},1650 L{x},1690 Z" fill="url(#gold)" '
               f'stroke="{INK}" stroke-width="2"/>')
    # tassel (พู่)
    for k in range(9):
        dx = -22 + k * 5.5
        out.append(f'<path d="M{x},362 Q{x + dx * .6},380 {x + dx},{420 + abs(dx) * .3}" '
                   f'stroke="#c8102e" stroke-width="5" stroke-linecap="round" fill="none"/>')
    out.append(f'<ellipse cx="{x}" cy="360" rx="14" ry="10" fill="url(#gold)" stroke="{INK}" '
               f'stroke-width="1.6"/>')
    # head: side prongs
    for s in (-1, 1):
        out.append(f'<path d="M{x},316 Q{x + s * 70},300 {x + s * 64},220 '
                   f'Q{x + s * 60},196 {x + s * 52},170 Q{x + s * 46},210 {x + s * 40},236 '
                   f'Q{x + s * 34},282 {x},292 Z" fill="url(#silver)" stroke="{INK}" '
                   f'stroke-width="2.2" stroke-linejoin="round"/>')
        out.append(kranok(x + s * 46, 300, 26, s * 70, flip=s < 0))
    # central spear
    out.append(f'<path d="M{x},96 Q{x + 20},150 {x + 22},210 L{x + 14},300 L{x - 14},300 '
               f'L{x - 22},210 Q{x - 20},150 {x},96 Z" fill="url(#silver)" stroke="{INK}" '
               f'stroke-width="2.4"/>')
    out.append(f'<path d="M{x},110 L{x},290" stroke="#ffffff" stroke-width="2" opacity=".8"/>')
    out.append(f'<path d="M{x},110 L{x + 12},210" stroke="#7d8aa8" stroke-width="1.4"/>')
    # gold socket with flames & gem
    out.append(f'<path d="M{x - 30},296 Q{x},284 {x + 30},296 L{x + 22},336 '
               f'Q{x},346 {x - 22},336 Z" fill="url(#gold)" stroke="{INK}" stroke-width="2.2"/>')
    out.append(gem(x, 316, 10, "red"))
    out.append(kranok(x, 290, 30, 0))
    return "".join(out)


# =============================================================== assemble
def build():
    # back -> front
    part("tail", [f"tail_{i}" for i in range(1, len(TAIL))], draw_tail())
    part("head_back", ["head"], draw_head_back())
    part("upperarm_f", ["upperarm_f"], draw_upperarm("f"))
    part("forearm_f", ["forearm_f"], draw_forearm("f"))
    part("hand_f", ["hand_f"], draw_hand_open())
    part("foot_f", ["foot_f"], draw_foot("f"))
    part("shin_f", ["shin_f"], draw_shin("f"))
    part("thigh_f", ["thigh_f"], draw_thigh("f"))
    part("neck", ["neck"], draw_neck())
    part("torso", ["hips", "spine", "chest"], draw_torso())
    part("foot_n", ["foot_n"], draw_foot("n"))
    part("shin_n", ["shin_n"], draw_shin("n"))
    part("thigh_n", ["thigh_n"], draw_thigh("n"))
    part("hipwrap", ["hips"], draw_hipwrap())
    part("sash", ["sash_1", "sash_2"], draw_sash())
    part("collar", ["chest"], draw_collar())
    part("head", ["head"], draw_head())
    part("eyes_open", ["head"], draw_eyes_open(), switch=("eyes", 0))
    part("irises", ["eye_look"], draw_irises(), switch=("eyes", 0))
    part("eyes_half", ["head"], draw_eyes_half(), switch=("eyes", 1))
    part("eyes_closed", ["head"], draw_eyes_closed(), switch=("eyes", 2))
    part("brow_n", ["brow_n"], draw_brow("n"))
    part("brow_f", ["brow_f"], draw_brow("f"))
    for i in range(6):
        part(f"mouth_{i}", ["jaw"], draw_mouth(i), switch=("mouth", i))
    part("diadem", ["head"], draw_diadem())
    part("earring", ["earring"], draw_earring())
    part("upperarm_n", ["upperarm_n"], draw_upperarm("n"))
    part("forearm_n", ["forearm_n"], draw_forearm("n"))
    part("trident", ["trident"], draw_trident())
    part("hand_n", ["hand_n"], draw_hand_fist())
    for i in range(4):
        part(f"star_{i + 1}", [f"star_{i + 1}"], draw_star(i), switch=("stars", None))


DEFS = """
<defs>
 <linearGradient id="gold" x1="0" y1="0" x2="0.3" y2="1">
  <stop offset="0" stop-color="#fff7c4"/><stop offset=".3" stop-color="#f6d260"/>
  <stop offset=".62" stop-color="#d9981f"/><stop offset="1" stop-color="#8f520c"/>
 </linearGradient>
 <linearGradient id="silver" x1="0" y1="0" x2="1" y2="0.2">
  <stop offset="0" stop-color="#8e9bba"/><stop offset=".45" stop-color="#f4f7ff"/>
  <stop offset=".6" stop-color="#cdd6ea"/><stop offset="1" stop-color="#6c7896"/>
 </linearGradient>
 <linearGradient id="staff" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#3a0710"/><stop offset=".4" stop-color="#a8243a"/>
  <stop offset=".55" stop-color="#d9566a"/><stop offset="1" stop-color="#4a0a16"/>
 </linearGradient>
 <linearGradient id="furG" x1="0.2" y1="0" x2="0.8" y2="1">
  <stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f3f5fd"/>
  <stop offset="1" stop-color="#d9dfef"/>
 </linearGradient>
 <linearGradient id="skinG" x1="0" y1="0" x2="0.4" y2="1">
  <stop offset="0" stop-color="#fdf6f8"/><stop offset="1" stop-color="#ead6de"/>
 </linearGradient>
 <radialGradient id="iris" cx=".45" cy=".4" r=".6">
  <stop offset="0" stop-color="#ffe680"/><stop offset=".5" stop-color="#e6a21a"/>
  <stop offset=".85" stop-color="#3f8f3a"/><stop offset="1" stop-color="#1d4a22"/>
 </radialGradient>
 <radialGradient id="gemR" cx=".4" cy=".35" r=".7">
  <stop offset="0" stop-color="#ffb3be"/><stop offset=".4" stop-color="#e0213f"/>
  <stop offset="1" stop-color="#5c0614"/></radialGradient>
 <radialGradient id="gemG" cx=".4" cy=".35" r=".7">
  <stop offset="0" stop-color="#b6ffd0"/><stop offset=".4" stop-color="#18a85a"/>
  <stop offset="1" stop-color="#063d20"/></radialGradient>
 <radialGradient id="gemB" cx=".4" cy=".35" r=".7">
  <stop offset="0" stop-color="#c7e6ff"/><stop offset=".4" stop-color="#1f6fd1"/>
  <stop offset="1" stop-color="#08254d"/></radialGradient>
 <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
  <feGaussianBlur stdDeviation="9"/></filter>
 <filter id="glow" x="-100%" y="-100%" width="300%" height="300%">
  <feGaussianBlur stdDeviation="0.8"/></filter>
 <filter id="glowBig" x="-100%" y="-100%" width="300%" height="300%">
  <feGaussianBlur stdDeviation="10"/></filter>
 <pattern id="patRed" width="44" height="44" patternUnits="userSpaceOnUse">
  <rect width="44" height="44" fill="#b3182b"/>
  <path d="M0,22 L22,0 L44,22 L22,44 Z" fill="none" stroke="#8a0f22" stroke-width="1.5"/>
  PATRED
 </pattern>
 <pattern id="patGreen" width="30" height="30" patternUnits="userSpaceOnUse">
  <rect width="30" height="30" fill="#1f7a50"/>
  <circle cx="15" cy="15" r="4" fill="#f6d260" stroke="#6a3c06" stroke-width=".8"/>
  <circle cx="0" cy="0" r="3" fill="#f6d260"/><circle cx="30" cy="0" r="3" fill="#f6d260"/>
  <circle cx="0" cy="30" r="3" fill="#f6d260"/><circle cx="30" cy="30" r="3" fill="#f6d260"/>
 </pattern>
</defs>
"""


def main():
    build()
    patred = flower(22, 22, 14, center=None) + \
        f'<circle cx="22" cy="22" r="3" fill="#ffe680"/>' + \
        "".join(f'<circle cx="{x}" cy="{y}" r="2" fill="#f6d260"/>'
                for x, y in ((0, 0), (44, 0), (0, 44), (44, 44)))
    defs = DEFS.replace("PATRED", patred)
    body = []
    for i, p in enumerate(PARTS):
        p["z"] = i
        body.append(f'<g id="part_{p["name"]}">{p["svg"]}</g>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" '
           f'width="{W}" height="{H}">{defs}{"".join(body)}</svg>')
    os.makedirs(os.path.join(OUT, "art"), exist_ok=True)
    with open(os.path.join(OUT, "art", "hanuman.svg"), "w") as f:
        f.write(svg)
    rig = {
        "canvas": [W, H],
        "bones": [{"name": n, "head": h, "tail": t, "parent": p} for n, h, t, p in BONES],
        "parts": [{"name": p["name"], "bones": p["bones"], "z": p["z"],
                   "switch": p["switch"]} for p in PARTS],
    }
    with open(os.path.join(OUT, "art", "rig.json"), "w") as f:
        json.dump(rig, f, indent=1)
    print("parts:", len(PARTS), "svg bytes:", len(svg))


if __name__ == "__main__":
    main()
