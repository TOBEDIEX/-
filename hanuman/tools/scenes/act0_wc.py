"""Act 0 (opening, 0-39.2 s) in the watercolour 2.5D style.

Sets are painted watercolour layers on planes at real depths (multiplane): the camera only
pushes / pans, so parallax gives depth and the flat character never looks wrong.
Layers are unlit (they ARE the painting); the character is lit by real lights (fire rim,
fire key, moon fill), so light and shadow fall on him.
Fire layers swap between 3 painted variants every 3 frames (hand-drawn boil), and every
layer jitters by ~1px every 3 frames for a hand-made feel.
"""
import json, math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import bpy
from mathutils import Vector
import scene_lib as L

ROOT = L.ROOT
SETS = os.path.join(ROOT, "sets_wc")
MAN = json.load(open(os.path.join(SETS, "manifest.json")))
FPS = 24
S = lambda t: int(round(t * FPS)) + 1
LENS, SENSOR = 50.0, 36.0
VIEW = SENSOR / LENS                 # visible width per metre of distance
BOIL = 3                             # frames per hand-drawn variant

sc = L.new_file("act0_wc")
sc.view_settings.view_transform = "Standard"
sc.view_settings.look = "None"
sc.eevee.taa_render_samples = 8
sc.eevee.use_raytracing = False
sc.eevee.use_shadows = True
w = bpy.data.worlds.new("World"); sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)
SETC = bpy.data.collections.new("Sets"); sc.collection.children.link(SETC)
LIT = bpy.data.collections.new("Lights"); sc.collection.children.link(LIT)


# ---------------------------------------------------------------- layer material
def boil_index_node(nt, n):
    v = nt.nodes.new("ShaderNodeValue"); v.label = "boil"
    L.driver(v.outputs[0], "default_value", f"floor(frame/{BOIL}) % {n}")
    return v.outputs[0]


def layer_material(name, paths, mode, opaque):
    m = bpy.data.materials.new(name)
    m.surface_render_method = "BLENDED"
    m.use_backface_culling = False
    nt = m.node_tree; nt.nodes.clear(); N, Ln = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputMaterial")
    texs = []
    for p in paths:
        t = N("ShaderNodeTexImage")
        t.image = bpy.data.images.load(p, check_existing=True)
        t.image.alpha_mode = "STRAIGHT"
        t.extension = "CLIP"
        texs.append(t)
    col, alp = texs[0].outputs["Color"], texs[0].outputs["Alpha"]
    if len(texs) > 1:                     # pick the current hand-drawn variant
        idx = boil_index_node(nt, len(texs))
        for i in range(1, len(texs)):
            cmp = N("ShaderNodeMath"); cmp.operation = "COMPARE"
            cmp.inputs[1].default_value = i; cmp.inputs[2].default_value = 0.1
            Ln(idx, cmp.inputs[0])
            mc = N("ShaderNodeMix"); mc.data_type = "RGBA"
            Ln(cmp.outputs[0], mc.inputs["Factor"]); Ln(col, mc.inputs["A"]); Ln(texs[i].outputs["Color"], mc.inputs["B"])
            ma = N("ShaderNodeMix"); ma.data_type = "FLOAT"
            Ln(cmp.outputs[0], ma.inputs["Factor"]); Ln(alp, ma.inputs["A"]); Ln(texs[i].outputs["Alpha"], ma.inputs["B"])
            col, alp = mc.outputs["Result"], ma.outputs["Result"]
    em = N("ShaderNodeEmission"); Ln(col, em.inputs["Color"])
    if mode == "base":
        Ln(em.outputs[0], out.inputs["Surface"])
        return m
    clear = N("ShaderNodeBsdfTransparent")
    tint = N("ShaderNodeBsdfTransparent"); Ln(col, tint.inputs["Color"])
    glaze = N("ShaderNodeMixShader"); Ln(alp, glaze.inputs["Fac"])
    Ln(clear.outputs[0], glaze.inputs[1]); Ln(tint.outputs[0], glaze.inputs[2])
    over = N("ShaderNodeMixShader"); Ln(alp, over.inputs["Fac"])
    Ln(clear.outputs[0], over.inputs[1]); Ln(em.outputs[0], over.inputs[2])
    mix = N("ShaderNodeMixShader"); mix.inputs["Fac"].default_value = opaque
    Ln(glaze.outputs[0], mix.inputs[1]); Ln(over.outputs[0], mix.inputs[2])
    Ln(mix.outputs[0], out.inputs["Surface"])
    return m


