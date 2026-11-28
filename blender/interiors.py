"""Original procedural cabin and cockpit, exported independently for real-time web rendering."""
import bpy, math, os, json
from pathlib import Path
from mathutils import Vector, Matrix
OUT=Path(__file__).resolve().parents[1]/"output"
OUT.mkdir(exist_ok=True)
QUALITY=os.environ.get("SKY_QUALITY","preview")
def material(name,c,metal=0,rough=.5,emit=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*c,1);p.inputs["Metallic"].default_value=metal;p.inputs["Roughness"].default_value=rough
    if emit:p.inputs["Emission Color"].default_value=(*c,1);p.inputs["Emission Strength"].default_value=emit
    return m
def box(name,loc,size,m,bevel=.035):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
    if bevel:
        b=o.modifiers.new("Rounded manufactured edges","BEVEL");b.width=min(bevel,min(size)*.35);b.segments=3
        bpy.ops.object.modifier_apply(modifier=b.name)
        n=o.modifiers.new("Weighted normals","WEIGHTED_NORMAL");bpy.ops.object.modifier_apply(modifier=n.name)
    return o
def aim(o,t):o.rotation_euler=(Vector(t)-o.location).to_track_quat("-Z","Y").to_euler()
def light(name,loc,target,power,size,color):
    bpy.ops.object.light_add(type="AREA",location=loc);o=bpy.context.object;o.name=name;aim(o,target);o.data.energy=power;o.data.size=size;o.data.color=color
def camera(loc,target,lens):
    bpy.ops.object.camera_add(location=loc);o=bpy.context.object;aim(o,target);o.data.lens=lens;o.data.clip_start=.03;bpy.context.scene.camera=o
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.world=bpy.data.worlds.new("Cabin daylight");s.world.use_nodes=True
    s.world.node_tree.nodes.get("Background").inputs[0].default_value=(.36,.58,.85,1)
    s.world.node_tree.nodes.get("Background").inputs[1].default_value=.55
    return s
def palette():
    return {k:material(k,*v) for k,v in {
        "Porcelain sidewall":((.78,.79,.75),0,.36),
        "Navy woven upholstery":((.035,.075,.12),0,.8),
        "Warm ivory headrest":((.59,.53,.42),0,.77),
        "Slate carpet":((.075,.095,.12),0,.92),
        "Satin aluminum":((.38,.42,.46),.65,.28),
        "Dark console":((.027,.045,.065),.15,.52),
        "LED warm":((1,.81,.55),0,.35,3),
        "Display cyan":((.06,.68,.92),0,.32,2.5),
        "Display amber":((1,.54,.10),0,.4,1.6),
        "Display blue":((.025,.19,.42),0,.5,.7),
    }.items()}
def text_panel(name,body,loc,size,mat):
    cu=bpy.data.curves.new(name,"FONT");cu.body=body;cu.size=size;cu.align_x="CENTER";cu.align_y="CENTER"
    ob=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(ob);ob.location=loc
    ob.rotation_euler=Matrix(((0,0,-1),(-1,0,0),(0,1,0))).to_euler()
    cu.materials.append(mat)
def seat(x,y,p,cockpit=False):
    width=.58 if cockpit else .46
    box("Seat pedestal",(x,y,.30),(.42,width*.73,.50),p["Satin aluminum"],.055)
    box("Seat cushion",(x,y,.61),(.62,width,.16),p["Navy woven upholstery"],.07)
    back=box("Contoured seat back",(x-.31,y,1.02),(.16,width,.80),p["Navy woven upholstery"],.07);back.rotation_euler.y=-.10
    box("Headrest",(x-.34,y,1.41),(.16,width*.86,.25),p["Warm ivory headrest"],.06)
    for side in [-1,1]:
        box("Armrest",(x+.03,y+side*(width/2+.025),.84),(.48,.075,.08),p["Dark console"],.025)
def export_scene(s,name,loc,target,lens):
    # Export mesh only; cameras and area lights are recreated by the viewer.
    bpy.ops.object.select_all(action="DESELECT")
    selected=[o for o in s.objects if o.type in {"MESH","FONT","CURVE"}]
    for o in selected:o.select_set(True)
    bpy.context.view_layer.objects.active=selected[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+".glb")),export_format="GLB",use_selection=True,export_draco_mesh_compression_enable=False)
    bpy.ops.object.select_all(action="DESELECT");camera(loc,target,lens)
    s.render.engine="CYCLES";s.cycles.device="CPU";s.cycles.samples=64 if QUALITY=="studio" else 24
    s.cycles.use_denoising=os.environ.get("SKY_DENOISE","1")=="1"
    if not s.cycles.use_denoising:s.cycles.samples*=2
    s.render.resolution_x=1280 if QUALITY=="studio" else 960;s.render.resolution_y=800 if QUALITY=="studio" else 600
    s.render.resolution_percentage=100;s.render.image_settings.file_format="PNG";s.view_settings.view_transform="AgX"
    s.render.filepath=str(OUT/(name+".png"))
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(name+".blend")),compress=False);bpy.ops.render.render(write_still=True)
    return {"objects":sum(o.type=="MESH" for o in s.objects),"resolution":[s.render.resolution_x,s.render.resolution_y]}
