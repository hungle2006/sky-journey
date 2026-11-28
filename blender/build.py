"""Build a procedural airliner and a cinematic flight scene with Blender 4.x."""
import bpy, bmesh, math, os, json, random
from pathlib import Path
from mathutils import Vector
from math import sin, cos, pi

OUT=Path(__file__).resolve().parents[1]/"output"
OUT.mkdir(exist_ok=True)
QUALITY=os.environ.get("SKY_QUALITY","preview")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
air=bpy.data.collections.new("AIRCRAFT")
env=bpy.data.collections.new("ENVIRONMENT")
scene.collection.children.link(air)
scene.collection.children.link(env)

def put(o,col):
    for c in list(o.users_collection): c.objects.unlink(o)
    col.objects.link(o)
    return o

def mat(name,color,metal=0,rough=.35):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1)
    m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*color,1)
    p.inputs["Metallic"].default_value=metal
    p.inputs["Roughness"].default_value=rough
    return m
white=mat("Pearl white aircraft paint",(.82,.87,.91),.28,.26)
navy=mat("Midnight blue livery",(.012,.045,.105),.3,.24)
teal=mat("Ocean teal accents",(.015,.34,.38),.35,.27)
metal=mat("Brushed titanium",(.45,.49,.52),.83,.27)
dark=mat("Engine interior",(.025,.035,.045),.35,.45)
glass=mat("Deep blue glazing",(.014,.045,.07),.35,.13)
red=mat("Port navigation light",(.65,.015,.012),.1,.24)
green=mat("Starboard navigation light",(.015,.65,.12),.1,.24)
rubber=mat("Panel seal",(.09,.11,.13),.05,.6)

def mesh(name,vs,fs,materials,col=air,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); me.update()
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new(name,me); col.objects.link(o)
    for m in materials: me.materials.append(m)
    for p in me.polygons: p.use_smooth=smooth
    return o

def sphere(name,loc,scale,m,col=air):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=loc)
    o=put(bpy.context.object,col); o.name=name; o.scale=scale; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=True
    return o

def ringloft(name,rings,cy,cz,materials,n=96):
    # x along fuselage, circular sections with separate vertical/horizontal radii
    vs=[(x,cy+ry*cos(2*pi*j/n),cz+rz*sin(2*pi*j/n)) for x,ry,rz in rings for j in range(n)]
    fs=[tuple(reversed(range(n)))]
    for i in range(len(rings)-1):
        for j in range(n): fs.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
    fs.append(tuple((len(rings)-1)*n+j for j in range(n)))
    return mesh(name,vs,fs,materials)

def interpolate(profile,sub=5):
    result=[]
    for i in range(len(profile)-1):
        a,b=profile[i:i+2]
        for j in range(sub):
            t=j/sub
            result.append(tuple(a[k]+(b[k]-a[k])*t for k in range(3)))
    return result+[profile[-1]]

body=ringloft("Fuselage | continuous skin",interpolate([
(-18.2,.035,.045),(-17.6,.38,.48),(-16.1,.83,.95),(-14.0,1.42,1.55),
(-11.8,1.83,1.92),(-9.5,1.98,2.0),(11.7,1.98,2.0),(13.5,1.92,1.88),
(15.0,1.7,1.62),(16.4,1.27,1.2),(17.4,.76,.73),(18.0,.32,.31),(18.25,.04,.05)
],4),0,0,[white,navy,teal])
for p in body.data.polygons:
    z=p.center.z
    if z<-.9: p.material_index=1
    elif -.9<=z<-.73: p.material_index=2
# Passenger glazing, side doors and seals.
for side in (-1,1):
    for i in range(34):
        x=-10.7+i*.65
        sphere("Cabin window %s %02d"%(side,i),(x,side*1.945,.36),(.145,.078,.205),rubber)
        sphere("Glazing %s %02d"%(side,i),(x,side*1.995,.36),(.111,.032,.163),glass)
    for x in (-10.85,12.55):
        # closed curve following the approximate curved side surface
        cu=bpy.data.curves.new("Door outline","CURVE"); cu.dimensions="3D"; cu.bevel_depth=.018
        sp=cu.splines.new("POLY"); points=[]
        for k in range(32):
            t=2*pi*k/32
            xx=x+.42*math.copysign(abs(cos(t))**.40,cos(t))
            z=.82*math.copysign(abs(sin(t))**.40,sin(t))
            yy=side*(1.98*math.sqrt(max(.05,1-(z/2)**2))+.018)
            points.append((xx,yy,z,1))
        sp.points.add(len(points)-1)
        for p,v in zip(sp.points,points): p.co=v
        sp.use_cyclic_u=True
        ob=bpy.data.objects.new("Passenger door seal",cu); air.objects.link(ob); cu.materials.append(rubber)
