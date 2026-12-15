"""Act 0 — cold open: Longka burning at night, Hanuman on the gate tower.
Shots 001-007 of storyboard.md, cut to the narration timing (story/audio/timing.json).

run: python3 tools/scenes/act0_lanka.py      -> scenes/act0_lanka.blend
"""
import json
import math
import os
import random
import sys

import bpy  # noqa: I001  (bpy must load before bmesh)
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import scene_lib as L  # noqa: E402

ROOT = L.ROOT
rnd = random.Random(11)
T = json.load(open(os.path.join(ROOT, "story", "audio", "timing.json")))

sc = L.new_file("ACT0_Lanka")
sc.eevee.volumetric_tile_size = "8"
sc.eevee.shadow_pool_size = "1024"
sc.view_settings.exposure = 0.3
world = bpy.data.worlds.new("Night")
sc.world = world

# ------------------------------------------------------------------ sky
nt = world.node_tree
nt.nodes.clear()
N, LK = nt.nodes.new, nt.links.new
out = N("ShaderNodeOutputWorld")
tc = N("ShaderNodeTexCoord")
sepz = N("ShaderNodeSeparateXYZ")
LK(tc.outputs["Generated"], sepz.inputs[0])
grad = N("ShaderNodeValToRGB")
LK(sepz.outputs["Z"], grad.inputs["Fac"])
g = grad.color_ramp
g.elements[0].position, g.elements[0].color = 0.0, (*L.hexc("#6a2412"), 1)   # glow at horizon
g.elements[1].position, g.elements[1].color = 0.42, (*L.hexc("#04050d"), 1)
e = g.elements.new(0.13); e.color = (*L.hexc("#24102c"), 1)
stars = N("ShaderNodeTexVoronoi"); stars.feature = "F1"
stars.inputs["Scale"].default_value = 260
LK(tc.outputs["Generated"], stars.inputs["Vector"])
st = N("ShaderNodeMapRange")
LK(stars.outputs["Distance"], st.inputs["Value"])
st.inputs["From Min"].default_value = 0.0
st.inputs["From Max"].default_value = 0.06
st.inputs["To Min"].default_value = 1.0
st.inputs["To Max"].default_value = 0.0
stm = N("ShaderNodeMath"); stm.operation = "MULTIPLY"
LK(st.outputs["Result"], stm.inputs[0])
up = N("ShaderNodeMapRange")
LK(sepz.outputs["Z"], up.inputs["Value"])
up.inputs["From Min"].default_value = 0.15
up.inputs["From Max"].default_value = 0.45
LK(up.outputs["Result"], stm.inputs[1])
add = N("ShaderNodeMix"); add.data_type = "RGBA"; add.blend_type = "ADD"
add.inputs["Factor"].default_value = 1.0
LK(grad.outputs["Color"], add.inputs["A"])
LK(stm.outputs[0], add.inputs["B"])
bg = N("ShaderNodeBackground"); bg.inputs["Strength"].default_value = 1.0
LK(add.outputs["Result"], bg.inputs["Color"])
LK(bg.outputs[0], out.inputs["Surface"])
# a little world haze picks up the fire light
vol = N("ShaderNodeVolumePrincipled")
vol.inputs["Density"].default_value = 0.006
vol.inputs["Color"].default_value = (1.0, 0.85, 0.75, 1)
vol.inputs["Anisotropy"].default_value = 0.3
# world haze disabled: low-res volumetrics band badly in close-ups
# LK(vol.outputs[0], out.inputs["Volume"])

C_SET = L.collection("SET_Lanka")
C_FX = L.collection("FX_Fire")
C_CAM = L.collection("Cameras")

