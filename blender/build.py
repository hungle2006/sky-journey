"""Build a procedural airliner and a cinematic flight scene with Blender 4.x."""
import bpy, bmesh, math, os, json, random, numpy as np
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
white=mat("Pearl white aircraft paint",(.73,.77,.81),0,.31)
navy=mat("Midnight blue livery",(.012,.045,.105),0,.28)
teal=mat("Ocean teal accents",(.015,.29,.34),0,.3)
for paint in (white,navy,teal):
    pp=paint.node_tree.nodes.get("Principled BSDF")
    pp.inputs["Coat Weight"].default_value=.28
    pp.inputs["Coat Roughness"].default_value=.20
body_paints=[white.copy()]
# Original subtle UV panel roughness map; no external textures or licenses.
# U is fuselage length; V is circumference. Painted panels remain dielectric.
W,H=1024,512
u,v=np.meshgrid(np.arange(W,dtype=np.float32)/W,np.arange(H,dtype=np.float32)/H)
seam=np.exp(-((np.minimum((u*24)%1,1-(u*24)%1))/.035)**2)
longitudinal=np.exp(-((np.minimum((v*8)%1,1-(v*8)%1))/.02)**2)
rng_tex=np.random.default_rng(410)
rough=np.clip(.29+.032*seam+.018*longitudinal+rng_tex.normal(0,.003,(H,W)),.22,.42).astype(np.float32)
rgba=np.ones((H,W,4),dtype=np.float32);rgba[:,:,:3]=rough[:,:,None]
im=bpy.data.images.new("SJ41 original panel roughness",width=W,height=H,alpha=True)
im.colorspace_settings.name="Non-Color"
im.pixels.foreach_set(rgba.ravel());im.filepath_raw=str(OUT/"panel-roughness.png");im.file_format="PNG";im.save();im.pack()
for paint in body_paints:
    n=paint.node_tree.nodes.new("ShaderNodeTexImage");n.image=im
    paint.node_tree.links.new(n.outputs["Color"],paint.node_tree.nodes.get("Principled BSDF").inputs["Roughness"])