# Windshield panels follow the curved fuselage surface, with thin dark frames.
def nose_surface(x,z,side,offset=.035):
    profile=[(13.5,1.92,1.88),(15,1.7,1.62),(16.4,1.27,1.2),(17.4,.76,.73),(18,.32,.31)]
    for a,b in zip(profile,profile[1:]):
        if a[0]<=x<=b[0]:
            t=(x-a[0])/(b[0]-a[0]); ry=a[1]+(b[1]-a[1])*t; rz=a[2]+(b[2]-a[2])*t
            return (x,side*(ry*math.sqrt(max(.001,1-(z/rz)**2))+offset),z)
    raise ValueError(x)
def windshield(name, corners, side):
    vs=[]
    for j in range(7):
        v=j/6
        for i in range(7):
            u=i/6
            x=(1-v)*((1-u)*corners[0][0]+u*corners[1][0])+v*((1-u)*corners[3][0]+u*corners[2][0])
            z=(1-v)*((1-u)*corners[0][1]+u*corners[1][1])+v*((1-u)*corners[3][1]+u*corners[2][1])
            vs.append(nose_surface(x,z,side))
    fs=[(j*7+i,j*7+i+1,(j+1)*7+i+1,(j+1)*7+i) for j in range(6) for i in range(6)]
    mesh(name,vs,fs,[glass])
for side in (-1,1):
    windshield("Forward cockpit glazing",[(16.55,.58),(17.1,.47),(16.68,.82),(16.08,1.04)],side)
    windshield("Side cockpit glazing",[(15.25,.63),(16.43,.58),(15.97,1.05),(15.03,1.10)],side)

def airfoil(name,sections,side=1,vertical=False,mats=None):
    # span coordinate, leading edge x, chord, center height, thickness ratio
    # closed NACA-style airfoil; top and bottom have separate sample points.
    ts=[(1-cos(pi*i/24))/2 for i in range(25)]
    outline=[(t,1) for t in ts]+[(t,-1) for t in reversed(ts[1:-1])]
    vs=[]
    for span,lead,chord,h,tr in sections:
        for t,s in outline:
            thick=5*tr*chord*(.2969*math.sqrt(t)-.126*t-.3516*t*t+.2843*t**3-.1036*t**4)
            x=lead-chord*t
            vs.append((x,h+s*thick,span) if vertical else (x,side*span,h+s*thick))
    n=len(outline); fs=[tuple(reversed(range(n)))]
    for i in range(len(sections)-1):
        for j in range(n): fs.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
    fs.append(tuple((len(sections)-1)*n+j for j in range(n)))
    return mesh(name,vs,fs,mats or [white])
