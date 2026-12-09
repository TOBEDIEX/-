"""Scene builds, blocking, cameras and animation for the tower film."""
from bisect import bisect_right
import json
import math
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector


OUT = Path(__file__).resolve().parent
scene = bpy.context.scene
objects = bpy.data.objects
materials = bpy.data.materials
camera = scene.camera
camera.data.dof.use_dof = False
camera.data.clip_end = 140
room = bpy.data.collections['03  Concrete tower']
props = bpy.data.collections['04  Ledger and living quarters']
world_parts = bpy.data.collections['05  Mountain valley']
lights = bpy.data.collections['06  Lighting and camera']
cast = bpy.data.collections.new('Film cast')
exterior = bpy.data.collections.new('Tower exterior and stairs')
scene.collection.children.link(cast)
scene.collection.children.link(exterior)
floor = materials['Floor · worn cement']
concrete = materials['Damp poured concrete']
iron = materials['Oxidized steel']
paper = materials['Ledger · edges']
wood = materials['Old cedar']
red = materials['Red bookmark']
ivory = materials['Ivory enamel']
stone = materials['Painted stone window reveal'] if 'Painted stone window reveal' in materials else materials['Weathered stone window reveal']


def new_material(name, color, glow=0):
    mat = materials.new(name)
    mat.diffuse_color = (*color, 1)
    tree = mat.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = .71
    bsdf.inputs['Emission Color'].default_value = (*color, 1)
    bsdf.inputs['Emission Strength'].default_value = glow
    return mat


def move_to(ob, col):
    for source in list(ob.users_collection):
        source.objects.unlink(ob)
    col.objects.link(ob)
    return ob


