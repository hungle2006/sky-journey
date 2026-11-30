"""Original fictional modular airport, using the same X-forward convention as the aircraft.
Dimensions are compressed for a web game, not real-world airport charts."""
import bpy, math, json, os, random
from array import array
from pathlib import Path
from mathutils import Vector
OUT=Path(os.environ.get("SKY_AIRPORT_OUT",str(Path(__file__).resolve().parents[1]/"output")));OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
def mat(name,c,rough=.6,metal=0,em=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF");p.inputs["Base Color"].default_value=(*c,1);p.inputs["Roughness"].default_value=rough;p.inputs["Metallic"].default_value=metal
    if em:p.inputs["Emission Color"].default_value=(*c,1);p.inputs["Emission Strength"].default_value=em
    return m
asphalt=mat("Runway asphalt",(.055,.068,.075),.91)
def pavement_texture():
    size=256
    image=bpy.data.images.new("Asphalt aggregate",width=size,height=size,alpha=False)
    generator=random.Random(165)
    pixels=array('f')
    for y in range(size):
        for x in range(size):
            u=x*math.tau/size
            v=y*math.tau/size
            tone=.055+.007*math.cos(2*u+v)*math.sin(u-3*v)+.004*math.sin(9*u-7*v)
            tone+=.032*(generator.random()-.5)+.017*(generator.random()>.987)
            pixels.extend((tone*.93,tone,tone*1.07,1))
    image.pixels.foreach_set(pixels)
    image.filepath_raw=str(OUT/"asphalt-aggregate.png")
    image.file_format="PNG"
    image.save()
    image.pack()
    nodes=asphalt.node_tree.nodes
    texture=nodes.new("ShaderNodeTexImage")
    texture.image=image
    asphalt.node_tree.links.new(texture.outputs["Color"],nodes.get("Principled BSDF").inputs["Base Color"])
pavement_texture()
concrete=mat("Apron concrete",(.31,.34,.35),.84)
white=mat("Runway white",(.86,.88,.84),.8)
yellow=mat("Taxi yellow",(.9,.62,.10),.7)
steel=mat("Terminal frame",(.31,.36,.39),.32,.5)
glass=mat("Terminal blue glass",(.08,.20,.28),.24,.45)
roof=mat("Terminal roof",(.66,.71,.73),.36,.15)
dark=mat("Rubber and equipment",(.035,.043,.049),.75)
interior_glow=mat("Airfield light - terminal",(.70,.48,.23),.42,0,.7)
seam=mat("Apron joints",(.14,.16,.17),.93)
lamp=mat("Airfield light - runway white",(.88,.91,.82),.25,0,2)
green=mat("Airfield light - threshold green",(.03,.78,.23),.3,0,2)
taxi_centre=mat("Airfield light - taxi centerline",(.04,.65,.28),.3,0,2)
blue=mat("Airfield light - taxi edge",(.06,.22,.85),.3,0,2)
red=mat("Airfield light - runway end red",(.82,.04,.018),.3,0,2)
shoulder=mat("Airfield shoulder",(.085,.101,.11),.94)
grass=mat("Grass base",(.13,.23,.12),.95)
def box(name,loc,size,m,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
    if m is asphalt:
        layer=o.data.uv_layers.active
        for poly in o.data.polygons:
            for index in poly.loop_indices:
                vert=o.data.vertices[o.data.loops[index].vertex_index].co
                layer.data[index].uv=((vert.x+loc[0])/10,(vert.y+loc[1])/10)
    if bevel:
        mod=o.modifiers.new("Edge radius","BEVEL");mod.width=bevel;mod.segments=2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o
def cylinder(name,loc,r,depth,m,vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=depth,location=loc);o=bpy.context.object;o.name=name;o.data.materials.append(m);return o
def fixture(name,x,y,lens):
    cylinder(name+" housing",(x,y,.018),.23,.034,dark,8)
    box(name+" lens",(x,y,.061),(.31,.27,.073),lens)
# Ground reference is z=0. Aircraft wheels are positioned at it in Three.js.
box("Main runway", (0,0,-.12),(1600,48,.24),asphalt)
box("Parallel taxiway", (0,85,-.1),(1540,25,.20),asphalt)
box("Terminal apron",(-160,142,-.08),(630,89,.16),concrete)
for x in [-560,0,560]:
    box("Runway connector",(x,48.25,-.08),(24,48.5,.16),asphalt)
    box("Connector center stripe",(x,48.25,.035),(.24,48,.04),yellow)
box("Taxiway center stripe",(0,85,.035),(1500,.28,.04),yellow)
for y in [-22,22]:box("Runway edge stripe",(0,y,.035),(1560,.32,.04),white)
for x in range(-690,691,54):box("Runway centerline",(x,0,.035),(24,.58,.035),white)
for sign in [-1,1]:
    for y in [-16,-12,-8,-4,4,8,12,16]:box("Threshold bar",(sign*752,y,.035),(28,2,.035),white)
    for y in [-13,13]:
        box("Aim point",(sign*612,y,.035),(34,5,.035),white)
    for y in range(-21,22,3):
        cylinder("Threshold housing",(sign*781,y,.04),.24,.08,dark,8)
        for distance,mat_face in ((.15,green),(-.15,red)):
            bpy.ops.mesh.primitive_plane_add(size=1, location=(sign*(781+distance),y,.10),
                                            rotation=(0,sign*(1 if distance>0 else -1)*math.pi/2,0))
            lens=bpy.context.object
            lens.name="Directional runway end lens"
            lens.scale=(.14,.32,1)
            lens.data.materials.append(mat_face)
            mat_face.use_backface_culling=True
for x in range(-770,771,40):
    for y in [-25,25]:fixture("Runway edge fixture",x,y,lamp)
# Thin apron joints and rubber touchdown traces, above pavement.
for x in range(-460,150,24):box("Apron slab joint",(x,142,.014),(.085,88,.018),seam)
for y in [105,129,153,177]:box("Apron transverse joint",(-160,y,.014),(625,.075,.018),seam)
for x in [-570,570]:
    for y in [-3.2,3.2]:box("Subtle tire trace",(x,y,.009),(73,.75,.012),seam)
# Terminal facade and modular concourse. Airport is fictional, no copied layout.
box("Concourse main mass",(-160,181,7),(280,30,14),glass,.45)
box("Concourse roof",(-160,181,14.7),(286,34,1.4),roof,.65)
box("Terminal plinth",(-160,181,.8),(280,32,1.6),concrete,.12)
for x in range(-292,-19,12):
    box("Facade mullion",(x,165.85,7),(.42,.52,12),steel)
    box("Facade horizontal frame",(x,165.65,8.2),(11.5,.28,.24),steel)
    for z in [3.5,10.7]:box("Window spandrel",(x,165.57,z),(11.5,.18,.52),roof)
    if (x//12)%3!=0:box("Concourse lit panel",(x+3.0,165.50,6.4),(3.8,.12,1.5),interior_glow)
for x in [-270,-220,-170,-120,-70]:
    box("Gate corridor",(x,150,6),(8,30,4.2),glass,.3)
    box("Gate corridor roof",(x,150,8.4),(9,31,.65),roof,.15)
    box("Jet bridge", (x-8,130,4.7),(19,5.8,3.1),steel,.25)
    cylinder("Bridge support",(x-6,130,1.9),.65,3.8,steel)
    for dx in [-13,13]:box("Apron stand guide",(x+dx,127,.04),(.22,34,.04),yellow)
for x in [-275,-225,-175,-125,-75]:
    box("Terminal canopy support",(x,157,3.8),(.55,.55,7.6),steel,.08)
    box("Roof canopy segment",(x,157,8),(24,13,.6),roof,.16)
for x in [45,95]:
    box("Maintenance hangar",(x,180,8),(42,36,16),concrete,.3)
    box("Hangar roof",(x,180,16.1),(44,38,.7),roof,.2)
    box("Hangar door",(x,161.9,6),(35,.4,11),steel)
cylinder("Control tower shaft",(70,135,12),3.3,24,concrete,20)
cylinder("Control tower observation",(70,135,25),6,4.5,glass,12)
cylinder("Control tower roof",(70,135,27.6),6.7,.9,roof,12)
cylinder("Tower aerial",(70,135,30),.12,4,steel)
for x in [-270,-120,0,130]:
    cylinder("Apron floodlight mast",(x,158,8),.20,16,steel)
    box("Apron floodlight bar",(x,158,16),(2.4,.65,.35),lamp,.05)
# Small service equipment with readable scale.
for x in [-250,-150,-50]:
    box("Service vehicle",(x,117,1),(5,2.1,1.9),roof,.2)
    box("Service cab",(x+1.4,117,1.7),(1.4,2,1.1),glass,.15)
    for dx in [-1.5,1.5]:
        for dy in [-1,1]:
            ob=cylinder("Service wheel",(x+dx,117+dy,.48),.48,.23,dark);ob.rotation_euler.x=math.pi/2
# Fictional airfield markings, jetway joints and service equipment.
rubber=mat("Touchdown rubber",(.033,.040,.045),.97)
for x in range(-732,733,24):
    box("Flush runway centerline lamp",(x,0,.058),(.32,.22,.024),lamp)
for x in range(-700,701,25):
    box("Inset green taxi centerline",(x,85,.064),(.22,.24,.028),taxi_centre)
for y in (-25.9,25.9):
    box("Runway compacted shoulder",(0,y,-.080),(1570,3.7,.09),shoulder)

for direction in (-1,1):
    for lane in (-3,-2.63,2.63,3):
        for i in range(7):
            box("Feathered touchdown rubber zones",(direction*(546+i*12),lane,.003),(12,.15+.018*(7-i),.006),rubber)
    for offset in (0,16,32):
        for y in (-15,-12,12,15):
            box("Runway touchdown marking", (direction*(483+offset),y,.041),(8,1.18,.021),white)
for x in range(-700,701,34):
    for y in (72.5,97.5):
        fixture("Taxiway edge fixture",x,y,blue)
for gate,x in enumerate((-270,-220,-170,-120,-70),start=1):
    for y in (129,133,137):
        box("Jet bridge expansion ribs",(x-8,y,4.8),(18.6,.19,2.86),roof)
    box("Jet bridge accordion end",(x-17.68,130,4.67),(1.0,5.45,2.73),dark,.06)
    for idx in range(2):
        dx=idx*3.9
        box("Baggage tug cart",(x-2+dx,111.9,.68),(3.1,1.4,1.10),steel,.09)
        box("Baggage tug canvas",(x-2+dx,111.9,1.18),(2.88,1.25,.29),roof,.06)
        for axle in (-1,1):
            for side in (-1,1):
                wheel=cylinder("Baggage cart tire",(x-2+dx+axle,111.9+side*.59,.29),.26,.17,dark,10)
                wheel.rotation_euler.x=math.pi/2
# Export before adding preview-only grass and lights.
# Verify primary paving footprints do not overlap.
primary=[o for o in s.objects if o.name.startswith(("Main runway","Parallel taxiway","Terminal apron","Runway connector"))]
for idx,u in enumerate(primary):
    for v in primary[idx+1:]:
        dx=min(u.location.x+u.dimensions.x/2,v.location.x+v.dimensions.x/2)-max(u.location.x-u.dimensions.x/2,v.location.x-v.dimensions.x/2)
        dy=min(u.location.y+u.dimensions.y/2,v.location.y+v.dimensions.y/2)-max(u.location.y-u.dimensions.y/2,v.location.y-v.dimensions.y/2)
        assert dx<.001 or dy<.001,(u.name,v.name,dx,dy)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=str(OUT/"airport.glb"),export_format="GLB",use_selection=True,export_draco_mesh_compression_enable=False)
count=sum(o.type=="MESH" for o in s.objects)
box("Preview grass",(0,0,-.45),(1900,1000,.5),grass)
s.world=bpy.data.worlds.new("Airport daylight");s.world.use_nodes=True
bg=s.world.node_tree.nodes.get("Background");bg.inputs[0].default_value=(.43,.63,.83,1);bg.inputs[1].default_value=.8
def aim(o,t):o.rotation_euler=(Vector(t)-o.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.light_add(type="SUN",location=(200,-180,280));sun=bpy.context.object;aim(sun,(0,0,0));sun.data.energy=2.5;sun.data.angle=.06
bpy.ops.object.camera_add(location=(100,-245,125));cam=bpy.context.object;aim(cam,(-95,95,4));cam.data.lens=41;cam.data.clip_end=3000;s.camera=cam
s.render.engine="CYCLES";s.cycles.device="CPU";s.cycles.samples=48 if os.environ.get("SKY_QUALITY")=="studio" else 12;s.cycles.use_denoising=os.environ.get("SKY_DENOISE","1")=="1"
if not s.cycles.use_denoising:s.cycles.samples*=2
s.render.resolution_x=960;s.render.resolution_y=600;s.render.resolution_percentage=100;s.render.image_settings.file_format="PNG";s.view_settings.view_transform="AgX"
s.render.filepath=str(OUT/"airport.png")
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"airport.blend"),compress=True)
bpy.ops.render.render(write_still=True)
cam.location=(-940,-28,13)
aim(cam,(-585,3,1))
cam.data.lens=32
sun.data.energy=.10
bg.inputs[0].default_value=(.05,.09,.18,1)
bg.inputs[1].default_value=.32
s.render.filepath=str(OUT/"airport-night.png")
bpy.ops.render.render(write_still=True)
(OUT/"airport-manifest.json").write_text(json.dumps({"meshes":count,"fictional":True,"runway_visual_length":1600,"source":"Original procedural assets"},indent=2))