M = {
    "sea": L.material("sea", L.hexc("#06121e"), rough=0.08, spec=0.6),
    "ground": L.material("ground", L.hexc("#2a1c16"), rough=0.95),
    "stone": L.material("stone_red", L.hexc("#6e3127"), rough=0.85),
    "stone2": L.material("stone_dark", L.hexc("#3b2420"), rough=0.9),
    "wall": L.material("wall_ochre", L.hexc("#8a5a34"), rough=0.85),
    "roof": L.material("roof_green", L.hexc("#1d3a2c"), rough=0.6),
    "roof2": L.material("roof_red", L.hexc("#5c1717"), rough=0.6),
    "gold": L.material("gold", L.hexc("#d59a2a"), rough=0.32, metal=1.0),
    "wood": L.material("wood", L.hexc("#4a2b1a"), rough=0.8),
    "char": L.material("charred", L.hexc("#140c0a"), rough=0.95),
    "moon": L.material("moon", (1, 1, 1), emit=(1.0, 0.93, 0.8), emit_strength=18),
    "ember": L.material("ember", (1, 0.4, 0.05), emit=(1.0, 0.42, 0.06), emit_strength=40),
    "window": L.material("window_glow", (0.2, 0.05, 0), emit=(1.0, 0.45, 0.1), emit_strength=8),
}

# sea + island
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=700)
sea = L.mesh_object("Sea", bm, M["sea"], C_SET)
tex = bpy.data.textures.new("waves", "CLOUDS"); tex.noise_scale = 1.4
# small waves via normal: use a bump in the material
sn = M["sea"].node_tree
bump = sn.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.35
wv = sn.nodes.new("ShaderNodeTexWave"); wv.inputs["Scale"].default_value = 0.35
wv.inputs["Distortion"].default_value = 6
sn.links.new(wv.outputs["Fac"], bump.inputs["Height"])
sn.links.new(bump.outputs["Normal"], sn.nodes["Principled BSDF"].inputs["Normal"])

bm = bmesh.new()
L.bm_box(bm, (0, 60, -1.0), (190, 168, 3.0))
L.mesh_object("Island", bm, M["ground"], C_SET)
GROUND = 0.5

# ------------------------------------------------------------------ architecture
def prasat(name, c, s=1.0, spire=True, mats=("stone", "roof", "gold", "wall")):
    """Thai-style palace: plinth, hall, stacked roofs, prang spire"""
    x, y, z = c
    bm = bmesh.new()
    # plinth steps
    L.bm_box(bm, (x, y, z + 0.8 * s), (24 * s, 24 * s, 1.6 * s), 0)
    L.bm_box(bm, (x, y, z + 2.2 * s), (20 * s, 20 * s, 1.2 * s), 0)
    # hall
    L.bm_box(bm, (x, y, z + 6.3 * s), (15 * s, 15 * s, 7.0 * s), 3)
    # columns rows on the front
    for k in range(6):
        L.bm_box(bm, (x - 6.3 * s + k * 2.52 * s, y - 8.2 * s, z + 6.0 * s), (0.8 * s, 0.8 * s, 6.4 * s), 0)
    # stacked roofs (green, gold eaves)
    zz = z + 9.8 * s
    w = 22 * s
    for tier in range(3):
        L.bm_frustum(bm, (x, y, zz), w, w, w * 0.62, w * 0.62, 2.6 * s, 1)
        L.bm_box(bm, (x, y, zz + 0.1 * s), (w * 1.01, w * 1.01, 0.25 * s), 2)
        zz += 2.6 * s
        w *= 0.62
        L.bm_box(bm, (x, y, zz + 0.6 * s), (w * 0.8, w * 0.8, 1.2 * s), 3)
        zz += 1.2 * s
    if spire:
        r = w * 0.42
        for k in range(7):                    # prang: bulging stacked rings
            h = 2.2 * s
            r1 = r * (0.86 if k < 3 else 0.78)
            L.bm_frustum(bm, (x, y, zz), r * 2, r * 2, r1 * 2, r1 * 2, h, 0 if k % 2 == 0 else 3, 8)
            L.bm_frustum(bm, (x, y, zz + h), r1 * 2.25, r1 * 2.25, r1 * 2.0, r1 * 2.0, 0.35 * s, 2, 8)
            zz += h + 0.35 * s
            r = r1
        L.bm_cone(bm, (x, y, zz), r, 4.5 * s, 2, 8)
        L.bm_cyl(bm, (x, y, zz + 4.5 * s), 0.12 * s, 3.0 * s, 2, 6)
    ob = L.mesh_object(name, bm, [M[m] for m in mats], C_SET)
    return ob, zz