def box(name, position, dims, mat, col=props, parent=None, bevel=.014):
    mesh = bpy.data.meshes.new(name)
    x, y, z = [d / 2 for d in dims]
    mesh.from_pydata([(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)], [],
                     [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    mesh.update()
    ob = objects.new(name, mesh)
    col.objects.link(ob)
    ob.parent, ob.location = parent, position
    ob.data.materials.append(mat)
    if bevel:
        edge = ob.modifiers.new('Soft corners', 'BEVEL')
        edge.width = bevel
        edge.segments = 2
    return ob


def empty(name, position, col=props, parent=None):
    ob = objects.new(name, None)
    col.objects.link(ob)
    ob.parent, ob.location = parent, position
    return ob


def rod(name, a, b, thickness, mat, col=props, parent=None):
    a, b = Vector(a), Vector(b)
    ob = box(name, (a + b) / 2, (thickness, thickness, (b - a).length), mat, col, parent, .005)
    ob.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    return ob


def tree(root):
    return [root, *root.children_recursive]


def show(root, value):
    for ob in tree(root):
        ob.hide_render = not value


shirt = materials['Keeper · faded cotton shirt']
shirt_dark = materials['Keeper · folded cotton']
tan = new_material('Visitor · weathered khaki', (.33,.235,.115))
tan_dark = new_material('Visitor · khaki pocket and trims', (.23,.156,.075))
burgundy = new_material('Old keeper · faded burgundy', (.22,.069,.044))
burgundy_dark = new_material('Old keeper · seams', (.13,.048,.033))
grey = new_material('Old keeper · salt and pepper hair', (.095,.099,.088))
ink = materials['Face details']
pack_red = new_material('Hiking pack · brick', (.28,.067,.036))
pack_green = new_material('Hiking pack · olive', (.12,.17,.093))
burnt = new_material('Burnt pages', (.041,.029,.021))
flame = new_material('Stove flame', (1,.13,.023), 3)
glass = new_material('Water bottle · grey teal', (.105,.24,.22))
window_metal = new_material('Brushed charcoal window frames', (.066,.088,.092))
zinc = new_material('Weathered grey zinc cladding', (.256,.315,.31))
signal = new_material('Weathered safety orange', (.67,.235,.066))
status_light = new_material('Low-power radio beacon', (.64,.038,.012), 1.7)
glazing = new_material('Observation windows · grey glass', (.071,.118,.128), .045)
glass_bsdf = glazing.node_tree.nodes.get('Principled BSDF')
glass_bsdf.inputs['Roughness'].default_value = .30
glass_bsdf.inputs['Metallic'].default_value = .35


class Actor:
    def __init__(self, root, mapping):
        self.root = root
        self.nodes = mapping
        self.head = next(ob for name, ob in mapping.items() if name.startswith('Head ·'))
        self.arms = [mapping[s + ' shoulder'] for s in ('Right', 'Left')]
        self.legs = [mapping[s + ' leg'] for s in ('Right', 'Left')]
        for leg in self.legs:
            # Move the rotational hinge from the shoe to the hip.
            leg.location.z = .96
            for part in leg.children:
                part.location.z -= .96
        self.initial = {ob.name: (ob.location.copy(), ob.rotation_euler.copy()) for ob in tree(root)}

    def reset(self):
        show(self.root, False)
        for ob in tree(self.root):
            ob.location, ob.rotation_euler = self.initial[ob.name]
        if 'mouth' in self.nodes:
            self.nodes['mouth'].scale.z = 1

    def stand(self, position, yaw, t=0, pitch=0, turn=0):
        show(self.root, True)
        self.root.location = position
        self.root.rotation_euler.z = yaw
        self.head.rotation_euler = (pitch + .012 * math.sin(t * 2.1), 0, turn)

    def speak(self, t, strength=1):
        if 'mouth' in self.nodes:
            pulse = max(0, math.sin(t * 17.8) * math.sin(t * 7.5 + .19))
            self.nodes['mouth'].scale.z = 1 + 2.9 * strength * pulse

    def walk(self, position, yaw, t, run=False):
        self.stand(position, yaw, t, .03)
        phase = t * math.tau * (1.68 if run else .91)
        stride = .36 if run else .205
        self.root.location.z += .019 * (1 - math.cos(phase * 2))
        self.head.rotation_euler.y = .026 * math.sin(phase)
        for i, (leg, arm) in enumerate(zip(self.legs, self.arms)):
            step = phase + math.pi * i
            leg.location.y += stride * math.cos(step)
            leg.location.z += (.13 if run else .064) * max(0, math.sin(step)) ** 1.45
            leg.rotation_euler.x = .13 * math.sin(step) + .08 * math.cos(step)
            arm.rotation_euler.x += -.33 * math.cos(step) * (1.36 if run else 1)


source = objects['Keeper root']
original = {ob.name: ob for ob in tree(source)}


def copy_actor(name, backpack):
    mapping = {}
    for ob in tree(source):
        dup = ob.copy()
        if ob.data:
            dup.data = ob.data.copy()
        dup.name = name + ' · ' + ob.name
        cast.objects.link(dup)
        dup.parent = mapping.get(ob.parent.name) if ob.parent else None
        mapping[ob.name] = dup
    root = mapping['Keeper root']
    box('Canvas pack', (0,.326,1.43), (.57,.32,.62), backpack, cast, root, .061)
    box('Pack flap', (0,.483,1.48), (.49,.073,.21), backpack, cast, root, .032)
    for x in [-.25,.25]:
        box('Pack strap', (x,-.224,1.491), (.074,.034,.47), iron, cast, root, .01)
    return Actor(root, mapping)


skin_light = new_material('Visitor · sand skin', (.55,.344,.205))
skin_old = new_material('Former keeper · darker skin', (.39,.204,.10))
skin_warm = new_material('Hiker · warm umber skin', (.37,.199,.134))
hair_visitor = new_material('Visitor · short dark hair', (.049,.035,.023))
hair_braid = new_material('Hiker · black hair', (.025,.019,.016))
wine_jacket = new_material('Group walker · mulberry shell', (.23,.091,.112))
blue_grey = new_material('Group walker · blue grey shell', (.15,.23,.27))
orange_jacket = new_material('Group walker · rust rain shell', (.34,.126,.056))
mouth_open = new_material('Mouth interior', (.071,.024,.017))
blue_jacket = new_material('Hiker · slate blue windbreaker', (.087,.169,.228))
yellow_jacket = new_material('Hiker · olive poncho', (.27,.253,.076))
boot_mat = new_material('Hiking boots', (.075,.060,.039))
trouser_mat = materials['Keeper · charcoal trousers']


def cast_member(name, design):
    """Build an independently proportioned character from joint pivots."""
    width, depth, leg_height, body_height, head_width, head_height = design['size']
    coat, trim, skin, hair = design['palette']
    root = empty(name, (0,0,0), cast)
    mapping = {}
    def part(label, pos, dimensions, material, parent, bevel=.024):
        return box(f'{name} · {label}', pos, dimensions, material, cast, parent, bevel)

    def joint(label, pos, parent):
        mapping[label] = empty(f'{name} · {label}',pos,cast,parent)
        return mapping[label]

    hip_depth = depth * .94
    hip_width = width * .91
    leg_width = hip_width * .445
    part('pelvis', (0,.012,leg_height+.05), (hip_width,hip_depth,.20), trouser_mat, root)
    for side, sign in [('Right',-1),('Left',1)]:
        leg = joint(side+' leg', (sign*hip_width*.28,0,0), root)
        part(side+' trousers', (0,.01,(leg_height+.12)/2), (leg_width,hip_depth*.87,leg_height-.12), trouser_mat,leg)
        part(side+' boot', (0,-.063,.104), (leg_width+.008,hip_depth*1.25,.164), boot_mat,leg)
        part(side+' sole', (0,-.067,.026), (leg_width+.023,hip_depth*1.27,.052), iron,leg,.013)
    torso = joint('Torso',(0,0,leg_height+.122),root)
    part('torso block',(0,0,body_height/2),(width,depth,body_height),coat,torso,.057)
    part('lower hem',(0,0,.041),(width+.012,depth+.009,.077),trim,torso,.013)
    sleeve_width = width*.302
    for side,sign in [('Right',-1),('Left',1)]:
        shoulder = joint(side+' shoulder',(sign*(width/2+sleeve_width/2+.012),0,body_height*.86),torso)
        shoulder.rotation_euler.y = -.095 * sign
        arm_height = body_height * .81
        part(side+' sleeve',(0,0,-arm_height*.45),(sleeve_width,depth*.80,arm_height),coat,shoulder)
        part(side+' cuff',(0,0,-arm_height*.90),(sleeve_width+.003,depth*.807,.083),trim,shoulder,.011)
        part(side+' hand',(0,-.009,-arm_height- .092),(sleeve_width*.81,depth*.65,.177),skin,shoulder,.028)
    part('neck',(0,0,body_height+.049),(head_width*.41,.225,.17),skin,torso)
    head = joint('Head · sculpted',(0,-.035,body_height+.113+head_height/2),torso)
    head_depth = design.get('head_depth',.46)
    face_y = -head_depth/2
    part('jaw',(0,-.021,-head_height*.238),(head_width*.90,head_depth*.99,head_height*.54),skin,head,.045)
    part('forehead and cheeks',(0,.003,head_height*.103),(head_width,head_depth,head_height*.79),skin,head,.054)
    for sign in [-1,1]:
        part('ear',(sign*(head_width/2-.007),.042,-.036),(.085,.119,.142),skin,head)
        eye_x=sign*head_width*.181
        part('eye',(eye_x,face_y+.002,.011),(.046,.014,.061),ink,head,.008)
        part('eye glint',(eye_x-.008,face_y-.006,.024),(.011,.005,.013),ivory,head,.002)
        brow=part('eyebrow',(eye_x,face_y-.003,.079),(.081,.017,.019),hair,head,.006)
        brow.rotation_euler.y=sign*.16
    part('nose',(0,face_y-.008,-.03),(.069,.040,.058),skin,head,.012)
    mouth = part('mouth',(0,face_y-.012,-.106),(.077,.015,.020),mouth_open,head,.006)
    mapping['mouth'] = mouth
    crown_z=head_height*.48
    style=design['style']
    if style=='cap':
        cap=trim
        for size,pos in [((head_width*1.075,head_depth*1.06,.124),(0,.018,crown_z)),
                         ((head_width*.82,head_depth*.83,.083),(0,.034,crown_z+.073)),
                         ((head_width*.79,.245,.044),(0,face_y-.088,crown_z-.046))]:
            part('trail cap',pos,size,cap,head,.028)
        part('cap emblem',(0,face_y-.018,crown_z+.021),(.062,.012,.041),ivory,head,.008)
        part('short back hair',(0,.147,.087),(head_width*.97,.227,.273),hair,head,.045)
    elif style=='older':
        part('grey hair ridge',(0,.047,crown_z+.028),(head_width*.92,head_depth*.93,.145),hair,head,.045)
        part('grey cropped hair',(0,.186,.10),(head_width*.98,.14,.259),hair,head,.042)
        for x in [-.116,0,.116]:
            part('grey streak',(x,-.062,crown_z+.09),(.062,.183,.017),ivory,head,.007)
        part('beard jaw',(0,face_y+.012,-.158),(head_width*.77,.071,.133),hair,head,.03)
        part('moustache',(0,face_y-.021,-.076),(.213,.041,.038),hair,head,.014)
        part('old shirt patch',(.171,-depth/2-.004,.25),(.148,.017,.116),trim,torso,.009)
    elif style=='braid':
        part('cropped asymmetric hair',(0,.039,crown_z),(head_width*1.04,head_depth,.139),hair,head,.041)
        part('low ponytail',(0,.289,.006),(.205,.164,.374),hair,head,.051)
        part('hair tie',(0,.294,.122),(.218,.173,.044),trim,head,.019)
        part('side fringe',(-head_width*.348,face_y+.025,crown_z-.057),(.129,.105,.176),hair,head,.031)
    elif style=='hood':
        part('Angular hood crown',(0,.056,crown_z+.018),(head_width*1.11,head_depth*1.08,.122),coat,head,.028)
        part('hood back',(0,.207,.079),(head_width*1.09,.183,head_height*.70),coat,head,.042)
        for sign in [-1,1]:
            part('hood edge',(sign*head_width*.47,-.03,.079),(.090,head_depth*.78,head_height*.70),coat,head,.024)
    else:
        part('ribbed beanie',(0,.01,crown_z+.014),(head_width*1.10,head_depth*1.06,.19),trim,head,.047)
        part('beanie cuff',(0,.01,crown_z-.06),(head_width*1.13,head_depth*1.08,.073),coat,head,.023)
        part('small cheek stubble',(0,face_y+.008,-.173),(head_width*.63,.029,.058),hair,head,.015)
    part('front placket or zipper',(0,-depth/2-.008,body_height*.51),(.039,.018,body_height*.79),trim,torso,.006)
    for sign in [-1,1]:
        part('collar',(sign*.101,-depth/2+.018,body_height-.058),(.152,.076,.093),trim,torso,.012)
    if design.get('pack'):
        rucksack=design['pack']
        p=depth/2+.145
        part('framed rucksack',(0,p,body_height*.49),(width*.83,.34,body_height*.92),rucksack,torso,.069)
        part('pack top flap',(0,p+.11,body_height*.89),(width*.75,.22,.144),rucksack,torso,.047)
        part('pack outer pocket',(0,p+.19,body_height*.30),(width*.64,.135,.227),rucksack,torso,.031)
        part('side water bottle',(.39,p,body_height*.29),(.124,.129,.284),glass,torso,.033)
        for sign in [-1,1]:
            x=sign*width*.30
            part('padded strap',(x,-depth/2-.017,body_height*.57),(.083,.047,body_height*.60),iron,torso,.016)
            part('strap buckle',(x,-depth/2-.046,body_height*.43),(.086,.028,.042),trim,torso,.007)
    return Actor(root,mapping)


traveler = cast_member('Visitor with red pack',dict(size=(.88,.475,.87,.73,.553,.527), palette=(tan,tan_dark,skin_light,hair_visitor),style='cap',pack=pack_red))
old = cast_member('Former keeper',dict(size=(.89,.53,.815,.75,.613,.568),palette=(burgundy,burgundy_dark,skin_old,grey),style='older',head_depth=.522))
backpacker = copy_actor('Keeper three years earlier', pack_green)
pair_a = cast_member('Hiker with ponytail',dict(size=(.65,.36,.92,.615,.49,.519),palette=(blue_jacket,shirt_dark,skin_warm,hair_braid),style='braid',head_depth=.403,pack=pack_green))
pair_b = cast_member('Hiker with beanie',dict(size=(.77,.431,.81,.64,.545,.489),palette=(yellow_jacket,trouser_mat,skin_light,hair_visitor),style='beanie',pack=tan_dark))
group_a = cast_member('Group leader with hood',dict(size=(.74,.42,.95,.70,.488,.522),palette=(wine_jacket,burgundy_dark,skin_warm,hair_braid),style='hood',pack=shirt_dark))
group_b = cast_member('Tall hiker in grey blue',dict(size=(.84,.40,.99,.65,.520,.561),palette=(blue_grey,blue_jacket,skin_old,hair_visitor),style='cap',pack=trouser_mat))
group_c = cast_member('Short hiker in rust shell',dict(size=(.68,.45,.735,.67,.56,.454),palette=(orange_jacket,tan_dark,skin_light,hair_braid),style='hood',pack=pack_green))
hero = Actor(source, original)
actors = [hero, traveler, old, backpacker, pair_a, pair_b, group_a, group_b, group_c]
show(objects['Visitor root'], False)

# Interior additions, with the unlocked entrance on screen right.
door = empty('Unlatched door', (2.96,-2.95,0))
box('Door leaf', (0,.49,1.23), (.084,.99,2.44), wood, parent=door, bevel=.03)
box('Latch housing', (-.056,.852,1.07), (.05,.152,.153), iron, parent=door)
box('Latch grip', (-.106,.821,1.086), (.068,.19,.04), iron, parent=door)
for y in [-3.04,-1.86]:
    box('Entry jamb', (2.98,y,1.30), (.19,.125,2.61), concrete)
box('Entry lintel', (2.98,-2.46,2.60), (.22,1.28,.16), concrete)
box('Door opening', (3.05,-2.43,1.25), (.027,1.08,2.51), iron)
box('Anodized window sill plate', (-.995,1.385,.919), (3.30,.43,.026), window_metal)
box('Ceiling cable channel', (1.87,1.192,3.32), (2.18,.073,.056), window_metal)
box('Radio wall bracket', (2.44,1.187,2.09), (.51,.069,.39), zinc)
box('Old emergency radio', (2.44,1.07,2.09), (.38,.24,.29), iron)
box('Radio display', (2.44,.944,2.14), (.185,.014,.062), glass)
rod('Radio antenna', (2.56,1.06,2.22), (2.56,1.06,2.58), .018, iron)
box('Cook shelf', (2.48,1.02,.85), (1.02,.45,.07), wood)
box('Gas hob', (2.56,.99,.93), (.58,.348,.085), iron)
box('Stove burner', (2.47,.98,.987), (.173,.177,.016), stone)
box('Stove pan', (2.47,.98,1.055), (.322,.267,.109), iron, bevel=.05)
box('Stove pan handle', (2.21,.98,1.065), (.242,.051,.042), iron)
cupboard = empty('Cupboard', (2.54,.99,0))
for x in [-.41,.41]:
    box('Cupboard side', (x,0,.46), (.06,.49,.86), wood, parent=cupboard)
for z in [.10,.48,.84]:
    box('Cupboard shelf', (0,0,z), (.84,.48,.049), wood, parent=cupboard)
stock = empty('Cans and water', (0,0,0), parent=cupboard)
for i in range(4):
    x=-.29+i*.185
    box('Tin', (x,-.04,.624), (.137,.14,.245), iron, parent=stock, bevel=.028)
    box('Tin paper label', (x,-.115,.627), (.121,.013,.134), red if i % 2 else paper, parent=stock)
    box('Bottle', (x,.012,.262), (.115,.137,.25), glass, parent=stock, bevel=.028)
    box('Bottle lid', (x,.012,.398), (.074,.074,.041), ivory, parent=stock)

table = objects['Writing table group']
ledger = objects['Ledger']
closed_location = ledger.location.copy()
book = empty('Open ledger', (0,0,0))
box('Ledger binding', (0,0,0), (.665,.423,.036), materials['Ledger · faded burgundy cloth'], parent=book)
for sign in [-1,1]:
    box('Paper block', (sign*.164,0,.022), (.313,.387,.035), paper, parent=book, bevel=.005)
    for i in range(5):
        box('Hand-ruled line', (sign*.159,-.121+.052*i,.041), (.240,.004,.002), tan_dark, parent=book, bevel=0)
for i in range(5):
    a_x = -.262 + i * .036
    rod('Earlier signature', (a_x,.04,.043),(a_x+.033,.071+.012*(i % 2),.046),.008,ink,parent=book)
writing = empty('Signature strokes', (0,0,0), parent=book)
for i in range(9):
    a_x = .047 + i * .023
    rod('Signature stroke', (a_x,.042+.017*(i%2),.045),(a_x+.025,.059-.021*(i%2),.045),.008,ink,parent=writing)
hand = empty('Writing hand', (0,0,0))
box('Writer forearm', (.138,-.267,.029), (.214,.38,.17), shirt, parent=hand, bevel=.024)
box('Writer hand', (.097,-.084,.032), (.194,.194,.145), materials['Keeper · warm vinyl'], parent=hand, bevel=.026)
rod('Pencil', (0,0,-.023), (.075,-.106,.186), .024, wood, parent=hand)
note = empty('Note tucked under bed', (1.54,.03,.017))
box('Folded note', (0,0,0), (.39,.42,.008), paper, parent=note, bevel=.004)
for i in range(9):
    box('Old ink', (.007 * (i%2),-.147+.034*i,.005), (.183+.022*(i%3),.007,.002), ink, parent=note, bevel=0)

def image_material(name, filename, glow=0):
    mat = materials.new(name)
    tree = mat.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(OUT / 'textures' / filename))
    tex.interpolation = 'Cubic'
    tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .86
    if glow:
        tree.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = glow
    return mat


def sheet(name, position, size, mat, parent):
    """A flat UV-mapped page whose image reads with +y as the top of the text."""
    w, h = size[0] / 2, size[1] / 2
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(-w,-h,0),(w,-h,0),(w,h,0),(-w,h,0)], [], [(0,1,2,3)])
    uv = mesh.uv_layers.new(name='UVMap')
    for loop, co in zip(uv.data, [(0,0),(1,0),(1,1),(0,1)]):
        loop.uv = co
    mesh.update()
    ob = objects.new(name, mesh)
    props.objects.link(ob)
    ob.parent, ob.location = parent, position
    ob.data.materials.append(mat)
    return ob