def plane(name, w, h, mat):
    import bmesh
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    vs = [bm.verts.new(p) for p in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]
    f = bm.faces.new(vs)
    for l, u in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[uv].uv = u
    ob = L.mesh_object(name, bm, mat, SETC)
    ob.visible_shadow = False
    return ob


# per-set depth overrides (keep fire in front of the character's layer stack)
DEPTH_FIX = {("roof", "fire_roof"): 9.55}
OPAQUE_FIX = {("sea", "sea"): 1.0, ("sea", "rocks"): 0.9}
SET_X = {"sea": 0.0, "city": 300.0, "roof": 600.0}
GEO = {}
for set_name, sd in MAN.items():
    X0 = SET_X[set_name]
    pw, ph = sd["size"]
    for k, Ly in enumerate(sd["layers"]):
        d = DEPTH_FIX.get((set_name, Ly["name"]), Ly["depth"])
        wdt = d * VIEW * pw / 1920
        hgt = wdt * ph / pw
        files = ([f"{Ly['name']}_{v}.png" for v in range(Ly["variants"])] if Ly["variants"] > 1
                 else [Ly["name"] + ".png"])
        mat = layer_material(f"WC_{set_name}_{Ly['name']}", [os.path.join(SETS, set_name, f) for f in files],
                             Ly["mode"], OPAQUE_FIX.get((set_name, Ly["name"]), Ly.get("opaque", 0.0)))
        ob = plane(f"{set_name}_{Ly['name']}", wdt, hgt, mat)
        ob.location = (X0, d, 0)
        # ~1px hand-made jitter every BOIL frames (amplitude scales with depth = constant on screen)
        amp = 0.00045 * d
        L.driver(ob, "location", f"{X0}+{amp:.5f}*sin(floor(frame/{BOIL})*7.31+{k * 1.7:.2f})", index=0)
        L.driver(ob, "location", f"{amp:.5f}*sin(floor(frame/{BOIL})*5.17+{k * 2.3:.2f})", index=2)
        GEO[(set_name, Ly["name"])] = (d, wdt, hgt)


def px_to_world(set_name, layer, px, py):
    d, wdt, hgt = GEO[(set_name, layer)]
    W, H = MAN[set_name]["size"]
    return Vector((SET_X[set_name] + (px / W - 0.5) * wdt, d, (0.5 - py / H) * hgt))


# ---------------------------------------------------------------- Hanuman on the palace ridge
rig, parts = L.append_character("hanuman_rig_wc.blend")
pb = rig.pose.bones
root = pb["root"]
ridge = px_to_world("roof", "roof", *MAN["roof"]["ridge"])
HSCALE = 0.56
rig.scale = (HSCALE,) * 3
rig.location = (ridge.x - 0.25, ridge.y - 0.04, ridge.z - 0.01)
L.nla_clip(rig, "idle", 1, repeat=30)
rig["shading_flat"] = 0.1
for ob in parts.all_objects:
    ob.visible_shadow = False
HEAD = Vector((rig.location.x + 0.02 * HSCALE, rig.location.y, rig.location.z + 1.35 * HSCALE))
CHEST = Vector((rig.location.x, rig.location.y, rig.location.z + 1.0 * HSCALE))
MID = Vector((rig.location.x, rig.location.y, rig.location.z + 0.8 * HSCALE))