for side in (-1,1):
    airfoil("Main swept wing",[(1.15,5.2,9.0,-.65,.13),(4.8,3.8,7.0,-.4,.115),(10.2,.7,4.4,.05,.105),(16.8,-2.9,1.6,.75,.10),(17.1,-3.2,1.1,.82,.09)],side,mats=[white])
    # upward winglet, separate slender airfoil
    w=airfoil("Upturned winglet",[(.78,-3.1,1.25,side*16.9,.10),(1.6,-3.5,.9,side*17.15,.10),(2.65,-4.05,.43,side*17.45,.08)],vertical=True,mats=[teal])
    airfoil("Horizontal stabilizer",[(.55,-11.7,5.0,.65,.13),(3.0,-12.7,3.3,.88,.11),(5.9,-14.5,1.35,1.16,.1)],side,mats=[white])
    sphere("Navigation lamp",(-3.15,side*17.08,.83),(.18,.11,.10),red if side<0 else green)
    # tapered engine pylon
    airfoil("Engine pylon",[(0,4.0,2.8,side*5.0,.13),(-1.6,3.9,2.3,side*5.0,.12),(-2.4,3.5,1.5,side*5.0,.13)],vertical=True,mats=[white])
    cy=side*5.0; cz=-2.15
    # closed annular shell, from front outer lip through outer body and inner duct
    ringloft("Nacelle shell",[(4.7,1.02,1.02),(4.58,1.23,1.23),(4.2,1.38,1.38),(2.5,1.39,1.39),(1.15,1.19,1.19),(.15,.83,.83),(.1,.72,.72)],cy,cz,[white])
    # inlet lip torus oriented along X
    bpy.ops.mesh.primitive_torus_add(major_segments=64,minor_segments=16,location=(4.68,cy,cz),major_radius=1.035,minor_radius=.125,rotation=(0,pi/2,0))
    tor=put(bpy.context.object,air); tor.name="Titanium inlet lip"; tor.data.materials.append(metal)
    for p in tor.data.polygons:p.use_smooth=True
    sphere("Dark inlet", (4.67,cy,cz),(.12,1.015,1.015),dark)
    sphere("Fan spinner",(4.85,cy,cz),(.24,.245,.245),metal)
    for j in range(22):
        a=j*2*pi/22; v=[]
        for r,angle in [(0.21,a),(.95,a+.22),(.98,a+.30),(.24,a+.13)]:
            v.append((4.82,cy+r*cos(angle),cz+r*sin(angle)))
        mesh("Fan blade",v,[(0,1,2,3)],[metal],smooth=False)
    sphere("Exhaust cone",(.02,cy,cz),(.40,.62,.62),dark)
airfoil("Vertical tail",[(1.35,-10.0,7.2,0,.13),(3.2,-11.4,5.0,0,.115),(6.9,-14.5,2.4,0,.10),(7.45,-15.2,1.4,0,.08)],vertical=True,mats=[navy])
# A small fairing and dorsal antenna.
sphere("Wing root fairing",(-.4,0,-1.55),(6.4,2.15,.68),white)
airfoil("Dorsal antenna",[(1.95,-4.1,.65,0,.13),(2.35,-4.38,.25,0,.13)],vertical=True,mats=[white])
# Export only aircraft, converting curves to mesh for portable GLB.
bpy.ops.object.select_all(action="DESELECT")
for o in list(air.objects): o.select_set(True)
bpy.context.view_layer.objects.active=body
bpy.ops.object.convert(target="MESH")
bpy.ops.export_scene.gltf(filepath=str(OUT/"aircraft.glb"),export_format="GLB",use_selection=True,export_draco_mesh_compression_enable=False)
# Soft-edged cloud volumes: signed radial falloff perturbed by fractal noise.
cloud=bpy.data.materials.new("Cloud | fractal soft density"); cloud.use_nodes=True
nodes=cloud.node_tree.nodes; nodes.clear(); links=cloud.node_tree.links
out=nodes.new("ShaderNodeOutputMaterial"); vol=nodes.new("ShaderNodeVolumePrincipled")
vol.inputs["Color"].default_value=(.94,.97,1,1); vol.inputs["Anisotropy"].default_value=.25
tex=nodes.new("ShaderNodeTexCoord"); noise=nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value=4.8; noise.inputs["Detail"].default_value=5.0; noise.inputs["Roughness"].default_value=.69
links.new(tex.outputs["Generated"],noise.inputs["Vector"])
distance=nodes.new("ShaderNodeVectorMath"); distance.operation="DISTANCE"; distance.inputs[1].default_value=(.5,.5,.5)
links.new(tex.outputs["Generated"],distance.inputs[0])
perturb=nodes.new("ShaderNodeMath"); perturb.operation="MULTIPLY_ADD"; perturb.inputs[1].default_value=.31; perturb.inputs[2].default_value=.28
links.new(noise.outputs["Fac"],perturb.inputs[0])
diff=nodes.new("ShaderNodeMath"); diff.operation="SUBTRACT"; links.new(perturb.outputs[0],diff.inputs[0]); links.new(distance.outputs["Value"],diff.inputs[1])
fade=nodes.new("ShaderNodeMapRange"); fade.clamp=True; fade.interpolation_type="SMOOTHERSTEP"; fade.inputs["From Min"].default_value=0; fade.inputs["From Max"].default_value=.15; fade.inputs["To Max"].default_value=.38
links.new(diff.outputs[0],fade.inputs["Value"]); links.new(fade.outputs["Result"],vol.inputs["Density"]); links.new(vol.outputs["Volume"],out.inputs["Volume"])
rng=random.Random(271)
for i in range(52):
    x=rng.uniform(-185,185); y=rng.uniform(-185,185); z=rng.uniform(-30,-15)
    sphere("Cloud bank %02d"%i,(x,y,z),(rng.uniform(19,36),rng.uniform(14,30),rng.uniform(8,14)),cloud,env)