# The rule note is readable on screen; the ledger's left page lists earlier keepers.
for child in note.children:
    if child.name.startswith('Old ink'):
        objects.remove(child)
sheet('Handwritten rules', (0,0,.0046), (.39,.42), image_material('Rule note · handwriting', 'rules_note.png', .025), note)
for child in list(book.children):
    if child.name.startswith('Earlier signature') or (child.name.startswith('Hand-ruled line') and child.location.x < 0):
        objects.remove(child)
sheet('Earlier keepers page', (-.164,0,.0412), (.313,.387), image_material('Ledger · earlier keepers', 'ledger_page.png', .02), book)
# Rule note geometry in note-local metres (texture rows converted from pixels).
NOTE_ROWS = {'all': (-.025,.0), 'title': (-.03,.150), 'one': (-.03,.10), 'two': (-.03,.012), 'two_end': (-.03,-.012), 'three': (-.03,-.098)}

photo = empty('Wallet photograph', (0,0,0))
box('Photo border', (0,0,.0), (.226,.162,.011), ivory, parent=photo)
box('Photo dark exposure', (0,.008,.007), (.188,.119,.003), glass, parent=photo)
box('Photo child hair', (0,.018,.010), (.053,.063,.003), ink, parent=photo, bevel=.007)
box('Photo child face', (0,.019,.014), (.037,.034,.003), paper, parent=photo, bevel=.006)
box('Photo child shirt', (0,-.022,.011), (.069,.034,.004), red, parent=photo, bevel=.006)
pour = empty('Cup being served', (0,0,0))
box('Cup walls', (0,0,.071), (.116,.116,.143), ivory, parent=pour, bevel=.02)
box('Water', (0,0,.143), (.091,.091,.004), glass, parent=pour, bevel=.009)
box('Hand around cup', (.113,-.034,.102), (.165,.138,.125), materials['Keeper · warm vinyl'], parent=pour, bevel=.029)