# Antialiased cylindrical UV livery, not face-based color.
W2,H2=2048,1024
vv=np.arange(H2,dtype=np.float32)[:,None]/H2
yy=np.sin(2*np.pi*vv)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
blue=1-smooth(-.458,-.451,yy)
stripe=smooth(-.458,-.451,yy)*(1-smooth(-.377,-.370,yy))
rgb=np.array([.87,.895,.92])*(1-blue[:,:,None]-stripe[:,:,None])+np.array([.08,.19,.30])*blue[:,:,None]+np.array([.06,.48,.52])*stripe[:,:,None]
livery=np.ones((H2,W2,4),np.float32);livery[:,:,:3]=rgb
lim=bpy.data.images.new("SJ41B smooth livery",width=W2,height=H2,alpha=True)
lim.colorspace_settings.name="sRGB";lim.pixels.foreach_set(livery.ravel());lim.filepath_raw=str(OUT/"livery.png");lim.file_format="PNG";lim.save();lim.pack()
ln=body_paints[0].node_tree.nodes.new("ShaderNodeTexImage");ln.image=lim
body_paints[0].node_tree.links.new(ln.outputs["Color"],body_paints[0].node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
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

# Monotone cubic section interpolation avoids visible joins and overshoot.
PROFILE=[(-18.2,.035,.045),(-17.6,.38,.48),(-16.1,.83,.95),(-14.0,1.42,1.55),
(-11.8,1.83,1.92),(-9.5,1.98,2.0),(11.7,1.98,2.0),(13.5,1.92,1.88),
(15.0,1.7,1.62),(16.4,1.27,1.2),(17.4,.76,.73),(18.0,.32,.31),(18.25,.04,.05)]
def radii(x):
    # Mesh coordinates are float32; clamp tiny endpoint rounding errors.
    x=min(PROFILE[-1][0],max(PROFILE[0][0],x))
    for i,(a,b) in enumerate(zip(PROFILE,PROFILE[1:])):
        if a[0]<=x<=b[0]:
            d=b[0]-a[0];t=(x-a[0])/d;out=[]
            for k in (1,2):
                slope=(b[k]-a[k])/d
                prev=(a[k]-PROFILE[i-1][k])/(a[0]-PROFILE[i-1][0]) if i else slope
                nxt=(PROFILE[i+2][k]-b[k])/(PROFILE[i+2][0]-b[0]) if i+2<len(PROFILE) else slope
                def tangent(a,b):return 2*a*b/(a+b) if a*b>0 else 0
                m0=tangent(prev,slope);m1=tangent(slope,nxt)
                out.append(max(.02,(2*t**3-3*t*t+1)*a[k]+(t**3-2*t*t+t)*d*m0+(-2*t**3+3*t*t)*b[k]+(t**3-t*t)*d*m1))
            return out
    raise ValueError(x)
def skin(x,z,side,offset=.015):
    ry,rz=radii(x)
    return (x,side*(ry*math.sqrt(max(.0001,1-(z/rz)**2))+offset),z)
rings=[]
for a,b in zip(PROFILE,PROFILE[1:]):
    steps=max(4,math.ceil((b[0]-a[0])/.24))
    for i in range(steps):
        x=a[0]+(b[0]-a[0])*i/steps;rings.append((x,*radii(x)))
rings.append(PROFILE[-1])
body=ringloft("Fuselage | smooth continuous skin",rings,0,0,body_paints,n=128)
uv=body.data.uv_layers.new(name="FuselageUV")
for poly in body.data.polygons:
    coords=[]
    for li in poly.loop_indices:
        co=body.data.vertices[body.data.loops[li].vertex_index].co
        ry,rz=radii(co.x)
        coords.append(((co.x+18.2)/36.45,(math.atan2(co.z/rz,co.y/ry)/(2*pi))%1))
    seam=max(v for u,v in coords)-min(v for u,v in coords)>.5
    for li,(u,v) in zip(poly.loop_indices,coords):
        uv.data[li].uv=(u,v+1 if seam and v<.5 else v)
def outline_curve(name,points,material,radius=.012,closed=True):
    cu=bpy.data.curves.new(name,"CURVE");cu.dimensions="3D";cu.bevel_depth=radius;cu.bevel_resolution=2
    sp=cu.splines.new("POLY");sp.points.add(len(points)-1)
    for q,xyz in zip(sp.points,points):q.co=(*xyz,1)
    sp.use_cyclic_u=closed
    ob=bpy.data.objects.new(name,cu);air.objects.link(ob);cu.materials.append(material)
    return ob
def window_patch(name,x,side,rx,rz,offset,material):
    # Conforming rounded rectangle, not protruding spheres.
    vs=[skin(x,.36,side,offset)]
    for k in range(32):
        t=2*pi*k/32
        vs.append(skin(x+rx*math.copysign(abs(cos(t))**.72,cos(t)),.36+rz*math.copysign(abs(sin(t))**.72,sin(t)),side,offset))
    faces=[(0,1+i,1+(i+1)%32) if side<0 else (0,1+(i+1)%32,1+i) for i in range(32)]
    return mesh(name,vs,faces,[material],smooth=False)
for side in (-1,1):
    for i in range(34):
        x=-10.7+i*.65
        if abs(x+10.85)<.58 or abs(x-12.55)<.58:continue
        window_patch("Cabin window seal",x,side,.15,.205,.025,rubber)
        window_patch("Cabin glazing",x,side,.118,.17,.042,glass)
    for x in (-10.85,12.55):
        pts=[]
        for k in range(48):
            t=2*pi*k/48
            pts.append(skin(x+.42*math.copysign(abs(cos(t))**.40,cos(t)),.82*math.copysign(abs(sin(t))**.40,sin(t)),side,.023))
        outline_curve("Passenger door seal",pts,rubber,.012)
        outline_curve("Door handle",[skin(x-.25,.12,side,.035),skin(x-.05,.12,side,.035)],metal,.023,False)
# Windshield panels follow the curved fuselage surface, with thin dark frames.
def nose_surface(x,z,side,offset=.035):
    return skin(x,z,side,offset)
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
    outline_curve(name+" frame",[vs[i] for i in list(range(7))+[13,20,27,34,41,48]+list(range(47,41,-1))+[35,28,21,14,7]],rubber,.018)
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
def wing_segment(name,sections,side,start,end):
    ts=[start+(end-start)*j/24 for j in range(25)]
    outline=[(t,1) for t in ts]+[(t,-1) for t in reversed(ts) if t>0 and t<1]
    vs=[]
    for span,lead,chord,h,tr in sections:
        for t,sign in outline:
            thick=5*tr*chord*(.2969*math.sqrt(t)-.126*t-.3516*t*t+.2843*t**3-.1036*t**4)
            vs.append((lead-chord*t,side*span,h+sign*thick))
    n=len(outline);fs=[tuple(reversed(range(n)))]
    for j in range(n):fs.append((j,(j+1)%n,n+(j+1)%n,n+j))
    fs.append(tuple(n+j for j in range(n)))
    return mesh(name,vs,fs,[white])
wing_sections=[(1.15,5.2,9.0,-.65,.13),(4.8,3.8,7.0,-.4,.115),(10.2,.7,4.4,.05,.105),(16.8,-2.9,1.6,.75,.10),(17.1,-3.2,1.1,.82,.09)]
for side in (-1,1):
    for k in range(4):
        sections=wing_sections[k:k+2]
        if k in (1,2):
            wing_segment("Main swept wing fixed",sections,side,0,.72)
            wing_segment("Moving flap" if k==1 else "Moving aileron",sections,side,.725,1)
        else:wing_segment("Main swept wing fixed",sections,side,0,1)
    # upward winglet, separate slender airfoil
    w=airfoil("Upturned winglet",[(.78,-3.1,1.25,side*16.9,.10),(1.6,-3.5,.9,side*17.15,.10),(2.65,-4.05,.43,side*17.45,.08)],vertical=True,mats=[teal])
    airfoil("Horizontal stabilizer",[(.55,-11.7,5.0,.65,.13),(3.0,-12.7,3.3,.88,.11),(5.9,-14.5,1.35,1.16,.1)],side,mats=[white])
    sphere("Navigation lamp",(-3.15,side*17.08,.83),(.18,.11,.10),red if side<0 else green)
    sphere("Wing strobe",(-4.1,side*16.9,1.05),(.10,.10,.08),white)
    # tapered engine pylon
    airfoil("Engine pylon",[(0,4.0,2.8,side*5.0,.13),(-1.6,3.9,2.3,side*5.0,.12),(-2.4,3.5,1.5,side*5.0,.13)],vertical=True,mats=[white])
    cy=side*5.0; cz=-2.15
    # Annular closed wall with open inlet and exhaust: no end-cap across the duct.
    profile=[(4.77,1.06,0),(4.67,1.25,0),(4.28,1.40,0),(2.5,1.40,0),(1.15,1.22,0),(.15,.87,1),(.08,.73,1),(.45,.66,2),(2.6,.84,2),(4.42,1.0,2)]
    n=96
    vs=[(x,cy+r*cos(2*pi*k/n),cz+r*sin(2*pi*k/n)) for x,r,mi in profile for k in range(n)]
    fs=[(i*n+k,i*n+(k+1)%n,((i+1)%len(profile))*n+(k+1)%n,((i+1)%len(profile))*n+k) for i in range(len(profile)) for k in range(n)]
    nac=mesh("Nacelle | hollow annular wall",vs,fs,[white,metal,dark])
    for poly in nac.data.polygons:poly.material_index=profile[poly.index//n][2]
    bpy.ops.mesh.primitive_torus_add(major_segments=64,minor_segments=16,location=(4.69,cy,cz),major_radius=1.12,minor_radius=.115,rotation=(0,pi/2,0))
    tor=put(bpy.context.object,air);tor.name="Polished inlet lip";tor.data.materials.append(metal)
    for poly in tor.data.polygons:poly.use_smooth=True
    # Fan behind inlet lip; hub and backplate are recessed inside the real duct.
    sphere("Recessed fan backplate",(3.62,cy,cz),(.10,.90,.90),dark)
    sphere("Fan spinner",(4.15,cy,cz),(.43,.245,.245),metal)
    for j in range(24):
        a=j*2*pi/24;v=[];f=[]
        for k in range(9):
            t=k/8;r=.24+.70*t;sweep=.46*t*t
            for edge in (0,1):
                angle=a+sweep+edge*(.16-.085*t)
                v.append((4.04-.21*t+edge*.035,cy+r*cos(angle),cz+r*sin(angle)))
        for k in range(8):f.append((2*k,2*k+1,2*k+3,2*k+2))
        blade=mesh("Swept fan blade",v,f,[metal])
        mod=blade.modifiers.new("Blade thickness","SOLIDIFY");mod.thickness=.015
    sphere("Exhaust cone",(.04,cy,cz),(.40,.36,.36),metal)
airfoil("Vertical tail",[(1.35,-10.0,7.2,0,.13),(3.2,-11.4,5.0,0,.115),(6.9,-14.5,2.4,0,.10),(7.45,-15.2,1.4,0,.08)],vertical=True,mats=[navy])
# A small fairing and dorsal antenna.
sphere("Beacon upper",(1.1,0,2.03),(.18,.12,.09),red)
sphere("Beacon lower",(1.1,0,-2.03),(.18,.12,.09),red)
sphere("Wing root fairing",(-.4,0,-1.55),(6.4,2.15,.68),white)
airfoil("Dorsal antenna",[(1.95,-4.1,.65,0,.13),(2.35,-4.38,.25,0,.13)],vertical=True,mats=[white])
# Export only aircraft, converting curves to mesh for portable GLB.
bpy.ops.object.select_all(action="DESELECT")
for o in list(air.objects): o.select_set(True)
bpy.context.view_layer.objects.active=body
bpy.ops.object.convert(target="MESH")
bpy.ops.export_scene.gltf(filepath=str(OUT/"aircraft.glb"),export_format="GLB",use_selection=True,export_draco_mesh_compression_enable=False,export_apply=True)
# Continuous cloud volume: world-space multi-frequency noise + vertical density.
# This replaces the separated ellipsoid banks. A finite box bounds the field.
cloud=bpy.data.materials.new("Atmosphere | continuous cumulus field");cloud.use_nodes=True
nodes=cloud.node_tree.nodes;nodes.clear();links=cloud.node_tree.links
def calc(op,a,b):
    n=nodes.new("ShaderNodeMath");n.operation=op
    for i,x in enumerate((a,b)):
        if isinstance(x,(float,int)):n.inputs[i].default_value=x
        else:links.new(x,n.inputs[i])
    return n.outputs[0]
def remap_node(x,lo,hi,to0=0,to1=1):
    m=nodes.new("ShaderNodeMapRange");m.clamp=True;m.interpolation_type="SMOOTHERSTEP"
    for key,val in (("From Min",lo),("From Max",hi),("To Min",to0),("To Max",to1)):m.inputs[key].default_value=val
    links.new(x,m.inputs["Value"]);return m.outputs["Result"]
geo=nodes.new("ShaderNodeNewGeometry");pos=geo.outputs["Position"]
def noise(scale,detail):
    n=nodes.new("ShaderNodeTexNoise");n.inputs["Scale"].default_value=scale;n.inputs["Detail"].default_value=detail;n.inputs["Roughness"].default_value=.65
    links.new(pos,n.inputs["Vector"]);return n.outputs["Fac"]
sep=nodes.new("ShaderNodeSeparateXYZ");links.new(pos,sep.inputs[0]);z=sep.outputs["Z"]
base=noise(.027,4);detail=noise(.115,3)
field=calc("ADD",calc("MULTIPLY",base,.77),calc("MULTIPLY",detail,.23))
# The top boundary varies with noise, producing connected cauliflower towers.
top=calc("ADD",-27,calc("MULTIPLY",base,24))
upper=remap_node(calc("SUBTRACT",top,z),0,8)
lower=remap_node(z,-58,-47)
density=calc("MULTIPLY",calc("MULTIPLY",calc("MULTIPLY",remap_node(field,.43,.64),upper),lower),.32)
vol=nodes.new("ShaderNodeVolumePrincipled");vol.inputs["Color"].default_value=(.97,.98,1,1);vol.inputs["Anisotropy"].default_value=.48
links.new(density,vol.inputs["Density"]);out=nodes.new("ShaderNodeOutputMaterial");links.new(vol.outputs["Volume"],out.inputs["Volume"])
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,-33))
o=put(bpy.context.object,env);o.name="Cloud ocean | world-space volume";o.dimensions=(650,650,52);o.data.materials.append(cloud)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
# Background and illumination have separate strengths; horizon remains visible.
world=bpy.data.worlds.new("High altitude daylight");scene.world=world;world.use_nodes=True
wn=world.node_tree.nodes;wl=world.node_tree.links
tc=wn.new("ShaderNodeTexCoord");split=wn.new("ShaderNodeSeparateXYZ");wl.new(tc.outputs["Normal"],split.inputs[0])
remap=wn.new("ShaderNodeMapRange");remap.inputs["From Min"].default_value=-1;remap.inputs["From Max"].default_value=1;wl.new(split.outputs["Z"],remap.inputs["Value"])
gradient=wn.new("ShaderNodeValToRGB");cr=gradient.color_ramp
cr.elements[0].position=0;cr.elements[0].color=(.06,.20,.52,1)
cr.elements[1].position=1;cr.elements[1].color=(.19,.35,.55,1)
cr.elements.new(.30).color=(.09,.32,.73,1);cr.elements.new(.50).color=(.58,.76,.96,1);cr.elements.new(.68).color=(.27,.49,.78,1)
wl.new(remap.outputs["Result"],gradient.inputs[0])
bg=wn.get("Background");bg.inputs["Strength"].default_value=1.05;wl.new(gradient.outputs["Color"],bg.inputs["Color"])
visible=wn.new("ShaderNodeBackground");visible.inputs["Strength"].default_value=1.0;wl.new(gradient.outputs["Color"],visible.inputs["Color"])
lp=wn.new("ShaderNodeLightPath");mix=wn.new("ShaderNodeMixShader");wl.new(lp.outputs["Is Camera Ray"],mix.inputs[0]);wl.new(bg.outputs[0],mix.inputs[1]);wl.new(visible.outputs[0],mix.inputs[2]);wl.new(mix.outputs[0],wn.get("World Output").inputs["Surface"])

