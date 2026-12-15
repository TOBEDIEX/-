"""Style test: Thai shadow-puppet theatre (nang talung) look.

Real light setup, like the actual stage:
  lamp (behind) -> scenery cut-outs (behind, cast soft/sharp shadows) -> cloth screen
  -> colour puppets pressed to the screen (translucent, lit from behind) -> camera (front, ortho)
Distance from screen = shadow softness + size, exactly like the real thing.
"""
import os, sys, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import bpy, bmesh
import scene_lib as L

sc = L.new_file("talung_test")
sc.eevee.taa_render_samples = 48
sc.view_settings.look = "AgX - Base Contrast"
W = bpy.data.worlds.new("W"); sc.world = W
W.use_nodes = True
W.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)

# ---------------------------------------------------------------- screen
def screen_material():
    m = bpy.data.materials.new("M_Screen")
    nt = m.node_tree; nt.nodes.clear(); N, Ln = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputMaterial")
    tc = N("ShaderNodeTexCoord")
    wave = N("ShaderNodeTexWave"); wave.inputs["Scale"].default_value = 900
    wave.inputs["Distortion"].default_value = 1.5
    wave2 = N("ShaderNodeTexWave"); wave2.bands_direction = "Y"; wave2.inputs["Scale"].default_value = 900
    noise = N("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 3; noise.inputs["Detail"].default_value = 8
    for t in (wave, wave2, noise):
        Ln(tc.outputs["Object"], t.inputs["Vector"])
    mx = N("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"
    mx.inputs["Factor"].default_value = 0.12
    mx.inputs["A"].default_value = (1.0, 0.86, 0.62, 1)
    Ln(wave.outputs["Color"], mx.inputs["B"])
    mx2 = N("ShaderNodeMix"); mx2.data_type = "RGBA"; mx2.blend_type = "MULTIPLY"
    mx2.inputs["Factor"].default_value = 0.25
    Ln(mx.outputs["Result"], mx2.inputs["A"]); Ln(noise.outputs["Color"], mx2.inputs["B"])
    df = N("ShaderNodeBsdfDiffuse"); Ln(mx2.outputs["Result"], df.inputs["Color"])
    Ln(df.outputs[0], out.inputs["Surface"])
    return m

def flat(name, verts2d, y, mat, coll, hidden=False):
    """flat polygon cut-out in XZ at depth y"""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z)) for x, z in verts2d]
    bm.faces.new(vs)
    ob = L.mesh_object(name, bm, mat, coll)
    if hidden:                       # shadow caster only (the audience sees just its shadow)
        ob.visible_camera = False
    return ob

C = bpy.data.collections.new("Stage"); sc.collection.children.link(C)
SW, SH = 9.0, 5.2
scr = flat("Screen", [(-SW/2, 0), (SW/2, 0), (SW/2, SH), (-SW/2, SH)], 0.0, screen_material(), C)
# wooden frame around the screen
wood = L.material("M_Wood", L.hexc("#2a160b"), rough=0.7)
for nm, (x0, z0, x1, z1) in {"top": (-SW/2-.3, SH, SW/2+.3, SH+.3), "bot": (-SW/2-.3, -.3, SW/2+.3, 0),
                             "l": (-SW/2-.3, 0, -SW/2, SH), "r": (SW/2, 0, SW/2+.3, SH)}.items():
    flat("Frame_" + nm, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], -0.02, wood, C)

# ---------------------------------------------------------------- lamp (behind)
lamp_d = bpy.data.lights.new("Lamp", "POINT")
lamp_d.energy = 1100; lamp_d.color = (1.0, 0.72, 0.42); lamp_d.shadow_soft_size = 0.18
lamp = bpy.data.objects.new("Lamp", lamp_d); C.objects.link(lamp)
lamp.location = (0.8, -3.4, 3.0)
L.driver(lamp_d, "energy", "1100*(1+0.06*sin(frame*1.7)+0.04*sin(frame*4.3+1))")
# faint front fill so the wooden frame is readable
fill_d = bpy.data.lights.new("Fill", "AREA"); fill_d.energy = 6; fill_d.size = 6
fill_d.color = (1.0, 0.6, 0.35)
fill = bpy.data.objects.new("Fill", fill_d); C.objects.link(fill)
fill.location = (0, -6, 2.5); fill.rotation_euler = (math.radians(90), 0, 0)