damage = empty('Destroyed ledger', (0,0,0))
for i in range(13):
    bit = box('Torn scrap', (((i*17)%13-6)*.035,((i*31)%17-8)*.021,(i%4)*.007), (.08,.062,.003), paper, parent=damage, bevel=0)
    bit.rotation_euler.z = i * .71
fire = empty('Burned ledger on stove', (0,0,0))
box('Blackened book', (0,0,.015), (.33,.25,.058), burnt, parent=fire)
for i in range(7):
    bpy.ops.mesh.primitive_cone_add(vertices=5,radius1=.028+(i%3)*.008,radius2=.002,depth=.132+.023*(i%4))
    f=move_to(bpy.context.object,props)
    f.name='Flame tongue'
    f.parent=fire
    f.location=(-.104+.036*i,0,.091)
    f.data.materials.append(flame)
    f.rotation_euler.y = .28 * math.sin(i*2)

# Separate exterior set. Its local top floor is 0, matching the interior.
sx = 28
outside = empty('Exterior set', (sx,0,0), exterior)
earth = new_material('Hilltop · sparse grass', (.13,.178,.117))
dirt = new_material('Hilltop path', (.236,.182,.116))
box('Hilltop', (0,0,-6.38), (44,39,.70), earth, exterior, outside, .085)
box('Bare path', (0,-6.46,-6.016), (1.97,10.8,.029), dirt, exterior, outside, .02)
for dx in [-1.37,1.37]:
    box('Stair tower side', (dx,.05,-3), (.26,2.8,6.0), concrete, exterior, outside)
box('Stair tower rear', (0,1.36,-3), (2.97,.27,6), concrete, exterior, outside)
box('Cantilevered observation slab', (0,-.10,-.075), (4.68,4.21,.26), concrete, exterior, outside)
box('Cab floor', (0,-.035,.057), (3.94,3.29,.12), floor, exterior, outside)
for y in [-1.65,1.57]:
    box('Horizontal spandrel cladding', (0,y,.253), (4.04,.091,.496), zinc, exterior, outside)
    box('Continuous window sill', (0,y,.544), (4.07,.146,.086), window_metal, exterior, outside)
    box('Window head flashing', (0,y,2.08), (4.09,.132,.084), window_metal, exterior, outside)
    for x in [-1.99,-1.01,0,1.01,1.99]:
        box('Window mullion', (x,y,1.30), (.055,.075,1.53), window_metal, exterior, outside, .005)
    for x in [-1.49,-.505,.505,1.49]:
        # Leave one front hopper open so there is a clear view of the new keeper at the payoff.
        if y<0 and x == .505:
            continue
        box('Panoramic window pane', (x,y,1.30), (.936,.017,1.447), glazing, exterior, outside, 0)
for x in [-2.01,2.01]:
    box('Side clad skirt', (x,-.035,.252), (.09,3.21,.495), zinc, exterior, outside)
    box('Side sill', (x,-.035,.545), (.13,3.27,.084), window_metal, exterior, outside)
    for y in [-.82,0,.80]:
        box('Side mullion', (x,y,1.30), (.073,.059,1.53), window_metal, exterior, outside,.005)
    for y in [-1.22,-.41,.40,1.18]:
        box('Side curtain wall pane', (x,y,1.30), (.017,.76,1.447), glazing, exterior, outside,0)
box('Flat floating roof', (0,-.035,2.234), (4.62,3.96,.286), zinc, exterior, outside,.026)
box('Dark fascia band', (0,-.042,2.145), (4.67,3.99,.102), iron, exterior, outside,.015)
box('Roof access housing', (-1.11,.52,2.46), (.82,.82,.29), zinc, exterior, outside)
for x in [-2.16,-1.43,-.69,.69,1.43,2.16]:
    rod('Balcony baluster', (x,-2.14,.025), (x,-2.14,.973), .044, iron, exterior,outside)