def aim(o,target): o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.camera_add(location=(48,-66,13))
cam=put(bpy.context.object,env); aim(cam,(0,0,-.4)); cam.data.lens=52; cam.data.clip_end=850; scene.camera=cam
bpy.ops.object.light_add(type="SUN",location=(40,-20,38))
sun=put(bpy.context.object,env); aim(sun,(0,0,0)); sun.data.energy=3.1; sun.data.angle=math.radians(1.8); sun.data.color=(1,.94,.83)
bpy.ops.object.light_add(type="AREA",location=(1,18,16))
fill=put(bpy.context.object,env); aim(fill,(0,0,0)); fill.data.energy=1050; fill.data.shape="DISK"; fill.data.size=22
scene.render.engine="CYCLES"; scene.cycles.device="CPU"; scene.cycles.samples=80 if QUALITY=="studio" else 40
scene.cycles.use_denoising=os.environ.get("SKY_DENOISE","1")=="1";
if not scene.cycles.use_denoising: scene.cycles.samples=128 if QUALITY=="studio" else 64
scene.cycles.max_bounces=8; scene.cycles.volume_bounces=3; scene.cycles.volume_step_rate=2.0
scene.render.resolution_x=1440 if QUALITY=="studio" else 960
scene.render.resolution_y=900 if QUALITY=="studio" else 600
scene.render.resolution_percentage=100; scene.render.image_settings.file_format="PNG"; scene.render.filepath=str(OUT/"exterior.png")
scene.view_settings.view_transform="AgX"
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"sky-journey.blend"),compress=False)
bpy.ops.render.render(write_still=True)
# A/B front and rear camera are unchanged from 4.0. Extra technical views
# disable clouds to inspect the silhouette and details independently.
cam.location=(-47,-62,19);aim(cam,(0,0,0));scene.render.filepath=str(OUT/"exterior-rear.png")
bpy.ops.render.render(write_still=True)
o.hide_render=True
for name,loc,target,lens in [
    ("exterior-side",(0,-82,5),(0,0,0),55),
    ("exterior-top",(0,-.05,95),(0,0,0),55),
    ("exterior-front",(85,-.1,7),(0,0,0),55),
    ("exterior-quarter",(-53,61,13),(0,0,0),52),
    ("detail-engine",(13,-11,-1),(4,-5,-2.15),75),
    ("detail-nose",(23,-9,4),(15,0,.3),80)]:
    cam.location=loc;aim(cam,target);cam.data.lens=lens
    scene.render.filepath=str(OUT/(name+".png"))
    bpy.ops.render.render(write_still=True)
o.hide_render=False
meshes=[o for o in air.objects if o.type=="MESH"]
manifest={"blender":bpy.app.version_string,"quality":QUALITY,"denoising":scene.cycles.use_denoising,"samples":scene.cycles.samples,"aircraft_objects":len(meshes),"vertices":sum(len(o.data.vertices) for o in meshes),"faces":sum(len(o.data.polygons) for o in meshes),"render":[scene.render.resolution_x,scene.render.resolution_y],"source":"Original procedural model and UV roughness; no third-party assets","release":"4.5","cloud_mode":"continuous world-space volume","review_views":8}
(OUT/"manifest.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
print(json.dumps(manifest))