def gate_tower(name, c, s=1.0):
    """tall square tower with a flat terrace (Hanuman stands here)"""
    x, y, z = c
    bm = bmesh.new()
    L.bm_box(bm, (x, y, z + 6.5 * s), (7 * s, 7 * s, 13 * s), 0)
    L.bm_box(bm, (x, y, z + 13.2 * s), (8.4 * s, 8.4 * s, 0.6 * s), 1)   # terrace floor: stone, not gold
    for k in range(8):                       # parapet merlons around the terrace edge
        for side in range(4):
            t = -3.6 + k * 1.03
            px, py = [(t, -3.9), (t, 3.9), (-3.9, t), (3.9, t)][side]
            if side == 0 and -2.2 < t < 2.2:
                continue                      # gap in the front parapet: Hanuman's spot
            L.bm_box(bm, (x + px * s, y + py * s, z + 13.9 * s), (0.55 * s, 0.55 * s, 0.9 * s), 1)
    for k in range(3):                       # arched window slits glowing with fire
        L.bm_box(bm, (x - 2 * s + k * 2 * s, y - 3.52 * s, z + 9 * s), (0.7 * s, 0.1, 2.0 * s), 3)
    ob = L.mesh_object(name, bm, [M["stone2"], M["stone"], M["gold"], M["window"]], C_SET)
    return ob, z + 13.5 * s


def house(name, c, w, d, h, roof_mat):
    x, y, z = c
    bm = bmesh.new()
    L.bm_box(bm, (x, y, z + 0.4), (w + 0.6, d + 0.6, 0.8), 2)          # stilts base
    L.bm_box(bm, (x, y, z + 0.8 + h / 2), (w, d, h), 0)
    L.bm_gable_roof(bm, (x, y, z + 0.8 + h), w, d, h * 1.15, 0.5, 1)
    L.bm_box(bm, (x, y - d / 2 - 0.02, z + 0.8 + h * 0.45), (w * 0.3, 0.06, h * 0.35), 3)
    ob = L.mesh_object(name, bm, [M["wall"], M[roof_mat], M["wood"], M["window"]], C_SET)
    ob.rotation_euler.z = rnd.choice([0, 0, math.pi / 2, rnd.uniform(-0.2, 0.2)])
    return ob


palace, palace_top = prasat("Palace_Main", (6, 26, GROUND), 1.0)
prasat("Palace_East", (46, 40, GROUND), 0.6, mats=("stone", "roof2", "gold", "wall"))
prasat("Palace_West", (-40, 46, GROUND), 0.55, mats=("stone", "roof2", "gold", "wall"))
tower, TERRACE_Z = gate_tower("Gate_Tower", (-14, -4, GROUND), 1.0)

# city wall along the shore
bm = bmesh.new()
L.bm_box(bm, (0, -20, GROUND + 3), (150, 3, 6), 0)
for k in range(38):
    L.bm_box(bm, (-74 + k * 4, -21.2, GROUND + 6.6), (1.6, 1.2, 1.2), 1)
for xx in (-60, -36, 30, 56):
    L.bm_box(bm, (xx, -20, GROUND + 5), (6, 6, 10), 1)
    L.bm_frustum(bm, (xx, -20, GROUND + 10), 7.5, 7.5, 0.2, 0.2, 6, 2)
L.mesh_object("City_Wall", bm, [M["stone2"], M["stone"], M["roof2"]], C_SET)

# houses
houses = []
avoid = [((6, 26), 16), ((-14, -4), 7), ((46, 40), 10), ((-40, 46), 10)]
tries = 0
while len(houses) < 95 and tries < 2000:
    tries += 1
    x, y = rnd.uniform(-70, 72), rnd.uniform(-14, 90)
    if any((x - a) ** 2 + (y - b) ** 2 < r * r for (a, b), r in avoid):
        continue
    if any((x - h[0]) ** 2 + (y - h[1]) ** 2 < 7.5 ** 2 for h in houses):
        continue
    w, d, hh = rnd.uniform(4, 7), rnd.uniform(4, 6), rnd.uniform(2.6, 4)
    ob = house(f"House_{len(houses):03d}", (x, y, GROUND), w, d, hh,
               rnd.choice(["roof", "roof2", "roof2"]))
    houses.append((x, y, w, d, hh, ob))