for x in [-2.19,2.19]:
    for y in [-1.43,-.71,.14,.88,1.64]:
        rod('Balcony return upright',(x,y,.027),(x,y,.976),.037,iron,exterior,outside)
    for z in [.484,.976]:
        rod('Balcony return rail',(x,-2.14,z),(x,1.64,z),.046,iron,exterior,outside)
for z in [.482,.973]:
    rod('Balcony horizontal rail',(-2.19,-2.14,z),(2.19,-2.14,z),.046,iron,exterior,outside)
rod('Radio mast', (-.83,.44,2.40), (-.83,.44,3.53), .054, iron, exterior,outside)
for z in [2.92,3.22,3.43]:
    rod('Antenna crossbar', (-1.23,.44,z), (-.47,.44,z), .025, iron, exterior,outside)
box('Beacon', (-.83,.44,3.55), (.097,.097,.091), status_light, exterior,outside,.013)
rod('Tower service conduit', (1.44,-1.55,-4.88),(1.44,-1.55,-.19),.057,window_metal,exterior,outside)
box('Service junction box', (1.44,-1.61,-4.98), (.21,.19,.34), zinc, exterior,outside)
box('Open entrance right', (.923,-1.365,-4.75), (.98,.22,2.46), concrete, exterior, outside)
box('Open entrance left', (-.923,-1.365,-4.75), (.98,.22,2.46), concrete, exterior, outside)
box('Outer tower front', (0,-1.38,-1.735), (2.96,.27,3.55), concrete, exterior, outside)
for z in [-2.89,-1.56,-.43]:
    box('Slim stairwell window frame', (-.50,-1.535,z), (.241,.037,.68), window_metal, exterior,outside,.013)
    box('Dark narrow glass', (-.50,-1.56,z), (.168,.02,.605), glass, exterior,outside,.008)
for x in [-.51,.51]:
    box('Entry steel post', (x,-1.485,-4.75), (.062,.143,2.45), window_metal, exterior,outside,.005)
box('Weathered warning plate', (.851,-1.483,-4.24), (.26,.032,.15), signal, exterior,outside,.009)
for i in range(10):
    z=-6.007+i*.21
    y=-1.72+i*.27
    box('Last flight tread', (0,y,z-.097), (.844,.277,.194), concrete, exterior, outside, .006)
for i in range(8):
    z=-3.90+i*.39
    y=.89-i*.274
    box('Upper flight tread', (.586,y,z-.10), (.68,.283,.20), concrete, exterior, outside,.008)
for y,z in [(-1.68,-5.91),(-1.11,-5.54),(-.54,-5.09),(.02,-4.64),(.56,-4.22)]:
    rod('Handrail upright', (.45,y,z), (.45,y,z+.78), .037, iron, exterior, outside)
rod('Descending handrail', (.45,-1.72,-5.12), (.45,.72,-3.29), .04, iron, exterior, outside)
rope = rod('Escape rope', (-.65,-1.72,.851),(-.83,-1.88,-5.95),.028,wood,exterior,outside)
random.seed(71)
for i in range(39):
    x,y=random.uniform(-20,20),random.uniform(-7,16)
    if abs(x)<2.8 and y<2.7:
        continue
    height=random.uniform(.8,4.1)
    box('Pine trunk', (x,y,-6+height*.25), (.12,.13,height*.53), wood, exterior, outside)
    for j in range(3):
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=height*(.29-j*.047), radius2=.031, depth=.54*height)
        ob=move_to(bpy.context.object, exterior)
        ob.name='Pine silhouette'
        ob.parent=outside
        ob.location=(x,y,-6+height*(.47+j*.23))
        ob.data.materials.append(materials['Pine · dark'])

exterior_fill = bpy.data.lights.new('Exterior blue fill','AREA')
exterior_fill.energy, exterior_fill.color, exterior_fill.size = 190, (.58,.72,.82), 7
ext_light = objects.new('Exterior blue fill',exterior_fill)
lights.objects.link(ext_light)
ext_light.location=(sx-2,-5,1.4)
ext_light.rotation_euler=(Vector((sx,0,-4))-ext_light.location).to_track_quat('-Z','Y').to_euler()

window_area = objects['Cold sky through the window'].data
pieces = [book, hand, note, photo, pour, damage, fire]


def mix(a,b,p):
    return a+(b-a)*p


def lerp(a,b,p):
    return Vector(a).lerp(Vector(b),p)


def frame_camera(pos, target, lens, u=0, track=(.16,.12,.02), roll=0):
    camera.location = Vector(pos) + Vector(track) * u
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat('-Z','Y').to_euler()
    camera.rotation_euler.rotate_axis('Z',roll)
    camera.data.lens = lens


def focus(ob):
    bpy.context.view_layer.update()
    return ob.matrix_world.translation.copy()


def position(ob, xyz, rotation=(0,0,0)):
    show(ob, True)
    ob.location, ob.rotation_euler = xyz, rotation


def inside(u,t,role=hero, x=.48, y=-.53, yaw=-.12, turn=-.43):
    role.stand((x,y,0),yaw,t,.035,turn)


def show_table():
    show(table,True)


def hidden_set(use_exterior):
    exterior.hide_render = not use_exterior
    room.hide_render = use_exterior
    props.hide_render = use_exterior
    world_parts.hide_render = use_exterior
    ext_light.hide_render = not use_exterior


def double(t, before, u):
    left, right = (old,backpacker) if before else (hero,traveler)
    left.stand((-.92,.012,0),1.02,t,.020,-.09)
    right.stand((.77,-.022,0),-1.03,t,.084,.085)
    return left,right


def signature(u,new=False,fake=False):
    book_z=.812
    position(book,(-.44,-.20,book_z))
    show(ledger,False)
    writing.location.y=-.052 if new else 0
    hand_material=tan if new else shirt
    hand.children[0].data.materials[0]=hand_material
    progress=min(1,max(0,(u-.17)/.58))
    arc=.009*math.sin(progress*18)
    position(hand,(-.395+.228*progress,-.148+arc,book_z+.079+.13*max(0,u-.84)))
    for i, stroke in enumerate(writing.children):
        stroke.hide_render = progress < (i+1)/9
    if fake:
        book.rotation_euler.z = -.08
    frame_camera((-.56,-.962,1.58),(-.44,-.196,.829),40,u,(-.05,.112,-.10),-.08)


daylight = new_material('Daylight beyond the door', (.80,.86,.88), 2.4)
doorway = objects['Door opening']
doorway_mat = doorway.data.materials[0]


def ease(p):
    p=min(1,max(0,p))
    return p*p*(3-2*p)


def read_note(a,b,p,height=.50,lens=40):
    """Look down at the rule note, gliding from row a to row b."""
    show(ledger,False)
    base=Vector((-.44,-.20,.801))
    position(note,base)
    ra,rb=Vector((*NOTE_ROWS[a],0)),Vector((*NOTE_ROWS[b],0))
    target=base+ra.lerp(rb,ease(p))
    frame_camera(target+Vector((.02,-.25,height)),target,lens,p,(.012,.02,-.03))