# tail flame: painted flame variants cropped from the roof fire layer
from PIL import Image
spr = []
for v in range(3):
    im = Image.open(os.path.join(SETS, "roof", f"fire_roof_{v}.png")).crop((1790, 700, 2010, 1040)).convert("RGBA")
    import numpy as np
    a = np.asarray(im).astype(np.float32)
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    r = np.hypot((xx - a.shape[1] / 2) / (a.shape[1] / 2), (yy - a.shape[0] * 0.62) / (a.shape[0] * 0.55))
    a[..., 3] *= np.clip((1.0 - r) / 0.35, 0, 1)
    im = Image.fromarray(a.astype(np.uint8))
    p = os.path.join(SETS, "roof", f"tailfire_{v}.png"); im.save(p); spr.append(p)
tf_mat = layer_material("WC_tailfire", spr, "lift", 0.95)
tail_fire = plane("Hanuman_TailFire", 0.22 * 220 / 340 * 1.4, 0.22 * 1.4, tf_mat)
c = tail_fire.constraints.new("COPY_LOCATION")
c.target, c.subtarget, c.head_tail = rig, "tail_7", 1.0
c.use_offset = True
tail_fire.location = (0.0, 0.02, 0.09)

# ---------------------------------------------------------------- lights (only the character is lit)
def light(name, kind, loc, energy, color, size=0.5):
    d = bpy.data.lights.new(name, kind)
    d.energy, d.color = energy, color
    if kind == "AREA":
        d.size = size
    else:
        d.shadow_soft_size = size
    ob = bpy.data.objects.new(name, d); LIT.objects.link(ob)
    ob.location = loc
    return ob
rim = light("FireRim", "AREA", (rig.location.x + 0.35, rig.location.y + 0.9, rig.location.z + 0.7), 100, (1.0, 0.55, 0.25), 1.2)
L.look_at(rim, MID)
key = light("FireKey", "POINT", (rig.location.x - 1.1, rig.location.y - 1.0, rig.location.z + 0.3), 80, (1.0, 0.55, 0.25), 0.4)
L.driver(key.data, "energy", "80*(1+0.12*sin(frame*0.9)+0.08*sin(frame*2.3+1))")
moon = light("MoonFill", "SUN", (0, 0, 0), 0.2, (0.62, 0.68, 1.0))
moon.rotation_euler = (math.radians(70), 0, math.radians(25))
tail_l = light("TailLight", "POINT", (0, 0, 0), 1.0, (1.0, 0.6, 0.3), 0.1)
cl = tail_l.constraints.new("COPY_LOCATION"); cl.target, cl.subtarget, cl.head_tail = rig, "tail_7", 1.0
cl.use_offset = True; tail_l.location = (0, 0.14, 0.08)     # behind the body plane: warm rim, no blow-out

# ---------------------------------------------------------------- shots
def cam(name, p0, p1, f0, f1, lens=LENS):
    c = L.camera(name, p0, (p0[0], p0[1] + 10, p0[2]), lens=lens)
    c.rotation_euler = (math.radians(90), 0, 0)     # straight ahead: never rotate a 2.5D stage
    c.location = p0; c.keyframe_insert("location", frame=f0)
    c.location = p1; c.keyframe_insert("location", frame=f1)
    for fc in L.fcurves_of(c):
        for k in fc.keyframe_points:
            k.interpolation = "BEZIER"; k.handle_left_type = k.handle_right_type = "AUTO_CLAMPED"
    return c

