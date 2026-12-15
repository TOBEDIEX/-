"""Shared helpers for building the episode scenes in Blender (bpy 5.x).

Conventions
- 24 fps, 1920x1080, EEVEE, AgX
- a 2.5D character faces -Y; every shot keys the rig's Z rotation so the
  character plane faces that shot's camera (see face_camera)
- cuts = timeline markers bound to cameras (marker.camera)
"""
import json
import math
import os
import random

import bpy  # noqa: I001  (bpy must load before bmesh)
import bmesh
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
FPS = 24


def sec(t):
    """seconds -> frame number (frame 1 = 0 s)"""
    return int(round(t * FPS)) + 1


# ------------------------------------------------------------------ scene
def new_file(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.name = name
    sc.render.fps = FPS
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    sc.render.engine = "BLENDER_EEVEE"
    ee = sc.eevee
    ee.taa_render_samples = 32
    ee.use_shadows = True
    ee.use_raytracing = True
    ee.use_volumetric_shadows = True
    ee.volumetric_tile_size = "4"
    ee.use_fast_gi = True
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Punchy"
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = "PNG"
    return sc


def material(name, color, rough=0.8, metal=0.0, emit=None, emit_strength=0.0, spec=0.3):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Specular IOR Level"].default_value = spec
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    m.diffuse_color = (*color, 1)
    return m


def hexc(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def link(ob, coll=None):
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def collection(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c


def mesh_object(name, bm, mat=None, coll=None, smooth=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    if mat:
        if isinstance(mat, (list, tuple)):
            for x in mat:
                me.materials.append(x)
        else:
            me.materials.append(mat)
    return link(bpy.data.objects.new(name, me), coll)


def driver(owner, path, expr, index=-1, variables=()):
    """variables: (name, id_type, id, data_path)"""
    fc = owner.driver_add(path, index) if index >= 0 else owner.driver_add(path)
    d = fc.driver
    d.type = "SCRIPTED"
    for n, idt, idd, dp in variables:
        v = d.variables.new()
        v.name = n
        v.type = "SINGLE_PROP"
        v.targets[0].id_type = idt
        v.targets[0].id = idd
        v.targets[0].data_path = dp
    d.expression = expr
    return fc


# ------------------------------------------------------------------ primitives (bmesh)
def bm_box(bm, c, size, mat_index=0):
    m = Matrix.Translation(Vector(c)) @ Matrix.Diagonal((*size, 1)).to_4x4()
    r = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    for f in {f for v in r["verts"] for f in v.link_faces}:
        f.material_index = mat_index
    return r


def bm_frustum(bm, c, w0, d0, w1, d1, h, mat_index=0, segments=4, rot=0.0):
    """rectangular (segments=4) or n-sided frustum, base centred at c"""
    cx, cy, cz = c
    bot, top = [], []
    k_ap = 0.5 / math.cos(math.pi / segments)     # apothem = half of w / d
    for k in range(segments):
        a = rot + math.pi / segments + k * 2 * math.pi / segments
        bot.append(bm.verts.new((cx + math.cos(a) * w0 * k_ap, cy + math.sin(a) * d0 * k_ap, cz)))
        top.append(bm.verts.new((cx + math.cos(a) * w1 * k_ap, cy + math.sin(a) * d1 * k_ap, cz + h)))
    faces = [bm.faces.new((bot[k], bot[(k + 1) % segments], top[(k + 1) % segments], top[k]))
             for k in range(segments)]
    faces.append(bm.faces.new(list(reversed(bot))))
    if w1 > 1e-4 or d1 > 1e-4:
        faces.append(bm.faces.new(top))
    for f in faces:
        f.material_index = mat_index
    return faces


def bm_cone(bm, c, r, h, mat_index=0, seg=8):
    return bm_frustum(bm, c, r * 2, r * 2, 0.0, 0.0, h, mat_index, seg)


def bm_cyl(bm, c, r, h, mat_index=0, seg=8):
    return bm_frustum(bm, c, r * 2, r * 2, r * 2, r * 2, h, mat_index, seg)


def bm_gable_roof(bm, c, w, d, h, overhang=0.3, mat_index=0):
    """steep Thai gable roof along X, eaves at c.z"""
    cx, cy, cz = c
    w2, d2 = w / 2 + overhang, d / 2 + overhang
    v = [bm.verts.new(p) for p in ((cx - w2, cy - d2, cz), (cx + w2, cy - d2, cz),
                                   (cx + w2, cy + d2, cz), (cx - w2, cy + d2, cz),
                                   (cx - w2 * 0.92, cy, cz + h), (cx + w2 * 0.92, cy, cz + h))]
    fs = [bm.faces.new((v[0], v[1], v[5], v[4])), bm.faces.new((v[2], v[3], v[4], v[5])),
          bm.faces.new((v[1], v[2], v[5])), bm.faces.new((v[3], v[0], v[4]))]
    for f in fs:
        f.material_index = mat_index
    return fs


# ------------------------------------------------------------------ characters
def append_character(blend, rig_name="Hanuman_Rig", parts_coll="Hanuman_Parts", suffix=""):
    """Append a rig + its part collection (+ all actions) from a character .blend."""
    path = os.path.join(ROOT, blend)
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = [rig_name]
        dst.collections = [parts_coll]
        dst.actions = list(src.actions)
    rig = dst.objects[0]
    coll = dst.collections[0]
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.scene.collection.children.link(coll)
    if suffix:
        rig.name += suffix
        coll.name += suffix
    return rig, coll


def set_action(rig, name):
    rig.animation_data.action = bpy.data.actions[name]
    if rig.animation_data.action_slot is None and rig.animation_data.action.slots:
        rig.animation_data.action_slot = rig.animation_data.action.slots[0]


def nla_clip(rig, action, start, repeat=1.0, blend_in=0, name=None):
    """Place an action on the rig's NLA so different shots can use different moves."""
    ad = rig.animation_data or rig.animation_data_create()
    tr = ad.nla_tracks.new()
    tr.name = name or action
    st = tr.strips.new(action, int(start), bpy.data.actions[action])
    st.repeat = repeat
    st.blend_in = blend_in
    st.extrapolation = "HOLD"
    return st


# ------------------------------------------------------------------ cameras & cuts
def camera(name, loc, target, lens=35.0, coll=None):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.clip_start, cd.clip_end = 0.05, 2000
    cd.sensor_width = 36
    cam = link(bpy.data.objects.new(name, cd), coll)
    cam.location = loc
    look_at(cam, target)
    return cam


def look_at(ob, target):
    d = Vector(target) - Vector(ob.location)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def key_cam(cam, frame, loc=None, target=None, lens=None):
    if loc is not None:
        cam.location = loc
        cam.keyframe_insert("location", frame=frame)
    if target is not None:
        look_at(cam, target)
        cam.keyframe_insert("rotation_euler", frame=frame)
    if lens is not None:
        cam.data.lens = lens
        cam.data.keyframe_insert("lens", frame=frame)


def cut(frame, cam, name):
    sc = bpy.context.scene
    m = sc.timeline_markers.new(name, frame=frame)
    m.camera = cam
    return m


def face_camera(rig, cam, frame, extra_deg=0.0):
    """key rig Z rotation so the 2.5D character plane faces the camera"""
    d = Vector(cam.location) - Vector(rig.location)
    yaw = math.atan2(-d.x, -d.y)          # plane normal is -Y
    rig.rotation_euler = (0, 0, yaw + math.radians(extra_deg))
    rig.keyframe_insert("rotation_euler", index=2, frame=frame)
    fc = [f for f in fcurves_of(rig) if f.data_path == "rotation_euler" and f.array_index == 2]
    for f in fc:
        for k in f.keyframe_points:
            k.interpolation = "CONSTANT"


def fcurves_of(idb):
    ad = idb.animation_data
    if not ad or not ad.action:
        return []
    act = ad.action
    slot = ad.action_slot or (act.slots[0] if act.slots else None)
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            cb = strip.channelbag(slot) if slot else None
            if cb:
                out.extend(cb.fcurves)
    return out


# ------------------------------------------------------------------ FX materials
def flame_material(name="M_Flame", strength=14.0, seed=0.0, speed=1.6):
    """animated procedural flame for cross-cards (emission + alpha).
    v2: domain-warped silhouette -> separate licking tongues instead of a clean cone"""
    m = bpy.data.materials.new(name)
    m.surface_render_method = "BLENDED"
    m.use_transparent_shadow = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new

    def op(kind, a, b=None, clamp=False):
        n = N("ShaderNodeMath"); n.operation = kind; n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L(v, n.inputs[i])
        return n.outputs[0]

    def noise4(vec, w, scale, detail, rough=0.55):
        n = N("ShaderNodeTexNoise"); n.noise_dimensions = "4D"
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough
        L(vec, n.inputs["Vector"]); L(w, n.inputs["W"])
        return n.outputs["Fac"]

    out = N("ShaderNodeOutputMaterial")
    tc = N("ShaderNodeTexCoord")
    sep = N("ShaderNodeSeparateXYZ"); L(tc.outputs["UV"], sep.inputs[0])
    X, Y = sep.outputs["X"], sep.outputs["Y"]
    t = N("ShaderNodeValue"); t.label = "time"
    driver(t.outputs[0], "default_value", f"frame/24*{speed}+{seed}")
    T = t.outputs[0]
    # scrolling coords, stretched vertically so features read as tongues
    c1 = N("ShaderNodeCombineXYZ")
    L(op("MULTIPLY", X, 1.0), c1.inputs["X"])
    L(op("SUBTRACT", op("MULTIPLY", Y, 0.55), T), c1.inputs["Y"])
    c1.inputs["Z"].default_value = seed
    # low-freq warp of x, growing with height (base stays planted)
    warp = op("SUBTRACT", noise4(c1.outputs[0], op("MULTIPLY", T, 0.35), 2.6, 2), 0.5)
    hgain = op("ADD", op("MULTIPLY", Y, 0.95), 0.06)
    xw = op("ADD", X, op("MULTIPLY", warp, hgain))
    # round-shouldered silhouette: half-width = 0.46*(1-y)^0.75
    half = op("MULTIPLY", op("POWER", op("SUBTRACT", 1.0, Y, clamp=True), 0.75), 0.46)
    dx = op("ABSOLUTE", op("SUBTRACT", xw, 0.5))
    body = op("SUBTRACT", 1.0, op("DIVIDE", dx, op("MAXIMUM", half, 0.001)), clamp=True)
    # tongues: vertical streak noise splits the top into several licks
    c2 = N("ShaderNodeCombineXYZ")
    L(op("MULTIPLY", xw, 5.2), c2.inputs["X"])
    L(op("SUBTRACT", op("MULTIPLY", Y, 1.1), op("MULTIPLY", T, 1.25)), c2.inputs["Y"])
    c2.inputs["Z"].default_value = seed * 1.7
    tongue = noise4(c2.outputs[0], T, 1.6, 4, 0.5)
    tg = op("MULTIPLY", op("SUBTRACT", op("ADD", tongue, 0.12), op("MULTIPLY", Y, 0.78)), 2.6, clamp=True)
    # fine turbulence
    fine = noise4(c1.outputs[0], T, 5.5, 6, 0.6)
    # combine; vertical fade keeps the base dense, top ragged
    vfade = op("MULTIPLY", op("SUBTRACT", 1.0, op("POWER", Y, 1.4), clamp=True),
               op("MULTIPLY", Y, 14.0, clamp=True))          # soft base, no hard edge
    dens = op("MULTIPLY", op("MULTIPLY", body, tg), op("ADD", op("MULTIPLY", fine, 1.1), 0.35))
    dens = op("MULTIPLY", op("MULTIPLY", dens, vfade), 1.3)
    ramp = N("ShaderNodeValToRGB"); L(dens, ramp.inputs["Fac"])
    cr = ramp.color_ramp
    cr.elements[0].position, cr.elements[0].color = 0.18, (0.0, 0.0, 0.0, 0.0)
    cr.elements[1].position, cr.elements[1].color = 1.0, (1.0, 0.78, 0.36, 1)
    e = cr.elements.new(0.30); e.color = (0.5, 0.03, 0.0, 0.55)
    e = cr.elements.new(0.50); e.color = (1.0, 0.22, 0.0, 1)
    e = cr.elements.new(0.76); e.color = (1.0, 0.36, 0.02, 1)
    # additive: fire only adds light, never darkens what is behind it
    sc = N("ShaderNodeVectorMath"); sc.operation = "SCALE"
    L(ramp.outputs["Color"], sc.inputs[0]); L(ramp.outputs["Alpha"], sc.inputs["Scale"])
    em = N("ShaderNodeEmission"); em.inputs["Strength"].default_value = strength
    L(sc.outputs[0], em.inputs["Color"])
    tr = N("ShaderNodeBsdfTransparent")
    add = N("ShaderNodeAddShader")
    L(tr.outputs[0], add.inputs[0]); L(em.outputs[0], add.inputs[1])
    L(add.outputs[0], out.inputs["Surface"])
    return m


def smoke_material(name="M_Smoke", color=(0.03, 0.025, 0.03), density=0.75, seed=0.0, lit=(0.5, 0.12, 0.02)):
    m = bpy.data.materials.new(name)
    m.surface_render_method = "BLENDED"
    m.use_transparent_shadow = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputMaterial")
    tc = N("ShaderNodeTexCoord")
    t = N("ShaderNodeValue")
    driver(t.outputs[0], "default_value", f"frame/24*0.12+{seed}")
    noise = N("ShaderNodeTexNoise"); noise.noise_dimensions = "4D"
    noise.inputs["Scale"].default_value = 1.6
    noise.inputs["Detail"].default_value = 6
    L(tc.outputs["UV"], noise.inputs["Vector"]); L(t.outputs[0], noise.inputs["W"])
    grad = N("ShaderNodeTexGradient"); grad.gradient_type = "SPHERICAL"
    mp = N("ShaderNodeMapping"); mp.inputs["Location"].default_value = (-1.0, -1.0, 0)
    mp.inputs["Scale"].default_value = (2, 2, 1)
    L(tc.outputs["UV"], mp.inputs["Vector"]); L(mp.outputs[0], grad.inputs["Vector"])
    # noise thresholded first, then a soft radial falloff (no hard rings)
    nr = N("ShaderNodeMapRange")
    L(noise.outputs["Fac"], nr.inputs["Value"])
    nr.inputs["From Min"].default_value = 0.35
    nr.inputs["From Max"].default_value = 0.75
    g2 = N("ShaderNodeMath"); g2.operation = "POWER"; g2.inputs[1].default_value = 1.6
    L(grad.outputs["Fac"], g2.inputs[0])
    mul = N("ShaderNodeMath"); mul.operation = "MULTIPLY"
    L(nr.outputs["Result"], mul.inputs[0]); L(g2.outputs[0], mul.inputs[1])
    ramp = N("ShaderNodeMath"); ramp.operation = "MULTIPLY"; ramp.inputs[1].default_value = density
    L(mul.outputs[0], ramp.inputs[0])
    col = N("ShaderNodeMix"); col.data_type = "RGBA"
    col.inputs["A"].default_value = (*lit, 1)
    col.inputs["B"].default_value = (*color, 1)
    L(grad.outputs["Fac"], col.inputs["Factor"])
    bs = N("ShaderNodeBsdfDiffuse"); L(col.outputs["Result"], bs.inputs["Color"])
    em = N("ShaderNodeEmission"); em.inputs["Strength"].default_value = 0.35
    L(col.outputs["Result"], em.inputs["Color"])
    add = N("ShaderNodeAddShader"); L(bs.outputs[0], add.inputs[0]); L(em.outputs[0], add.inputs[1])
    tr = N("ShaderNodeBsdfTransparent")
    mix = N("ShaderNodeMixShader")
    L(ramp.outputs[0], mix.inputs["Fac"])
    L(tr.outputs[0], mix.inputs[1]); L(add.outputs[0], mix.inputs[2])
    L(mix.outputs[0], out.inputs["Surface"])
    return m


def cross_card(name, loc, w, h, mat, coll=None, rot=0.0, n=2):
    """n crossed vertical planes (UV y = 0 at bottom) — reads as volume from any angle"""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for k in range(n):
        a = rot + k * math.pi / n
        dx, dy = math.cos(a) * w / 2, math.sin(a) * w / 2
        vs = [bm.verts.new(p) for p in ((-dx, -dy, 0), (dx, dy, 0), (dx, dy, h), (-dx, -dy, h))]
        f = bm.faces.new(vs)
        for l, u in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            l[uv].uv = u
    ob = mesh_object(name, bm, mat, coll)
    ob.location = loc
    ob.visible_shadow = False
    return ob


def flicker_light(name, loc, energy, color, radius=0.5, phase=0.0, coll=None):
    d = bpy.data.lights.new(name, "POINT")
    d.energy = energy
    d.color = color
    d.shadow_soft_size = radius
    ob = link(bpy.data.objects.new(name, d), coll)
    ob.location = loc
    driver(d, "energy",
           f"{energy}*(0.78+0.14*sin(frame*0.61+{phase})+0.08*sin(frame*1.73+{phase * 2.1}))")
    return ob


# ------------------------------------------------------------------ edit / overlays
def add_overlay_strips(edit_scene, items, channel_base=5):
    """items: (png_path, start_frame, end_frame, fade_frames). Channels are assigned
    so overlapping strips never collide."""
    seq = edit_scene.sequence_editor
    busy = {}
    for path, start, end, fade in items:
        ch = channel_base
        while any(not (end <= s or start >= e) for s, e in busy.get(ch, [])):
            ch += 1
        busy.setdefault(ch, []).append((start, end))
        st = seq.strips.new_image(os.path.basename(path)[:60], path, ch, start)
        st.frame_final_end = end
        st.blend_type = "ALPHA_OVER"
        if fade:
            st.blend_alpha = 0.0
            st.keyframe_insert("blend_alpha", frame=start)
            st.blend_alpha = 1.0
            st.keyframe_insert("blend_alpha", frame=start + fade)
            st.keyframe_insert("blend_alpha", frame=end - fade)
            st.blend_alpha = 0.0
            st.keyframe_insert("blend_alpha", frame=end)
    return seq