def push_ledger(left,q):
    """Mirrored handoff: the keeper slides the closed ledger across the table."""
    k=ease(q/.8)
    left.arms[0].rotation_euler.x=-.62*math.sin(math.pi*min(1,q*1.15))
    left.head.rotation_euler.z=.30
    ledger.location.x=closed_location.x-.29+.48*k
    frame_camera((-.70,-1.62,1.52),(-.40,-.18,.90),43,q,(.09,.16,-.04))


def stairs(u,t,run=False):
    n=mix(9,-1,u)
    y=-1.72+n*.27
    z=-6.007+max(0,n)*.21
    hero.walk((sx,y,z),0,t,run)
    frame_camera((sx-1.29,-3.17,z+.48),(sx+.01,y,z+.32),33,u,(.14,.25,-.03),.025)


def direct(which,u,t,duration):
    for actor in actors:
        actor.reset()
    for ob in pieces:
        show(ob,False)
    show(table,True)
    show(stock,True)
    door.rotation_euler.z=0
    ledger.location = closed_location
    show(rope,False)
    show(objects['Rear wall'],False)
    use_exterior = which in {'tower','arrival','stairs_first','free_step','breath','shout_back','plea','walk_away','old_departure','end'}
    if which=='attempts' and not .34 <= u < .64:
        use_exterior=True
    if (which=='door' and u>=.41) or (which=='shout' and u>=.45):
        use_exterior=True
    doorway.data.materials[0]=doorway_mat
    hidden_set(use_exterior)
    window_area.energy=57
    scene.view_settings.exposure=-.10

    if which=='tower':
        hero.stand((sx+.50,-1.22,-.22),0,t,.20,.05)
        k=ease(u*1.1)
        frame_camera(lerp((sx-3.2,-13.2,-1.7),(sx+.05,-5.7,.95),k),lerp((sx,-.05,-1.0),(sx+.50,-1.22,1.55),k),mix(34,46,k),0,(0,0,0),-.02)
    elif which=='door':
        if u < .41:
            # Wide enough to read as a door: the keeper's free hands, the latch, daylight behind it.
            q=u/.41
            pivot=mix(0,.66,ease((q-.12)/.6))
            door.rotation_euler.z=pivot
            doorway.data.materials[0]=daylight
            hero.stand((1.45,-.50,0),.85,t,.05,-.10)
            frame_camera((-.55,-1.05,1.70),(2.55,-2.45,1.22),27,q,(.10,-.12,0),.01)
        else:
            # Nobody outside either: the tower alone in an empty valley.
            q=(u-.41)/.59
            hero.stand((sx+.50,-1.22,-.22),0,t,.20)
            frame_camera((sx-16,-24,7.5),(sx,0,-2.6),30,q,(2.4,1.6,-.6),-.015)
    elif which=='prison':
        inside(u,t)
        frame_camera((-1.17,-5.49,2.75),(.48,.24,1.53),31,u,(.13,.31,.022))
    elif which in {'trail','lost','group','solo','two','return_wait'}:
        start=Vector((.69,11.8,-1.61)); end=Vector((-.22,7.92,-1.45))
        point=lerp(start,end,u*.57+.15)
        if which != 'return_wait':
            guest = {'lost':backpacker, 'group':group_a, 'solo':pair_b}.get(which,traveler)
            if which=='two':
                guest=pair_a if u<.5 else pair_b
            guest.walk(point,-.18,t)
            if which=='solo' and u>.49:
                guest.head.rotation_euler.x = -.26*(u-.49)*1.9
            if which=='group':
                group_b.walk(point+Vector((-.68,.61,0)),-.18,t+.2)
                group_c.walk(point+Vector((.59,1.27,-.09)),-.18,t+.4)
        if which=='return_wait':
            frame_camera((-1.17,.44,2.37),(.26,9,-.60),40,u,(.05,.22,.02))
        else:
            frame_camera((point.x-3.47,point.y-4.42,point.z+4.1),point+Vector((.12,.43,1.13)),29,u,(.33,.28,-.07),-.026)
    elif which in {'hope','stare','home','hesitate','ask','last_look'}:
        if which=='last_look':
            hidden_set(True)
            hero.stand((sx,-3,-6),.11,t,.025,-.39*u)
            frame_camera((sx-1.31,-5.9,-3.92),(sx,-3,-4.00),52,u,(.17,.25,-.03))
        else:
            inside(u,t,x=.46,y=.01)
            hero.head.rotation_euler.z=-.52+.16*u
            if which=='hesitate':
                hero.head.rotation_euler.x=.16+.15*u
            if which=='ask':
                hero.head.rotation_euler.z=.45
                hero.arms[1].rotation_euler.x=-.43*math.sin(math.pi*u)
            lens=54 if which in {'hope','hesitate','ask'} else 39
            frame_camera((-1.18,-2.9,2.23),(.46,.03,1.944),lens,u,(.23,.22,-.02),-.025)
    elif which=='arrival':
        backpacker.walk((sx,-5.3+2.52*u,-6),math.pi,t)
        frame_camera((sx+2.2,-8.1,-3.97),(sx,-1.58,-4.07),32,u,(.13,1.03,.56))
    elif which in {'host','room'}:
        old.stand((-1.67,.675,0),-.14,t,.12,-.32)
        window_area.energy=77
        if which=='host':
            frame_camera((-2.95,-2.06,1.83),(-1.74,1.02,1.43),33,u,(.25,.26,.01))
        else:
            frame_camera((-1.02+2.21*u,-3.27,1.83),(1.71,.80,1.06),27,u,(.16,.42,.12))
    elif which in {'serve_old','serve_new','request_old','new_arrival','new_tired','trust','birthday','reach','ledger_old','sign_new','turned_away'}:
        before=which in {'serve_old','request_old','ledger_old'}
        left,right=double(t,before,u)
        if which in {'serve_old','serve_new'}:
            left.arms[0].rotation_euler.x=-.70+.60*u
            show(ledger,False)
            position(pour,(-.81+.52*u,-.32,.802+.23*(1-u)**2))
            frame_camera((-.54,-1.68,1.56),(-.43,-.18,.90),44,u,(.08,.23,-.14),-.04)
        elif which in {'ledger_old','sign_new'}:
            if which=='sign_new' and u>=.70:
                leave=(u-.70)/.30
                left.walk((-.91+2.54*leave,-.20-1.83*leave,0),.55*math.pi,t,True)
                door.rotation_euler.z=.61
                frame_camera((-.22,-4.25,1.63),(1.23,-1.10,1.11),32,u,(.09,.14,.03))
                return
            if which=='ledger_old' and u < .53:
                push_ledger(left,u/.53)
            else:
                signature((u-.53)/.47 if which=='ledger_old' else u/.70,which=='sign_new')
        elif which in {'request_old','new_tired','trust'}:
            character=left if which=='request_old' else right
            x=character.root.location.x
            character.head.rotation_euler.z=.27 if character is left else -.35
            character.head.rotation_euler.x=.15*(1-u) if which=='new_tired' else -.045*math.sin(u*math.pi)
            if which in {'request_old','trust'}:
                character.speak(t)
            frame_camera((x+(.96 if character is left else -.85),-2.47,2.02),(x,.01,1.97),47,u,(.07,.23,.02))
        elif which=='birthday':
            show(ledger,False)
            position(photo,(-.40,-.26,.827),(.04,.03,-.17))
            frame_camera((-.46,-1.14,1.62),(-.41,-.245,.825),56,u,(.03,.13,-.07))
        elif which=='reach':
            push_ledger(left,u)
        else:
            visitor_role=pair_a if which=='turned_away' else right
            if which=='turned_away':
                show(right.root,False)
            visitor_role.walk((1.45-1.35*u,-1.95+1.76*u,0),math.pi-.53,t)
            left.head.rotation_euler.z=.62
            frame_camera((.26,-4.31,2.07),(.58,-.39,1.18),29,u,(.04,.34,0))
    elif which in {'wait','reset_first','reset_tired','survive','shout'}:
        inside(u,t,x=.55,y=.07)
        if which=='wait':
            window_area.energy=mix(65,12,u)
            frame_camera((-1.06,-4.79,2.17),(.32,.81,1.47),33,u,(.25,.38,.05))
        elif which=='reset_first':
            scene.view_settings.exposure += 2.0*max(0,1-u*7)
            frame_camera((-.04,-2.04,.35),(.54,.055,.135),42,u,(.04,.25,.063))
        elif which=='reset_tired':
            hero.head.rotation_euler.x=.27
            frame_camera((-.11,-3.17,2.85),(.43,.064,1.53),36,u,(.21,.24,-.17))
        elif which=='survive':
            frame_camera((-.09,-3.19,1.46),(1.83,.50,.70),35,u,(.43,.25,.1))
        elif u<.45:
            hero.root.location=(-1.28,.81,0)
            hero.root.rotation_euler.z=math.pi-.48
            hero.arms[0].rotation_euler.x=-.77
            hero.speak(t,1.3)
            frame_camera((-2.28,-2.14,1.95),(-1.03,1.1,1.7),35,u/.45,(.19,.25,.03))
        else:
            q=(u-.45)/.55
            hero.stand((sx+.50,-1.22,-.22),0,t,.12)
            hero.arms[0].rotation_euler.x=-2.4
            hero.arms[0].rotation_euler.y=.25*math.sin(t*9)
            hero.speak(t,1.3)
            frame_camera((sx-1.6,-11.5,-5.1),(sx+.45,-1.2,.9),40,q,(-.25,1.4,.2),.02)
    elif which=='stairs_first':
        stairs(u,t)
    elif which=='attempts':
        if u < .34:
            stairs(u/.34,t,True)
        elif u<.64:
            q=(u-.34)/.30
            hero.stand((-.8,.75,.13+.53*q),math.pi+.2,t,.09)
            hero.arms[0].rotation_euler.x=-1.28
            hero.arms[1].rotation_euler.x=-1.03
            frame_camera((-2.49,-2.63,1.82),(-.95,.89,1.74),36,q,(.18,.24,.04))
        else:
            q=(u-.64)/.36
            show(rope,True)
            z=-.37-4.88*q
            hero.stand((sx-.96,-1.96,z),math.pi-.10,t,.07)
            hero.arms[0].rotation_euler.x=-2.11
            hero.arms[1].rotation_euler.x=-1.83
            frame_camera((sx-3.9,-5.32,z+1.59),(sx-.86,-1.75,z+1.28),38,q,(.22,.13,-.22))
    elif which in {'note','rule_one','rule_two','rule_three','destroy','restored','stock'}:
        if which=='note':
            position(note,(1.54,.03-.269*u,.018))
            frame_camera((.74,-.911,.187),(1.54,-.12,.065),36,u,(.16,.17,.015),.035)
        elif which=='rule_one':
            # "มีกฎอยู่ 3 ข้อ" on the whole note, then settle on rule one.
            if u<.52:
                read_note('all','title',u/.52*.35,1.08,35)
            else:
                read_note('title','one',(u-.52)/.48,.98,35)
        elif which=='rule_two':
            if u<.52:
                read_note('one','two',u/.52,.98,35)
            else:
                # "...ชื่อสุดท้ายในสมุด": slide down the list of keepers to his own name.
                q=ease((u-.52)/.48)
                position(book,(-.44,-.20,.812))
                show(ledger,False)
                target=lerp((-.62,-.08,.85),(-.31,-.15,.855),q)
                frame_camera(target+Vector((.0,-.27,.47)),target,44,q,(.01,.01,-.02))
        elif which=='rule_three':
            if u<.45:
                read_note('two_end','three',u/.45,.98,35)
            else:
                signature((u-.45)/.55,True)
        elif which=='destroy':
            if u<.30:
                show(ledger,False)
                position(damage,(-.44,-.21,.8),(.04,.02,u*.25))
                frame_camera((-.65,-1.25,1.55),(-.42,-.21,.81),45,u,(.15,.18,-.12))
            elif u<.55:
                position(fire,(2.48,.94,1.096))
                for i,f in enumerate(fire.children[1:]):
                    f.scale.z=.74+.28*math.sin(t*12+i*1.1)
                frame_camera((1.95,-.32,1.64),(2.47,1,1.24),45,u,(.10,.21,-.05))
            else:
                signature((u-.55)/.45,False,True)
        elif which=='restored':
            frame_camera((-.61,-1.4,1.45),(-.53,-.20,.83),38,u,(.08,.18,.024))
        else:
            frame_camera((2.44,.15,.57),(2.55,.92,.473),40,u,(.066,.09,.037))
    elif which in {'free_step','breath','shout_back','plea','walk_away','old_departure','end'}:
        if which=='free_step':
            stairs(.90+.10*u,t)
        elif which=='breath':
            hero.stand((sx,-2.94,-6),0,t,-.06+.13*u)
            frame_camera((sx-1.4,-5.77,-3.8),(sx,-2.95,-4.13),39,u,(.18,.17,-.013))
        elif which=='shout_back':
            traveler.stand((sx+.53,-1.63,.11),0,t,.17)
            traveler.arms[0].rotation_euler.x=-.95
            traveler.speak(t,1.2)
            frame_camera((sx-.24,-7.21,-2.38),(sx+.52,-1.61,1.56),71,u,(.03,.21,.15))
        elif which=='plea':
            hero.stand((sx-.15,-3.48,-6),math.pi,t,-.19)
            traveler.stand((sx+.53,-1.13,.11),0,t,.22)
            traveler.speak(t,1.4)
            frame_camera((sx+.67,-6.18,-3.88),(sx,-1.55,-.78),27,u,(-.35,.31,.04))
        elif which in {'walk_away','old_departure'}:
            actor=hero if which=='walk_away' else old
            spin=min(1,u*4)
            actor.walk((sx,-3.48-3.53*max(0,(u-.18)/.82),-6),math.pi*(1-spin),t)
            frame_camera((sx-2.43,-7.45,-3.99),(sx,-3.42-1.83*u,-4.73),37,u,(.19,.12,.03))
        else:
            hero.walk((sx,-6.87-3.46*u,-6),0,t)
            scene.view_settings.exposure -= 1.17 * max(0,(u-.63)/.37)
            frame_camera((sx+4.2,-18.1,-1.25),(sx-.43,-1.05,-1.99),28,u,(.16,-.52,.15),.01)
    else:
        raise ValueError(f'Unblocked shot {which}')