# moon
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=True, radius=14, segments=48)
moon = L.mesh_object("Moon", bm, M["moon"], C_SET)
moon.location = (-150, 520, 160)
moon.rotation_euler = (math.radians(80), 0, math.radians(-15))
md = bpy.data.lights.new("Moonlight", "SUN")
md.energy = 0.35
md.color = (0.55, 0.65, 1.0)
md.angle = math.radians(1.5)
moonlight = L.link(bpy.data.objects.new("Moonlight", md), C_SET)
moonlight.rotation_euler = (math.radians(58), 0, math.radians(200))

# ------------------------------------------------------------------ fire
flame_mats = [L.flame_material(f"M_Flame_{k}", strength=12, seed=k * 3.7, speed=1.4 + 0.25 * k)
              for k in range(4)]
smoke_mats = [L.smoke_material(f"M_Smoke_{k}", seed=k * 5.1, density=0.45) for k in range(3)]
n_lights = 0


def burn(x, y, z, size, light=True):
    global n_lights
    for k in range(rnd.randint(2, 3)):
        w = size * rnd.uniform(0.8, 1.3)
        h = size * rnd.uniform(1.2, 2.0)
        L.cross_card(f"Flame_{x:.0f}_{y:.0f}_{k}", (x + rnd.uniform(-size, size) * 0.4,
                     y + rnd.uniform(-size, size) * 0.4, z),
                     w, h, rnd.choice(flame_mats), C_FX, rot=rnd.uniform(0, math.pi))
    if light and n_lights < 18:
        n_lights += 1
        lo = L.flicker_light(f"FireLight_{n_lights:02d}", (x, y, z + size * 0.8),
                             rnd.uniform(4000, 7000) * size / 4, (1.0, 0.42, 0.12), radius=size * 0.5,
                             phase=rnd.uniform(0, 6), coll=C_FX)
        lo.data.use_shadow = n_lights <= 6


for (x, y, w, d, hh, ob) in houses:
    if rnd.random() < 0.5:
        burn(x, y, GROUND + 0.8 + hh * 1.2, rnd.uniform(3.5, 6), light=rnd.random() < 0.55)
        ob.data.materials[1] = M["char"] if rnd.random() < 0.4 else ob.data.materials[1]
# palace roofs on fire
for (dx, dy, dz, s) in ((-9, -9, 10.5, 5), (9, -9, 10.5, 5.5), (-9, 9, 10.5, 5), (6, -5, 14.5, 4)):
    burn(6 + dx, 26 + dy, GROUND + dz, s)
burn(46, 34, GROUND + 7, 4.5)
burn(-36, 40, GROUND + 7, 4.5)
# fire at the foot of the gate tower (lights Hanuman from below)
burn(-8, -9, GROUND + 0.5, 5)
burn(-20, -1, GROUND + 0.5, 4.5)

# smoke columns
for k in range(10):
    x, y = rnd.uniform(-60, 60), rnd.uniform(15, 85)
    ob = L.cross_card(f"Smoke_{k:02d}", (x, y, 12), 26, 30, rnd.choice(smoke_mats), C_FX,
                      rot=rnd.uniform(0, 3), n=2)
    L.driver(ob, "location", f"{12 + rnd.uniform(0, 6):.1f}+frame*0.025", index=2)

# embers: particles rising over the city
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=55)
emitter = L.mesh_object("Ember_Emitter", bm, None, C_FX)
emitter.location = (0, 30, 4)
emitter.hide_render = True
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.09)
ember = L.mesh_object("Ember", bm, M["ember"], C_FX)
ember.location = (0, 0, -50)
ps_mod = emitter.modifiers.new("embers", "PARTICLE_SYSTEM")
ps = ps_mod.particle_system.settings
ps.count = 2500
ps.frame_start, ps.frame_end = -200, 1000
ps.lifetime, ps.lifetime_random = 160, 0.6
ps.normal_factor = 2.2
ps.factor_random = 1.6
ps.effector_weights.gravity = 0.0
ps.brownian_factor = 0.6
ps.render_type = "OBJECT"
ps.instance_object = ember
ps.particle_size, ps.size_random = 1.0, 0.7
ps.use_rotation_instance = False
emitter.show_instancer_for_render = False