# Background is a continuous atmospheric gradient even below the horizon.
world=bpy.data.worlds.new("Blue hour atmosphere"); scene.world=world; world.use_nodes=True
wn=world.node_tree.nodes; wl=world.node_tree.links
tc=wn.new("ShaderNodeTexCoord"); split=wn.new("ShaderNodeSeparateXYZ"); wl.new(tc.outputs["Normal"],split.inputs[0])
remap=wn.new("ShaderNodeMapRange"); remap.inputs["From Min"].default_value=-1; remap.inputs["From Max"].default_value=1; wl.new(split.outputs["Z"],remap.inputs["Value"])
gradient=wn.new("ShaderNodeValToRGB"); cr=gradient.color_ramp
cr.elements[0].position=0; cr.elements[0].color=(.04,.14,.32,1)
cr.elements[1].position=1; cr.elements[1].color=(.035,.19,.49,1)
cr.elements.new(.42).color=(.19,.39,.65,1); cr.elements.new(.52).color=(.64,.76,.88,1); cr.elements.new(.68).color=(.19,.40,.73,1)
wl.new(remap.outputs["Result"],gradient.inputs[0])
bg=wn.get("Background"); bg.inputs["Strength"].default_value=.55; wl.new(gradient.outputs["Color"],bg.inputs["Color"])

def aim(o,target): o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.camera_add(location=(48,-66,13))
cam=put(bpy.context.object,env); aim(cam,(0,0,-.4)); cam.data.lens=52; cam.data.clip_end=500; scene.camera=cam
bpy.ops.object.light_add(type="SUN",location=(40,-20,38))
sun=put(bpy.context.object,env); aim(sun,(0,0,0)); sun.data.energy=2.4; sun.data.angle=math.radians(5); sun.data.color=(1,.83,.66)
bpy.ops.object.light_add(type="AREA",location=(1,18,16))
fill=put(bpy.context.object,env); aim(fill,(0,0,0)); fill.data.energy=1050; fill.data.shape="DISK"; fill.data.size=22
scene.render.engine="CYCLES"; scene.cycles.device="CPU"; scene.cycles.samples=80 if QUALITY=="studio" else 40
scene.cycles.use_denoising=os.environ.get("SKY_DENOISE","1")=="1";
if not scene.cycles.use_denoising: scene.cycles.samples=128 if QUALITY=="studio" else 64
scene.cycles.max_bounces=6; scene.cycles.volume_bounces=1
scene.render.resolution_x=1440 if QUALITY=="studio" else 960
scene.render.resolution_y=900 if QUALITY=="studio" else 600
scene.render.resolution_percentage=100; scene.render.image_settings.file_format="PNG"; scene.render.filepath=str(OUT/"exterior.png")
scene.view_settings.view_transform="AgX"
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"sky-journey.blend"),compress=False)
bpy.ops.render.render(write_still=True)
cam.location=(-47,-62,19); aim(cam,(0,0,0)); scene.render.filepath=str(OUT/"exterior-rear.png")
bpy.ops.render.render(write_still=True)
meshes=[o for o in air.objects if o.type=="MESH"]
manifest={"blender":bpy.app.version_string,"quality":QUALITY,"denoising":scene.cycles.use_denoising,"samples":scene.cycles.samples,"aircraft_objects":len(meshes),"vertices":sum(len(o.data.vertices) for o in meshes),"faces":sum(len(o.data.polygons) for o in meshes),"render":[scene.render.resolution_x,scene.render.resolution_y],"source":"Original procedural model; no third-party assets"}
(OUT/"manifest.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
print(json.dumps(manifest))