args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode=args[0] if args else 'stills'
scene.render.engine='BLENDER_EEVEE'
scene.eevee.taa_render_samples=3 if mode in {'full24','sample24'} else 4 if mode in {'motion','bench'} else 12
scene.eevee.use_raytracing=False
scene.render.resolution_x,scene.render.resolution_y=720,1280
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.image_settings.compression=12
scene.render.fps=12
scene.render.use_file_extension=True
scene.render.film_transparent=False
scene.view_settings.look='AgX - Medium High Contrast'
if mode in {'full24','sample24'}:
    timeline=json.loads((OUT/'timeline.json').read_text(encoding='utf8'))
    shots=timeline['shots']
    starts=[shot['start_frame']*2 for shot in shots]
    scene.render.fps=24
    scene.render.resolution_x,scene.render.resolution_y=540,960
    scene.render.image_settings.file_format='JPEG'
    scene.render.image_settings.quality=94
    directory=OUT/('pickup24' if mode=='full24' and len(args)>3 else 'frames24' if mode=='full24' else 'sample24')
    directory.mkdir(exist_ok=True)
    scene.render.filepath=str(directory/'img-')
    scene.render.use_overwrite=False

    def full_frame(scene):
        index=scene.frame_current-1
        slot=max(0,bisect_right(starts,index)-1)
        shot=shots[slot]
        start,end=shot['start_frame']*2,shot['end_frame']*2
        local=index-start
        direct(shot['name'],min(1,max(0,local/(end-start-1))),local/24,(end-start)/24)
        # Fixed sampling seed avoids random texture shimmer between frames.
        if local==0:
            print(f"SHOT {slot+1}/{len(shots)} {shot['name']} frame {index+1}",flush=True)

    bpy.app.handlers.frame_change_pre.append(full_frame)
    first,last=(1,shots[-1]['end_frame']*2)
    if mode=='sample24':
        slot=next(i for i,shot in enumerate(shots) if shot['name']==args[1])
        first=starts[slot]+1
        last=min(shots[slot]['end_frame']*2,first+47)
    if len(args)>1 and mode=='full24':
        first=int(args[1]); last=int(args[2])
    scene.frame_start,scene.frame_end=first,last
    scene.frame_set(first)
    if mode=='full24' and first==1:
        bpy.context.preferences.filepaths.save_version=0
        scene.frame_set(starts[2]+20)
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'tower-production-v2.blend'))
    bpy.ops.render.render(animation=True)