Xs, Xc, Xr = SET_X["sea"], SET_X["city"], SET_X["roof"]
hx, hy, hz = rig.location
shots = [
    # name, start time, camera from -> to (x, y, z)            narration
    ("001_sea_wide",  0.0,  (Xs, 0, 0.05), (Xs, 4.0, 0.12)),          # "คืนนั้น... ลงกาไม่เคยสว่าง"
    ("002_city_pan",  4.0,  (Xc - 0.5, 0, -0.05), (Xc + 0.5, 0.6, 0.0)),  # "เปลวไฟลามจากหลังคา..."
    ("003_roof_wide", 10.0, (Xr, 0, 0.0), (Xr - 0.15, 1.6, 0.02)),     # "...เงาของลิงยืนบนยอดปราสาท"
    ("004_ms_lit",    14.6, (hx + 0.25, hy - 3.2, CHEST.z - 0.12), (hx + 0.05, hy - 2.9, CHEST.z - 0.1)),  # "กายขาวราวสำลี"
    ("005_cu_face",   20.7, (HEAD.x + 0.05, hy - 1.15, HEAD.z), (HEAD.x + 0.03, hy - 1.05, HEAD.z)),    # "เขาไม่ใช่ลิงธรรมดา"
    ("006_mcu_push",  22.3, (hx + 0.1, hy - 2.1, HEAD.z - 0.12), (hx + 0.04, hy - 1.55, HEAD.z - 0.06)),  # "ทหารเอก... ลูกพระพาย"
    ("007_title_sky", 29.3, (Xc + 0.2, 1.2, 0.55), (Xc + 0.1, 2.2, 0.6)),  # "เขาคือ... หนุมาน"
    ("008_city_wide", 33.2, (Xc + 0.3, 0.0, 0.0), (Xc - 0.1, 1.4, 0.05)),  # "แต่ก่อนจะมาถึงคืนนั้น..."
]
END_T = 39.2
cams = []
for i, (nm, t0, p0, p1) in enumerate(shots):
    t1 = shots[i + 1][1] if i + 1 < len(shots) else END_T
    cm = cam("C" + nm, p0, p1, S(t0), S(t1))
    L.cut(S(t0), cm, nm)
    cams.append(cm)
sc.camera = cams[0]

# light story: silhouette on the wide roof shot (rim only), lit from the medium shot on
def keyv(obj, path, val, f):
    setattr(obj, path, val) if not path.startswith("[") else obj.__setitem__(path[2:-2], val)
    obj.keyframe_insert(path, frame=f)
for f, flat in ((1, 0.0), (S(14.6) - 1, 0.0), (S(14.6), 0.1)):
    rig["shading_flat"] = flat; rig.keyframe_insert('["shading_flat"]', frame=f)
for f, on in ((1, 0.0), (S(14.6) - 1, 0.0), (S(14.6), 1.0)):
    key.data.color = (1.0, 0.62, 0.32); key.hide_render = on < 0.5
    key.keyframe_insert("hide_render", frame=f)
    moon.hide_render = on < 0.5; moon.keyframe_insert("hide_render", frame=f)
for fc in L.fcurves_of(rig) + L.fcurves_of(key) + L.fcurves_of(moon):
    for k in fc.keyframe_points:
        k.interpolation = "CONSTANT"

# face: blink in the medium shot, grin at the title line
for f, m, e in ((1, 0, 0), (S(16.0), 0, 0), (S(16.2), 0, 1), (S(16.35), 0, 2), (S(16.5), 0, 0),
                (S(25.0), 0, 0), (S(25.15), 0, 2), (S(25.3), 0, 0), (S(29.3), 0, 0), (S(29.6), 4, 0)):
    root["mouth"], root["eyes"] = m, e
    root.keyframe_insert('["mouth"]', frame=f); root.keyframe_insert('["eyes"]', frame=f)
for fc in L.fcurves_of(rig):
    if '["mouth"]' in fc.data_path or '["eyes"]' in fc.data_path:
        for k in fc.keyframe_points:
            k.interpolation = "CONSTANT"

sc.frame_start, sc.frame_end = 1, S(END_T)
out = os.path.join(ROOT, "scenes", "act0_wc.blend")
meta = {"shots": [{"shot": nm, "frame": S(t0)} for nm, t0, *_ in shots], "frame_end": S(END_T),
        "overlays": [{"name": "place_lanka", "kind": "place", "text": "กรุงลงกา", "sub": "ยามค่ำคืน", "t0": 6.3, "t1": 9.9},
                     {"name": "title_main", "kind": "title", "text": "หนุมาน", "sub": "ทหารเอกแห่งรามเกียรติ์", "t0": 29.91, "t1": 33.36}]}
json.dump(meta, open(os.path.join(ROOT, "scenes", "act0_wc.json"), "w"), ensure_ascii=False, indent=1)
bpy.ops.wm.save_as_mainfile(filepath=out, relative_remap=True)
print("saved", out)