# ------------------------------------------------------------------ Hanuman
rig, parts = L.append_character("hanuman_rig.blend")
rig.location = (-14, -7.25, TERRACE_Z)
L.nla_clip(rig, "idle", 1, repeat=30)
rig.animation_data.action = None
pb = rig.pose.bones
root = pb["root"]
# tail on fire: flame card on the tail tip
tail_fire = L.cross_card("Hanuman_TailFire", (0, 0, 0), 0.34, 0.62, flame_mats[2], C_FX)
def follow_tail(ob, z_off=0.0):
    c = ob.constraints.new("COPY_LOCATION")
    c.target, c.subtarget, c.head_tail = rig, "tail_7", 1.0
    ob.location = (-0.16, 0.10, z_off)       # behind and clear of the face
    c.use_offset = True


follow_tail(tail_fire, -0.15)
tf_light = L.flicker_light("Hanuman_TailLight", (0, 0, 0), 22, (1.0, 0.45, 0.12), 0.2, 1.3, C_FX)
follow_tail(tf_light, 0.25)
# character fill/rim so he reads against the sky
kd = bpy.data.lights.new("Hanuman_Rim", "AREA"); kd.energy = 260; kd.size = 2
kd.color = (0.5, 0.62, 1.0)
rim = L.link(bpy.data.objects.new("Hanuman_Rim", kd), C_SET)
rim.location = (-16.5, -3.5, TERRACE_Z + 2.2)
L.look_at(rim, (-14, -7.25, TERRACE_Z + 1))
kd2 = bpy.data.lights.new("Hanuman_FireKey", "AREA"); kd2.energy = 750; kd2.size = 2.5
kd2.color = (1.0, 0.40, 0.10)
fk = L.link(bpy.data.objects.new("Hanuman_FireKey", kd2), C_SET)
fk.location = (-9.5, -13.0, TERRACE_Z + 2.6)
L.look_at(fk, (-14, -7.25, TERRACE_Z + 1))


# ------------------------------------------------------------------ shots
def line_time(section, i=0, edge="start"):
    ls = [l for l in T["lines"] if l["section"] == section]
    return ls[i][edge]


HX, HY, HZ = -14, -7.25, TERRACE_Z
FACE = Vector((HX + 0.04, HY, HZ + 1.34))
S = L.sec
shots = []

c1 = L.camera("C001_EWS_sea", (34, -170, 7), (2, 20, 14), 32, C_CAM)
L.key_cam(c1, S(0), loc=(34, -170, 7), target=(2, 20, 14))
L.key_cam(c1, S(6.0), loc=(28, -138, 8), target=(2, 20, 15))
shots.append((S(0), c1, "001"))

c2 = L.camera("C002_WS_roofs", (44, -6, 12), (14, 30, 6), 28, C_CAM)
L.key_cam(c2, S(6.0), loc=(44, -6, 12), target=(14, 30, 6))
L.key_cam(c2, S(10.0), loc=(30, -10, 12.5), target=(4, 28, 7))
shots.append((S(6.0), c2, "002"))

t3 = line_time("S02", 0, "start") - 0.2
c3 = L.camera("C003_MS_lowangle", (HX + 1.8, HY - 4.2, HZ - 1.6), (HX, HY, HZ + 0.5), 38, C_CAM)
L.key_cam(c3, S(t3), loc=(HX + 1.8, HY - 4.2, HZ - 1.6), target=(HX, HY, HZ + 0.45))
L.key_cam(c3, S(14.5), loc=(HX + 1.6, HY - 3.8, HZ - 1.4), target=(HX, HY, HZ + 1.25))
shots.append((S(t3), c3, "003"))