elif mode=='cast':
    scene.render.resolution_x,scene.render.resolution_y=1440,810
    scene.render.resolution_percentage=100
    hidden_set(False)
    props.hide_render=True
    for actor in actors:
        actor.reset()
    lineup=[hero,traveler,old,pair_a,pair_b]
    for i,actor in enumerate(lineup):
        actor.stand((-2.56+1.23*i,-.27,0),-.17 if i%2==0 else .24,0,.015,.03)
    scene.view_settings.exposure=.48
    camera.data.sensor_fit='HORIZONTAL'
    frame_camera((-.10,-8.12,2.74),(-.10,-.2,1.21),43,0)
    scene.render.filepath=str(OUT/'tower-cast-v2.png')
    bpy.ops.render.render(write_still=True)
elif mode=='stills':
    scene.render.resolution_percentage=67
    for name in args[1:] or ['tower','hope','ledger_old','stairs_first','note','serve_new','shout_back','end']:
        direct(name,.61,1.4,3)
        scene.render.filepath=str(OUT/'stills'/f'{name}.png')
        bpy.ops.render.render(write_still=True)
elif mode=='probe':
    # probe name:u [name:u ...] -> probe/<name>-<u>.jpg at the film's 540x960 look
    scene.eevee.taa_render_samples=3
    scene.render.resolution_x,scene.render.resolution_y=540,960
    scene.render.image_settings.file_format='JPEG'
    for spec in args[1:]:
        name,u=spec.split(':')
        direct(name,float(u),float(u)*3,3)
        scene.render.filepath=str(OUT/'probe'/f'{name}-{u}.jpg')
        bpy.ops.render.render(write_still=True)
elif mode=='bench':
    seq=OUT/'bench'; seq.mkdir(exist_ok=True)
    scene.render.resolution_percentage=75
    scene.render.filepath=str(seq/'img-')
    scene.frame_start,scene.frame_end=1,24
    def bench(scene):
        direct('tower' if scene.frame_current < 12 else 'serve_new', (scene.frame_current%12)/11,scene.frame_current/12,1)
    bpy.app.handlers.frame_change_pre.append(bench)
    bpy.ops.render.render(animation=True)
elif mode=='motion':
    timeline=json.loads((OUT/'timeline.json').read_text(encoding='utf8'))
    directory=OUT/'frames'; directory.mkdir(exist_ok=True)
    rich={'attempts','stairs_first','free_step','sign_new','walk_away','ledger_old','reach','arrival','shout_back'}
    kinetic={'trail','lost','group','solo','two','new_arrival','turned_away','old_departure','end','serve_old','serve_new','destroy'}
    starts, frames = [], []
    for shot in timeline['shots']:
        starts.append(len(frames))
        stride=2 if shot['name'] in rich else 3 if shot['name'] in kinetic else 7
        start,end=shot['start_frame'],shot['end_frame']
        frames.extend(range(start,end,stride))
        if frames[-1]!=end-1:
            frames.append(end-1)
    (OUT/'sample-frames.json').write_text(json.dumps(frames),encoding='utf8')
    scene.render.resolution_percentage=75
    pickup=len(args)>1
    if pickup:
        directory=OUT/'pickups'; directory.mkdir(exist_ok=True)
    scene.render.filepath=str(directory/'img-')
    scene.frame_start,scene.frame_end=1,len(frames)
    if pickup:
        indices=[i for i,shot in enumerate(timeline['shots']) if shot['name'] in args[1:]]
        if not indices:
            raise ValueError('No matching shots for pickup.')
    scene.render.use_overwrite=pickup
    def render_frame(scene):
        i=scene.frame_current-1
        shot=timeline['shots'][bisect_right(starts,i)-1]
        f=frames[i]-shot['start_frame']
        length=shot['end_frame']-shot['start_frame']
        direct(shot['name'],f/max(1,length-1),f/12,length/12)
        if i in starts:
            print(f"RENDER {shot['name']}: sample {i+1}/{len(frames)}",flush=True)
    direct('prison',.35,1.4,4)
    if pickup:
        for index in indices:
            a=starts[index]
            b=starts[index+1] if index+1<len(starts) else len(frames)
            for sample in range(a+1,b+1):
                scene.frame_set(sample)
                render_frame(scene)
                scene.render.filepath=str(directory/f'img-{sample:04}.png')
                bpy.ops.render.render(write_still=True)
    else:
        bpy.app.handlers.frame_change_pre.append(render_frame)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'tower-production.blend'))
        bpy.ops.render.render(animation=True)
else:
    raise ValueError(mode)
