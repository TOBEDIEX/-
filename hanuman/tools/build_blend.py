"""Build hanuman_rig.blend: textured cut-out planes + armature + actions.

run:  python3 build_blend.py            (uses the bpy module)
"""
import json
import math
import os

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
RIG = json.load(open(os.path.join(ROOT, "art", "rig.json")))
VARIANT = os.environ.get("HANUMAN_VARIANT", "")      # "wc" -> watercolour textures + bbox
TEXD = "textures_" + VARIANT if VARIANT else "textures"
PARTS = json.load(open(os.path.join(ROOT, "art", f"parts_{VARIANT}.json" if VARIANT else "parts.json")))

S = 0.001                     # 1 canvas unit = 1 mm  -> character ~1.5 m
ORIGIN = (610, 1668)          # canvas point that becomes world origin (feet)
DEPTH_STEP = 0.004            # gap between layers along -Y (towards camera)
FPS = 24


def w(p):
    """canvas (x, y-down) -> world Vector (X, 0, Z)"""
    return Vector(((p[0] - ORIGIN[0]) * S, 0.0, (ORIGIN[1] - p[1]) * S))


# ------------------------------------------------------------------ scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.unit_settings.system = "METRIC"

# ------------------------------------------------------------------ armature
arm_data = bpy.data.armatures.new("Hanuman_Rig")
arm = bpy.data.objects.new("Hanuman_Rig", arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.show_in_front = True
arm_data.display_type = "STICK"

bones = {b["name"]: b for b in RIG["bones"]}
switch_bones = []            # (bone, parent, prop, index, center)
for p in RIG["parts"]:
    if p["switch"]:
        prop, idx = p["switch"]
        bb = PARTS[p["name"]]["bbox"]
        c = ((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2)
        switch_bones.append(("sw_" + p["name"], p["bones"][0], prop, idx, c))

bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones
for b in RIG["bones"]:
    e = eb.new(b["name"])
    e.head, e.tail = w(b["head"]), w(b["tail"])
for b in RIG["bones"]:
    if b["parent"]:
        e = eb[b["name"]]
        e.parent = eb[b["parent"]]
        e.use_connect = False
for name, parent, prop, idx, c in switch_bones:
    e = eb.new(name)
    e.head = w(c)
    e.tail = w((c[0], c[1] - 20))
    e.parent = eb[parent]
for e in eb:
    e.align_roll(Vector((0, -1, 0)))     # local Z faces the camera
bpy.ops.object.mode_set(mode="POSE")

# bone collections
def coll(name, members, visible=True):
    bc = arm_data.collections.new(name)
    for m in members:
        bc.assign(arm_data.bones[m])
    bc.is_visible = visible


all_names = [b["name"] for b in RIG["bones"]]
face = ["brow_n", "brow_f", "eye_look", "jaw", "earring"]
stars = [n for n in all_names if n.startswith("star_")]
tail = [n for n in all_names if n.startswith("tail_")]
body = [n for n in all_names if n not in face + stars + tail]
coll("Body", body)
coll("Tail", tail)
coll("Face", face)
coll("Stars", stars)
coll("Switches (driven)", [s[0] for s in switch_bones], visible=False)

# planar controls: rotate around Z, move in X/Y, everything else locked
for pb in arm.pose.bones:
    pb.rotation_mode = "XYZ"
    pb.lock_rotation = (True, True, False)
    pb.lock_location[2] = True
    pb.lock_scale[2] = True

# 0 = fully lit by scene lights, 1 = flat painted colours (unlit)
arm["shading_flat"] = 0.12
arm.id_properties_ui("shading_flat").update(min=0.0, max=1.0,
    description="0 = lit by scene lights, 1 = flat painted colours")

# control properties on the root bone
root = arm.pose.bones["root"]
for prop, val, mn, mx, desc in (
        ("mouth", 0, 0, 5, "0 smirk, 1 A, 2 E/shout, 3 O, 4 grin, 5 yawn"),
        ("eyes", 0, 0, 2, "0 open, 1 half, 2 closed"),
        ("stars", 0.0, 0.0, 1.0, "show yawn stars + moon")):
    root[prop] = val
    root.id_properties_ui(prop).update(min=mn, max=mx, description=desc)

# switch drivers: bone scale 1 when root[prop] == index, else 0
for name, parent, prop, idx, c in switch_bones:
    pb = arm.pose.bones[name]
    for fc in pb.driver_add("scale"):
        d = fc.driver
        d.type = "SCRIPTED"
        v = d.variables.new()
        v.name = "m"
        v.type = "SINGLE_PROP"
        v.targets[0].id_type = "OBJECT"
        v.targets[0].id = arm
        v.targets[0].data_path = f'pose.bones["root"]["{prop}"]'
        if idx is None:
            d.expression = "max(0.0, min(1.0, m))"
        else:
            d.expression = f"max(0.0, 1.0 - abs(m - {idx}))"

# ------------------------------------------------------------------ parts
def seg_dist(p, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy)


def make_material(name):
    """Lit cut-out material: painted colour + generated normal map react to scene
    lights; `shading_flat` on the rig object mixes towards the flat painted look."""
    img = bpy.data.images.load(os.path.join(ROOT, TEXD, name + ".png"))
    img.filepath = f"//{TEXD}/{name}.png"
    img.alpha_mode = "STRAIGHT"
    nimg = bpy.data.images.load(os.path.join(ROOT, TEXD, "normal", name + ".png"))
    nimg.filepath = f"//{TEXD}/normal/{name}.png"
    nimg.colorspace_settings.name = "Non-Color"
    mat = bpy.data.materials.new("M_" + name)
    # DITHERED writes depth, so the cut-out layers sort correctly against
    # other transparent effects (fire, smoke) in EEVEE
    mat.surface_render_method = "DITHERED"
    mat.use_backface_culling = False
    mat.use_transparent_shadow = True
    nt = mat.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    out = N("ShaderNodeOutputMaterial")
    tex = N("ShaderNodeTexImage"); tex.image = img
    tex.interpolation = "Cubic"; tex.extension = "CLIP"
    ntex = N("ShaderNodeTexImage"); ntex.image = nimg
    ntex.interpolation = "Linear"; ntex.extension = "CLIP"
    nmap = N("ShaderNodeNormalMap"); nmap.uv_map = "UVMap"
    nmap.inputs["Strength"].default_value = 1.0
    bsdf = N("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.72
    bsdf.inputs["Specular IOR Level"].default_value = 0.25
    flat = N("ShaderNodeEmission")
    flatv = N("ShaderNodeValue"); flatv.label = "shading_flat (driven)"
    mixl = N("ShaderNodeMixShader")
    tr = N("ShaderNodeBsdfTransparent")
    mixa = N("ShaderNodeMixShader")
    L = nt.links.new
    L(tex.outputs["Color"], bsdf.inputs["Base Color"])
    L(ntex.outputs["Color"], nmap.inputs["Color"])
    L(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    L(tex.outputs["Color"], flat.inputs["Color"])
    L(flatv.outputs[0], mixl.inputs["Fac"])
    L(bsdf.outputs[0], mixl.inputs[1])
    L(flat.outputs[0], mixl.inputs[2])
    L(tex.outputs["Alpha"], mixa.inputs["Fac"])
    L(tr.outputs[0], mixa.inputs[1])
    L(mixl.outputs[0], mixa.inputs[2])
    L(mixa.outputs[0], out.inputs["Surface"])
    for n, (x, y) in {tex: (-900, 300), ntex: (-900, -50), nmap: (-600, -50), bsdf: (-350, 200),
                      flat: (-350, -250), flatv: (-350, -400), mixl: (-50, 0), tr: (-50, 200),
                      mixa: (200, 0), out: (420, 0)}.items():
        n.location = (x, y)
    fc = flatv.outputs[0].driver_add("default_value")
    d = fc.driver
    d.type = "AVERAGE"
    v = d.variables.new()
    v.type = "SINGLE_PROP"
    v.targets[0].id_type = "OBJECT"
    v.targets[0].id = arm
    v.targets[0].data_path = '["shading_flat"]'
    return mat


parts_coll = bpy.data.collections.new("Hanuman_Parts")
scene.collection.children.link(parts_coll)
n_parts = len(RIG["parts"])
for p in RIG["parts"]:
    name = p["name"]
    x0, y0, x1, y1 = PARTS[name]["bbox"]
    multi = len(p["bones"]) > 1
    nx = ny = 1
    if multi:
        nx = max(2, int((x1 - x0) / 25))
        ny = max(2, int((y1 - y0) / 25))
    verts, faces, uvs = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            cx = x0 + (x1 - x0) * i / nx
            cy = y0 + (y1 - y0) * j / ny
            verts.append(w((cx, cy)))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + (nx + 1), a + (nx + 1) + 1, a + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    if me.polygons[0].normal.y > 0:          # face the camera (-Y) for the normal map
        me.flip_normals()
    uv = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            cx = v.x / S + ORIGIN[0]
            cy = ORIGIN[1] - v.z / S
            uv.data[li].uv = ((cx - x0) / (x1 - x0), 1 - (cy - y0) / (y1 - y0))
    me.materials.append(make_material(name))
    ob = bpy.data.objects.new(name, me)
    parts_coll.objects.link(ob)
    depth = -(p["z"]) * DEPTH_STEP
    ob.location.y = depth                      # origin at layer depth (sort order)
    # skinning
    vg_bones = ["sw_" + name] if p["switch"] else p["bones"]
    groups = {b: ob.vertex_groups.new(name=b) for b in vg_bones}
    for vi, v in enumerate(me.vertices):
        if len(vg_bones) == 1:
            groups[vg_bones[0]].add([vi], 1.0, "REPLACE")
            continue
        cp = (v.co.x / S + ORIGIN[0], ORIGIN[1] - v.co.z / S)
        ws = {}
        for b in vg_bones:
            bd = bones[b]
            ws[b] = 1.0 / (seg_dist(cp, bd["head"], bd["tail"]) + 18.0) ** 4
        tot = sum(ws.values())
        for b, val in ws.items():
            val /= tot
            if val > 0.01:
                groups[b].add([vi], val, "REPLACE")
    ob.parent = arm
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.hide_select = False

# ------------------------------------------------------------------ camera
cam_data = bpy.data.cameras.new("Camera")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 2.5
cam = bpy.data.objects.new("Camera", cam_data)
cam.location = (0.05, -6.0, 0.95)
cam.rotation_euler = (math.radians(90), 0, 0)
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.resolution_x = 1080
scene.render.resolution_y = 1440
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"   # keep the painted colours exact

# ------------------------------------------------------------------ animation
CTRL_BONES = [b["name"] for b in RIG["bones"]]
D = math.radians


def new_action(name, length, cyclic=True):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    if arm.animation_data is None:
        arm.animation_data_create()
    arm.animation_data.action = act
    act.use_frame_range = True
    act.frame_start = 1
    act.frame_end = length + (0 if cyclic else 0)
    act.use_cyclic = cyclic
    return act


def key_pose(frame, rot=None, loc=None, scl=None, props=None):
    """rot: {bone: deg}; loc: {bone: (x, y)} metres in bone space; props on root"""
    rot = rot or {}
    loc = loc or {}
    scl = scl or {}
    for b in CTRL_BONES:
        pb = arm.pose.bones[b]
        pb.rotation_euler = (0, 0, D(rot.get(b, 0.0)))
        pb.keyframe_insert("rotation_euler", index=2, frame=frame, group=b)
        if b in loc or b in ("root", "hips") or b.startswith("star_"):
            lx, ly = loc.get(b, (0.0, 0.0))
            pb.location = (lx, ly, 0)
            pb.keyframe_insert("location", index=0, frame=frame, group=b)
            pb.keyframe_insert("location", index=1, frame=frame, group=b)
        if b.startswith("star_"):
            s = scl.get(b, 1.0)
            pb.scale = (s, s, 1)
            pb.keyframe_insert("scale", index=0, frame=frame, group=b)
            pb.keyframe_insert("scale", index=1, frame=frame, group=b)
    pr = {"mouth": 0, "eyes": 0, "stars": 0.0}
    pr.update(props or {})
    for k, v in pr.items():
        root[k] = v
        root.keyframe_insert(f'["{k}"]', frame=frame, group="Controls")


def fcurves(act):
    slot = act.slots[0]
    for layer in act.layers:
        for strip in layer.strips:
            cb = strip.channelbag(slot)
            if cb:
                yield from cb.fcurves


def finish(act):
    for fc in fcurves(act):
        stepped = fc.data_path.startswith('pose.bones["root"]["')
        for k in fc.keyframe_points:
            if stepped and "stars" not in fc.data_path:
                k.interpolation = "CONSTANT"
            else:
                k.interpolation = "BEZIER"
                k.handle_left_type = k.handle_right_type = "AUTO_CLAMPED"
        fc.update()


def sample(act_name, length, fn, step=2, cyclic=True):
    act = new_action(act_name, length, cyclic)
    frames = list(range(1, length + 1, step))
    if frames[-1] != length:
        frames.append(length)
    if cyclic and frames[-1] != length + 1:
        frames.append(length + 1)
    for f in frames:
        t = (f - 1) / length
        key_pose(f, **fn(t, f))
    finish(act)
    if cyclic:
        act.frame_end = length
    return act


TWO_PI = 2 * math.pi
sin, cos = math.sin, math.cos


def tail_wave(t, amp=7.0, speed=1, phase=0.65, base=None):
    base = base or {}
    return {f"tail_{i}": base.get(i, 0) + amp * (0.5 + i * 0.15) * sin(TWO_PI * speed * t - i * phase)
            for i in range(1, 8)}


# ---- idle: breathing, tail sway, blink ---------------------------------
def idle(t, f):
    b = sin(TWO_PI * t)
    r = {"chest": 1.2 * b, "spine": -0.6 * b, "neck": -0.8 * b,
         "head": 1.6 * sin(TWO_PI * t - 0.8),
         "upperarm_n": 1.5 * b, "forearm_n": 1.0 * sin(TWO_PI * t - .5),
         "upperarm_f": -2.0 * b, "forearm_f": 3 * sin(TWO_PI * t - .6),
         "hand_f": 4 * sin(TWO_PI * t - 1.0),
         "sash_1": 1.5 * sin(TWO_PI * t - 1), "sash_2": 2.5 * sin(TWO_PI * t - 1.6),
         "earring": 5 * sin(TWO_PI * t - 1.2),
         "brow_n": 0, "brow_f": 0}
    r.update(tail_wave(t, 5))
    eyes = 0
    if 30 <= f <= 32:
        eyes = 2
    elif f in (29, 33):
        eyes = 1
    return dict(rot=r, loc={"hips": (0, -0.006 * (0.5 - 0.5 * cos(TWO_PI * t)))},
                props={"eyes": eyes})


# ---- walk: in-place cycle ----------------------------------------------
def walk(t, f):
    ph = TWO_PI * t
    r = {}
    for side, off in (("n", 0.0), ("f", math.pi)):
        p = ph + off
        r[f"thigh_{side}"] = 24 * sin(p)
        r[f"shin_{side}"] = -6 - 38 * max(0.0, sin(p - 1.9)) ** 1.2
        r[f"foot_{side}"] = -0.6 * (r[f"thigh_{side}"] + r[f"shin_{side}"]) + 8 * max(0, -sin(p))
    r.update({"spine": -4 + 1.5 * cos(2 * ph), "chest": 2 * sin(ph), "neck": 1.5 * cos(2 * ph),
              "head": 2.5 * cos(2 * ph + .5),
              "upperarm_n": -8 * sin(ph) + 6, "forearm_n": 8 + 4 * sin(ph - .5),
              "upperarm_f": 22 * sin(ph), "forearm_f": 14 + 12 * sin(ph - .6),
              "hand_f": 6 * sin(ph - 1.2),
              "sash_1": 6 * sin(ph * 2 - 1), "sash_2": 8 * sin(ph * 2 - 1.8),
              "earring": 8 * sin(ph * 2 - 1.4)})
    r.update(tail_wave(t, 6, speed=1))
    return dict(rot=r, loc={"hips": (0, 0.018 * cos(2 * ph) - 0.012)}, props={"mouth": 0})


# ---- fly (เหาะ): leaning hero pose, floating -----------------------------
def fly(t, f):
    ph = TWO_PI * t
    r = {"root": -38 + 2 * sin(ph), "spine": -6, "chest": -4 + 2 * sin(ph - .4),
         "neck": 22, "head": 14 + 2 * sin(ph - .8),
         "upperarm_n": 118 + 4 * sin(ph - .6), "forearm_n": 18, "hand_n": -10,
         "trident": -150,
         "upperarm_f": -38 + 8 * sin(ph - .5), "forearm_f": 30, "hand_f": 20,
         "thigh_n": 6 + 5 * sin(ph), "shin_n": -42 + 6 * sin(ph - .5), "foot_n": -30,
         "thigh_f": -22 + 5 * sin(ph + .6), "shin_f": -70 + 6 * sin(ph), "foot_f": -25,
         "sash_1": -38 + 10 * sin(ph * 2), "sash_2": -18 + 14 * sin(ph * 2 - .9),
         "earring": -30 + 10 * sin(ph * 2 - 1)}
    r.update(tail_wave(t, 10, speed=2, base={1: -40, 2: -18, 3: -8, 4: -8, 5: -10, 6: -6, 7: 0}))
    return dict(rot=r, loc={"root": (-0.42, 0.22 + 0.03 * sin(ph))}, props={"mouth": 4})


# ---- attack: thrust with the trident (key poses) ------------------------
def trident_rel(direction, *chain):
    """trident angle relative to its parents for an absolute screen direction"""
    return direction - 90 - sum(chain)


ARM_CHAIN = ("spine", "chest", "upperarm_n", "forearm_n", "hand_n")
GUARD = {"upperarm_n": 18, "forearm_n": 32, "hand_n": 0, "spine": -2, "chest": 0,
         "thigh_n": 6, "shin_n": -8, "thigh_f": -8, "shin_f": -6, "upperarm_f": 10,
         "forearm_f": 30, "head": -2}
GUARD["trident"] = trident_rel(70, *(GUARD.get(k, 0) for k in ARM_CHAIN))
WIND = {"upperarm_n": -40, "forearm_n": 70, "hand_n": -10, "spine": 8, "chest": 6, "neck": 4,
        "head": -6, "thigh_n": 14, "shin_n": -36, "foot_n": 14, "thigh_f": -14, "shin_f": -30,
        "foot_f": 26, "upperarm_f": 45, "forearm_f": 60, "hand_f": 10,
        "sash_1": 8, "sash_2": 6, "earring": 10, "brow_n": -8, "brow_f": 8}
WIND["trident"] = trident_rel(14, *(WIND.get(k, 0) for k in ARM_CHAIN))
THRUST = {"upperarm_n": 80, "forearm_n": 6, "hand_n": -6, "spine": -12, "chest": -8,
          "neck": -6, "head": 4, "thigh_n": 38, "shin_n": -18, "foot_n": -20,
          "thigh_f": -26, "shin_f": -14, "foot_f": 30, "upperarm_f": -45, "forearm_f": 20,
          "sash_1": -14, "sash_2": -18, "earring": -25, "brow_n": -12, "brow_f": 12}
THRUST["trident"] = trident_rel(-2, *(THRUST.get(k, 0) for k in ARM_CHAIN))


def attack_action():
    act = new_action("attack_trident", 40, cyclic=False)
    tw = lambda k: tail_wave(k, 8)
    poses = [
        (1, GUARD, {"hips": (0, 0)}, {"mouth": 0}),
        (8, WIND, {"hips": (-0.05, -0.04)}, {"mouth": 0, "eyes": 1}),
        (12, WIND, {"hips": (-0.06, -0.05)}, {"mouth": 2, "eyes": 1}),
        (15, THRUST, {"hips": (0.11, -0.03)}, {"mouth": 2}),
        (24, THRUST, {"hips": (0.12, -0.035)}, {"mouth": 4}),
        (40, GUARD, {"hips": (0, 0)}, {"mouth": 0}),
    ]
    for i, (f, pose, loc, props) in enumerate(poses):
        r = dict(pose)
        r.update(tw(i / 5))
        key_pose(f, rot=r, loc=loc, props=props)
    finish(act)
    return act


# ---- talk: lip-sync style mouth cycle + gestures ------------------------
TALK_MOUTH = [1, 3, 2, 0, 1, 4, 2, 3, 1, 0, 2, 1]


def talk(t, f):
    ph = TWO_PI * t
    r = {"head": 3 * sin(2 * ph) - 2, "neck": 2 * sin(ph), "chest": 1.2 * sin(ph),
         "upperarm_f": 30 + 10 * sin(ph), "forearm_f": 70 + 15 * sin(2 * ph),
         "hand_f": 15 * sin(2 * ph + 1),
         "brow_n": 6 * max(0, sin(2 * ph)), "brow_f": -6 * max(0, sin(2 * ph)),
         "earring": 6 * sin(2 * ph - 1), "upperarm_n": 2 * sin(ph)}
    r.update(tail_wave(t, 5))
    m = TALK_MOUTH[min(int(t * len(TALK_MOUTH)), len(TALK_MOUTH) - 1)]
    return dict(rot=r, props={"mouth": m, "eyes": 1 if 0.7 < t < 0.76 else 0})


# ---- yawn: หาวเป็นดาวเป็นเดือน -------------------------------------------
STAR_PATHS = [(-0.34, 0.38, -40), (0.30, 0.46, 30), (0.42, 0.18, -20), (-0.12, 0.62, 25)]


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def yawn(t, f):
    # 0-14 inhale, 14-44 big yawn, stars burst at 20-50, 50-72 settle
    inhale = ease((f - 1) / 14)
    open_ = ease((f - 12) / 6) * (1 - ease((f - 44) / 6))
    r = {"head": 16 * open_ + 4 * inhale * (1 - open_), "neck": 8 * open_,
         "chest": 6 * open_, "spine": 3 * open_,
         "upperarm_f": -30 * open_ + 8, "forearm_f": 110 * open_ + 10 * (1 - open_),
         "hand_f": 20 * open_,
         "upperarm_n": -4 * open_, "brow_n": 12 * open_, "brow_f": -12 * open_,
         "earring": 8 * open_}
    r.update(tail_wave(t, 6))
    tail_curl = 14 * open_
    for i in range(1, 8):
        r[f"tail_{i}"] += tail_curl * 0.6
    mouth = 0
    eyes = 0
    if f >= 6:
        eyes = 1
    if 12 <= f < 46:
        mouth, eyes = 5, 2
    if f >= 46:
        mouth, eyes = 4, 0
    loc, scl = {}, {}
    stars_on = 1.0 if 18 <= f <= 70 else 0.0
    for i, (dx, dy, spin) in enumerate(STAR_PATHS):
        k = ease((f - 18 - i * 3) / 16)
        bob = 0.012 * sin(TWO_PI * (f / 24.0) + i)
        loc[f"star_{i + 1}"] = (dx * k, dy * k + bob * k)
        fade = 1 - ease((f - 62) / 8)
        scl[f"star_{i + 1}"] = (0.2 + 0.9 * k) * fade
        r[f"star_{i + 1}"] = spin * k + 8 * sin(TWO_PI * f / 30 + i) * k
    return dict(rot=r, loc=loc, scl=scl, props={"mouth": mouth, "eyes": eyes, "stars": stars_on})


acts = [
    sample("idle", 48, idle, step=2),
    sample("walk", 28, walk, step=2),
    sample("fly", 36, fly, step=3),
    attack_action(),
    sample("talk", 48, talk, step=2),
    sample("yawn_stars", 72, yawn, step=2, cyclic=False),
]
for a in acts:
    a.frame_start = 1

# rest/bind pose action so the file opens neutral
rest = new_action("rest_pose", 1, cyclic=False)
key_pose(1)
finish(rest)

arm.animation_data.action = bpy.data.actions["idle"]
scene.frame_start, scene.frame_end = 1, 48
bpy.ops.object.mode_set(mode="OBJECT")

if __name__ == "__main__":
    out = os.path.join(ROOT, f"hanuman_rig_{VARIANT}.blend" if VARIANT else "hanuman_rig.blend")
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=True, relative_remap=True)
    for img in bpy.data.images:
        img.pack()
    bpy.ops.wm.save_mainfile(compress=True)
    print("saved", out, [a.name for a in bpy.data.actions])