t4 = line_time("S02", 1, "start") - 0.1
c4 = L.camera("C004_CU_face", FACE + Vector((0.9, -1.6, 0.05)), FACE, 50, C_CAM)
L.key_cam(c4, S(t4), loc=FACE + Vector((0.9, -1.75, 0.0)), target=FACE + Vector((0, 0, -0.05)))
L.key_cam(c4, S(20.4), loc=FACE + Vector((0.75, -1.45, 0.02)), target=FACE)
shots.append((S(t4), c4, "004"))

t5 = line_time("S03", 0, "start") - 0.3
c5 = L.camera("C005_MCU_push", FACE + Vector((1.4, -3.4, -0.4)), FACE + Vector((0, 0, -0.4)), 40, C_CAM)
L.key_cam(c5, S(t5), loc=FACE + Vector((1.6, -3.8, -0.45)), target=FACE + Vector((0, 0, -0.42)))
t_title = line_time("S03", 2, "start") + 0.55          # "เขาคือ… | หนุมาน"
L.key_cam(c5, S(t_title), loc=FACE + Vector((1.0, -2.4, -0.25)), target=FACE + Vector((0, 0, -0.25)))
shots.append((S(t5), c5, "005"))

c6 = L.camera("C006_title_sky", (-30, -40, 9), (10, 60, 34), 24, C_CAM)
L.key_cam(c6, S(t_title), loc=(-30, -40, 9), target=(10, 60, 34))
L.key_cam(c6, S(t_title + 4.6), loc=(-30, -40, 11), target=(10, 60, 38))
shots.append((S(t_title), c6, "006"))

t7 = line_time("S04", 0, "start") + 1.0
end7 = line_time("S04", 0, "end") + 1.2
c7 = L.camera("C007_EWS_high", (-70, -95, 40), (6, 26, 8), 30, C_CAM)
L.key_cam(c7, S(t7), loc=(-70, -95, 40), target=(6, 26, 8))
L.key_cam(c7, S(end7), loc=(-84, -118, 52), target=(6, 26, 10))
shots.append((S(t7), c7, "007"))

for f, cam, nm in shots:
    L.cut(f, cam, nm)
    if nm in ("003", "004", "005"):
        L.face_camera(rig, cam, f, extra_deg=-12 if nm == "003" else -18)
sc.camera = c1
# face controls through the shots
for f, m, e in ((S(0), 0, 0), (S(16.0), 0, 0), (S(16.2), 0, 1), (S(16.35), 0, 2), (S(16.5), 0, 0),
                (S(t_title - 0.3), 0, 0), (S(t_title), 4, 0)):
    root["mouth"], root["eyes"] = m, e
    root.keyframe_insert('["mouth"]', frame=f)
    root.keyframe_insert('["eyes"]', frame=f)
for fc in L.fcurves_of(rig):
    if '["mouth"]' in fc.data_path or '["eyes"]' in fc.data_path:
        for k in fc.keyframe_points:
            k.interpolation = "CONSTANT"
rig["shading_flat"] = 0.05

sc.frame_start, sc.frame_end = 1, S(end7)
for c in (c1, c2, c3, c4, c5, c6, c7):
    for fc in L.fcurves_of(c) + L.fcurves_of(c.data):
        for k in fc.keyframe_points:
            k.interpolation = "BEZIER"
            k.handle_left_type = k.handle_right_type = "AUTO_CLAMPED"
            k.easing = "EASE_IN_OUT"

meta = {"shots": [{"shot": nm, "frame": f, "camera": cam.name} for f, cam, nm in shots],
        "frame_end": sc.frame_end, "t_title": t_title,
        "overlays": [
            {"name": "place_lanka", "kind": "place", "text": "กรุงลงกา", "sub": "ยามค่ำคืน",
             "t0": 6.3, "t1": 9.9},
            {"name": "title_main", "kind": "title", "text": "หนุมาน", "sub": "ทหารเอกแห่งรามเกียรติ์",
             "t0": t_title + 0.1, "t1": t7 + 0.2},
        ]}
os.makedirs(os.path.join(ROOT, "scenes"), exist_ok=True)
json.dump(meta, open(os.path.join(ROOT, "scenes", "act0_lanka.json"), "w"), indent=1)
out = os.path.join(ROOT, "scenes", "act0_lanka.blend")
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
print("saved", out, meta)