# ---------------------------------------------------------------- scenery cut-outs (behind screen)
black = L.material("M_Cut", (0, 0, 0))
def prasat(name, cx, base, s, y):
    """Thai palace silhouette: wall, tiered roofs, spire"""
    pts = []
    def box(x0, z0, x1, z1):
        flat(f"{name}_{len(pts)}", [(cx+x0*s, base+z0*s), (cx+x1*s, base+z0*s),
                                     (cx+x1*s, base+z1*s), (cx+x0*s, base+z1*s)], y, black, C, hidden=True)
        pts.append(1)
    def tri(x0, z0, x1, z1, xt):
        flat(f"{name}_{len(pts)}", [(cx+x0*s, base+z0*s), (cx+x1*s, base+z0*s),
                                     (cx+xt*s, base+z1*s)], y, black, C, hidden=True)
        pts.append(1)
    box(-1.3, 0, 1.3, 0.7)                     # hall body
    for i, (w, z) in enumerate(((1.7, .7), (1.35, 1.0), (1.0, 1.28))):   # tiered roofs
        flat(f"{name}_roof{i}", [(cx-w*s, base+z*s), (cx+w*s, base+z*s),
                                 (cx+(w-.35)*s, base+(z+.34)*s), (cx-(w-.35)*s, base+(z+.34)*s)], y, black, C, hidden=True)
        for sx in (-1, 1):                      # chofa (roof finials)
            tri(sx*w-.06*sx, z, sx*w+.12*sx, z+.32, sx*w+.16*sx)
    box(-.28, 1.6, .28, 2.0)                    # spire base
    tri(-.22, 2.0, .22, 3.3, 0)                 # spire
    for i in range(5):                          # windows cut as light gaps -> leave as solid for test
        pass

prasat("PalaceFar", 0.4, 1.55, 0.42, -1.3)      # far from screen -> soft, enlarged
prasat("PalaceNear", 3.0, 0.5, 0.6, -0.1)      # close -> sharp
# ground strip / city wall with merlons, very close to screen
merl = [(-SW/2, 0), (SW/2, 0), (SW/2, .55)]
x = SW/2
while x > -SW/2:
    merl += [(x, .55), (x, .72), (x-.18, .72), (x-.18, .55)]
    x -= .36
merl += [(-SW/2, .55)]
flat("CityWall", merl, -0.06, black, C, hidden=True)

# ---------------------------------------------------------------- puppets (front, colour leather)
rig, parts = L.append_character("hanuman_rig.blend")
rig.location = (-1.2, -0.2, 0.68)
rig.scale = (2.3,) * 3
rig["shading_flat"] = 0.0
L.nla_clip(rig, "idle", 1, repeat=4)

seen = set()
for ob in parts.all_objects:
    ob.visible_shadow = True
    for sl in ob.material_slots:      # clean alpha edges (dither leaves a speckled fringe)
        if sl.material and sl.material.name not in seen:
            sl.material.surface_render_method = "BLENDED"; seen.add(sl.material.name)

# control rods (puppeteer's sticks): main rod along the body, one rod per hand, following the bones
rod = L.material("M_Rod", L.hexc("#120a05"), rough=0.6)
def rod_to(bone, name, length=2.2):
    bm = bmesh.new()
    for v in ((-.011, 0, -length), (.011, 0, -length), (.011, 0, 0), (-.011, 0, 0)):
        bm.verts.new(v)
    bm.faces.new(bm.verts)
    ob = L.mesh_object("Rod_" + name, bm, rod, C)
    c = ob.constraints.new("COPY_LOCATION"); c.target = rig; c.subtarget = bone; c.head_tail = 0.6
    ob.location = (0, -0.02, 0)
    c.use_offset = True
    return ob
rod_to("hand_n", "hand", 2.6); rod_to("hand_f", "hand2", 2.6); rod_to("chest", "main", 3.0)

# ---------------------------------------------------------------- fire (colour gels in front)
fm = L.flame_material("M_Fire", strength=2.2, seed=1.3, speed=1.3)
for k, (x, w, h) in enumerate(((2.0, .7, 1.1), (3.0, .6, .9), (-3.0, .9, 1.4), (-1.6, .5, .8), (3.6, .5, .7))):
    L.cross_card(f"Fire{k}", (x, -0.06, 0.62), w, h, fm, C, n=1)

# ---------------------------------------------------------------- camera
cam = L.camera("Cam", (0, -12, SH/2), (0, 0, SH/2), coll=C)
cam.data.type = "ORTHO"; cam.data.ortho_scale = 9.9
sc.camera = cam
sc.frame_set(30)
sc.render.resolution_percentage = 50
sc.render.filepath = sys.argv[-1]
bpy.ops.render.render(write_still=True)