s=reset();p=palette();ivory=p["Porcelain sidewall"];carpet=p["Slate carpet"];led=p["LED warm"]
box("Cabin floor",(0,0,-.08),(15,4.15,.16),carpet)
box("Cabin ceiling",(0,0,2.55),(15,4.15,.18),ivory)
box("Forward bulkhead",(7.4,0,1.25),(.18,4.1,2.5),ivory)
for side in [-1,1]:
    y=side*2.04
    box("Lower sidewall",(0,y,.48),(15,.15,.96),ivory);box("Upper sidewall",(0,y,1.98),(15,.15,1.04),ivory)
    # Open gaps between wall posts are actual windows, not painted-on ovals.
    for i in range(15):
        x=-7+i
        box("Window post",(x,y,1.19),(.54,.16,.50),ivory,.05)
    for i in range(14):
        x=-6.5+i
        for z in [1.00,1.44]:box("Window rim",(x,y-side*.08,z),(.49,.10,.08),p["Satin aluminum"],.025)
        for xx in [x-.25,x+.25]:box("Window rim",(xx,y-side*.08,1.22),(.08,.10,.43),p["Satin aluminum"],.025)
    box("Overhead luggage compartment",(0,side*1.48,2.28),(14.7,.91,.38),ivory,.15)
    box("Indirect ceiling LED",(0,side*.94,2.46),(14.6,.045,.04),led,.01)
    for i in range(8):
        x=-5.1+i*1.50
        for yy in [.69,1.22,1.75]:seat(x,side*yy,p)
        light("Window daylight",(x,side*2.65,1.62),(x,0,.9),75,1.1,(.66,.80,1))
for x in [-4,0,4]:light("Cabin ceiling softbox",(x,0,2.39),(x,0,.5),170,2,(1,.87,.68))
cabin=export_scene(s,"cabin",(-6.9,0,1.75),(5.5,0,1.42),22)
s=reset();p=palette();ivory=p["Porcelain sidewall"];dark=p["Dark console"];cyan=p["Display cyan"];amber=p["Display amber"]
box("Cockpit floor",(0,0,-.06),(6.0,3.65,.12),p["Slate carpet"]);box("Cockpit ceiling",(.1,0,2.45),(5.8,3.6,.16),ivory)
for side in [-1,1]:
    box("Sidewall",(0,side*1.80,.57),(5.8,.16,1.14),ivory)
    box("Upper sidewall",(0,side*1.80,2.18),(5.8,.16,.50),ivory)
    seat(-.8,side*.82,p,True)
    box("Side console",(.40,side*1.40,.82),(2.30,.42,.36),dark,.08)
    box("Front windshield outer post",(2.67,side*1.69,1.72),(.14,.14,1.38),ivory,.045)
box("Main instrument housing",(1.75,0,.90),(.80,3.45,.83),dark,.14)
box("Glare shield",(1.30,0,1.34),(.78,3.52,.13),dark,.055)
box("Center windshield frame",(2.72,0,1.87),(.13,.09,1.04),ivory,.025)
box("Windshield header",(2.66,0,2.37),(.18,3.42,.13),ivory,.03)
box("Windshield sill",(2.66,0,1.43),(.18,3.42,.12),ivory,.03)
for i,y in enumerate([-1.27,-.49,.49,1.27]):
    box("Screen bezel",(1.31,y,.96),(.12,.67,.55),p["Satin aluminum"],.035)
    box("Avionics display",(1.24,y,.96),(.025,.59,.47),p["Display blue"],.012)
    for z in [.82,.94,1.06]:box("Display horizon line",(1.222,y,z),(.009,.43,.010),cyan,.001)
    for j in range(5):
        box("Scale tick",(1.22,y-.24,.79+j*.075),(.009,.045,.008),amber,.001)
    text_panel("Instrument legend",["PFD","NAV","SYS","PFD"][i],(1.211,y,1.15),.07,cyan)
    text_panel("Speed readout","250",(1.211,y,.97),.095,amber)
box("Center pedestal",(.15,0,.72),(1.60,.48,.55),dark,.08)
for y in [-.11,.11]:
    box("Throttle lever",(.35,y,1.09),(.10,.08,.27),p["Satin aluminum"],.018)
    box("Throttle grip",(.35,y,1.24),(.19,.13,.08),dark,.025)
for x in [-.3,0,.3,.6]:
    for y in [-.14,0,.14]:box("Switch",(x,y,1.006),(.065,.065,.035),cyan if x==.6 else p["Satin aluminum"],.009)
box("Overhead panel",(.6,0,2.30),(1.65,1.08,.16),dark,.06)
for i in range(6):
    for j in range(5):box("Overhead switch",(-.05+i*.24,-.40+j*.20,2.21),(.08,.07,.05),p["Satin aluminum"],.008)
light("Windshield daylight",(3.5,0,2.4),(0,0,.8),350,3,(.75,.86,1))
light("Cockpit fill",(-1.5,0,2.25),(1.3,0,1),100,2,(1,.85,.68))
cockpit=export_scene(s,"cockpit",(-2.65,0,1.68),(2.0,0,1.22),22)
(OUT/"interior-manifest.json").write_text(json.dumps({"cabin":cabin,"cockpit":cockpit},indent=2))
