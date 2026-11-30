"""Original procedural cabin and cockpit, exported independently for real-time web rendering."""
import bpy, math, os, json, numpy as np
from pathlib import Path
from mathutils import Vector, Matrix
OUT=Path(__file__).resolve().parents[1]/"output"
OUT.mkdir(exist_ok=True)
OUT=Path(os.environ.get("SKY_INTERIOR_OUT",str(OUT)))
OUT.mkdir(parents=True,exist_ok=True)
QUALITY=os.environ.get("SKY_QUALITY","preview")
def material(name,c,metal=0,rough=.5,emit=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*c,1);p.inputs["Metallic"].default_value=metal;p.inputs["Roughness"].default_value=rough
    if emit:p.inputs["Emission Color"].default_value=(*c,1);p.inputs["Emission Strength"].default_value=emit
    return m
def box(name,loc,size,m,bevel=.035):
    x,y,z=(v/2 for v in size)
    vertices=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    o=mesh_obj(name,vertices,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m,False)
    o.location=loc
    if m.name=="Slate carpet":
        uv=o.data.uv_layers.new()
        for loop in o.data.loops:
            vx,vy,_=vertices[loop.vertex_index]
            uv.data[loop.index].uv=(vx/.72,vy/.72)
    if bevel:
        modifier=o.modifiers.new("Rounded manufactured edges","BEVEL")
        modifier.width=min(bevel,min(size)*.35);modifier.segments=2
        o.modifiers.new("Weighted normals","WEIGHTED_NORMAL")
    return o
def mesh_obj(name,vs,fs,m,smooth=True):
    me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);me.materials.append(m)
    for face in me.polygons:face.use_smooth=smooth
    return ob
def rail(name,points,m,radius=.012,closed=False):
    cu=bpy.data.curves.new(name,"CURVE");cu.dimensions="3D";cu.bevel_depth=radius;cu.bevel_resolution=2
    sp=cu.splines.new("POLY");sp.points.add(len(points)-1)
    for p,xyz in zip(sp.points,points):p.co=(*xyz,1)
    sp.use_cyclic_u=closed;ob=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(ob);cu.materials.append(m);return ob
def cushion(name,loc,size,m,exponent=.52,tilt=0):
    segments=24
    rings=12
    def shape(q, axis):
        return math.copysign(abs(q)**exponent,q)*size[axis]/2
    vertices=[(0,0,-size[2]/2)]
    for i in range(1,rings):
        phi=math.pi*i/rings-math.pi/2
        for j in range(segments):
            theta=math.tau*j/segments
            vertices.append((shape(math.cos(phi)*math.cos(theta),0),shape(math.cos(phi)*math.sin(theta),1),shape(math.sin(phi),2)))
    vertices.append((0,0,size[2]/2))
    faces=[]
    for j in range(segments):
        k=(j+1)%segments
        faces.extend([(0,1+k,1+j),(len(vertices)-1,1+(rings-2)*segments+j,1+(rings-2)*segments+k)])
        for i in range(rings-2):
            base=1+i*segments
            faces.append((base+j,base+k,base+segments+k,base+segments+j))
    ob=mesh_obj(name,vertices,faces,m);ob.location=loc;ob.rotation_euler.y=tilt
    if m.name=="Navy woven upholstery":
        uv=ob.data.uv_layers.new()
        for loop in ob.data.loops:
            x,y,z=vertices[loop.vertex_index]
            uv.data[loop.index].uv=((y+.35*x)/.32,(z+.42*x)/.37)
    return ob
def tube_x(name,x0,x1,profile,m):
    vs=[(x,y,z) for x in (x0,x1) for y,z in profile];n=len(profile)
    fs=[(k,k+1,n+k+1,n+k) for k in range(n-1)]
    return mesh_obj(name,vs,fs,m)
def cabin_y(z):
    return 2.04*math.sqrt(max(.12,1-((z-1.15)/1.76)**2))
def window_section(x,side,wall,rim,seal):
    # Three molded surfaces around an unobstructed optical aperture.
    def point(t, rx, rz, depth):
        x1=x+rx*math.copysign(abs(math.cos(t))**.76,math.cos(t))
        z=1.24+rz*math.copysign(abs(math.sin(t))**.76,math.sin(t))
        return (x1,side*(cabin_y(z)+depth),z)
    rail("Inner window gasket",[point(t*math.tau/40,.179,.21,-.075) for t in range(40)],seal,.007,True)
    rail("Outer molded reveal",[point(t*math.tau/40,.237,.271,-.002) for t in range(40)],wall,.009,True)
    # Each wall tile surrounds a genuine oval aperture.
    N=64;angles=sorted(set([2*math.pi*k/N for k in range(N)]+[(math.atan2(dz,dx)%(2*math.pi)) for dx in [-.5,.5] for dz in [-.35,.35]]));N=len(angles)
    vs=[]
    for ring in (0,1,2,3):
        for t in angles:
            dx=math.cos(t);dz=math.sin(t)
            if ring==0:
                f=1/max(abs(dx)/.5,abs(dz)/.35);xx=x+dx*f;z=1.24+dz*f;offset=0
            else:
                rx,rz,offset=[(.235,.268,0),(.211,.244,-.027),(.177,.208,-.075)][ring-1]
                xx=x+rx*math.copysign(abs(dx)**.76,dx);z=1.24+rz*math.copysign(abs(dz)**.76,dz)
            vs.append((xx,side*(cabin_y(z)+offset),z))
    fs=[]
    for ring in range(3):
        for k in range(N):
            face=(ring*N+k,ring*N+(k+1)%N,(ring+1)*N+(k+1)%N,(ring+1)*N+k)
            fs.append(face if side>0 else face[::-1])
    ob=mesh_obj("Curved wall with open oval window",vs,fs,wall);ob.data.materials.append(rim)
    for f in ob.data.polygons:
        if f.index>=N:f.material_index=1
def fabric_texture(m):
    N=256;u,v=np.meshgrid(np.arange(N)/N,np.arange(N)/N)
    weave=.025*np.sin(2*np.pi*u*64)*np.cos(2*np.pi*v*64)+.012*np.sin(2*np.pi*v*32)
    rgba=np.ones((N,N,4),np.float32)
    rgba[:,:,:3]=np.clip(np.array([.12,.21,.28])[None,None,:]+weave[:,:,None]*1.55,0,1)
    im=bpy.data.images.new("Original woven textile",width=N,height=N,alpha=True)
    im.colorspace_settings.name="sRGB";im.pixels.foreach_set(rgba.ravel());im.pack()
    n=m.node_tree.nodes.new("ShaderNodeTexImage");n.image=im
    m.node_tree.links.new(n.outputs["Color"],m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
def carpet_texture(m):
    N=256;u,v=np.meshgrid(np.arange(N)/N,np.arange(N)/N)
    rng=np.random.default_rng(45)
    fleck=.012*rng.random((N,N))+.009*np.sin(u*2*np.pi*48)*np.sin(v*2*np.pi*48)
    rgba=np.ones((N,N,4),np.float32);rgba[:,:,:3]=np.clip(np.array([.11,.14,.17])[None,None,:]+fleck[:,:,None],0,1)
    im=bpy.data.images.new("Original carpet weave",width=N,height=N,alpha=True);im.colorspace_settings.name="sRGB";im.pixels.foreach_set(rgba.ravel());im.pack()
    tex=m.node_tree.nodes.new("ShaderNodeTexImage");tex.image=im;m.node_tree.links.new(tex.outputs["Color"],m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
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
        "Porcelain sidewall":((.78,.74,.66),0,.57),
        "Window reveal":((.60,.57,.51),0,.39),
        "Graphite rubber":((.029,.038,.043),0,.77),
        "Seat belt webbing":((.045,.10,.13),0,.86),
        "Cabin signage":((.32,.83,.62),0,.48,1.8),
        "Caution cap":((.6,.08,.032),0,.34),
        "Navy woven upholstery":((.035,.075,.12),0,.8),
        "Warm ivory headrest":((.44,.47,.45),0,.84),
        "Slate carpet":((.075,.095,.12),0,.92),
        "Satin aluminum":((.38,.42,.46),.65,.28),
        "Dark console":((.027,.045,.065),.15,.52),
        "LED warm":((1,.86,.72),0,.45,1.1),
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
    cloth=p["Navy woven upholstery"];dark=p["Dark console"];metal=p["Satin aluminum"]
    for sy in [-1,1]:
        rail("Seat support rail",[(x-.24,y+sy*width*.36,.05),(x-.20,y+sy*width*.36,.39),(x+.16,y+sy*width*.36,.47)],metal,.025)
    # Low-profile seat frame wraps the foam instead of reading as floating blocks.
    shell=p["Window reveal"] if not cockpit else dark
    cushion("Seat pan shell",(x,y,.519),(.62,width*.99,.115),shell,.48)
    cushion("Waterfall cushion",(x+.03,y,.588),(.60,width*.91,.158),cloth,.62)
    cushion("Back shell",(x-.342,y,1.018),(.118,width*.96,.875),shell,.57,-.10)
    cushion("Contoured back foam",(x-.247,y,1.017),(.152,width*.86,.72),cloth,.66,-.10)
    cushion("Removable headrest cover",(x-.31,y,1.43),(.18,width*.88,.244),p["Warm ivory headrest"],.64,-.10)
    for sy in (-1,1):
        span=sy*width
        cushion("Headrest side bolster",(x-.278,y+span*.32,1.43),(.17,width*.19,.202),cloth,.71,-.10)
        box("Track foot",(x-.14,y+span*.34,.047),(.245,.095,.076),metal,.01)
        rail("Armrest hinge and spar",[(x-.31,y+span*.53,.87),(x+.18,y+span*.53,.795)],metal,.023)
        box("Soft-touch armrest cap",(x-.034,y+span*.53,.835),(.405,.061,.054),dark,.015)
        rail("Seat cushion welt",[(x-.19,y+span*.426,.615),(x+.07,y+span*.43,.618),(x+.29,y+span*.37,.582)],p["Warm ivory headrest"],.003)
        rail("Back bolstered seam",[(x-.213,y+span*.35,.72),(x-.17,y+span*.37,1.03),(x-.239,y+span*.33,1.31)],dark,.003)
    if not cockpit:
        box("Lap belt left webbing",(x-.025,y-width*.22,.672),(.065,width*.39,.016),p["Seat belt webbing"],.003)
        box("Lap belt right webbing",(x-.025,y+width*.22,.672),(.065,width*.39,.016),p["Seat belt webbing"],.003)
        box("Brushed seat belt buckle",(x-.025,y,.684),(.072,.055,.025),metal,.006)
        rail("Seat pocket binding",[(x-.476,y-width*.35,.797),(x-.484,y,.79),(x-.476,y+width*.35,.797)],metal,.004)
        for dy in (-.123,.123):
            box("Tray hinge",(x-.454,y+dy,.825),(.034,.038,.025),metal,.004)
        box("Folded tray table",(x-.425,y,.99),(.055,width*.78,.34),p["Porcelain sidewall"],.025)
        box("Tray latch",(x-.46,y,1.16),(.025,.08,.035),dark,.006)
        cushion("Seat back pocket",(x-.435,y,.72),(.075,width*.76,.21),dark,.5)
def export_scene(s,name,loc,target,lens):
    # Export mesh only; cameras and area lights are recreated by the viewer.
    bpy.ops.object.select_all(action="DESELECT")
    selected=[o for o in s.objects if o.type in {"MESH","FONT","CURVE"}]
    for o in selected:o.select_set(True)
    bpy.context.view_layer.objects.active=selected[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+".glb")),export_format="GLB",use_selection=True,export_draco_mesh_compression_enable=False)
    bpy.ops.object.select_all(action="DESELECT");camera(loc,target,lens)
    s.render.engine="CYCLES";s.cycles.device="CPU";s.cycles.samples=64 if QUALITY=="studio" else 9
    s.cycles.use_denoising=os.environ.get("SKY_DENOISE","1")=="1"
    if not s.cycles.use_denoising:s.cycles.samples*=2
    s.render.resolution_x=1280 if QUALITY=="studio" else 960;s.render.resolution_y=800 if QUALITY=="studio" else 600
    s.render.resolution_percentage=100;s.render.image_settings.file_format="PNG";s.view_settings.view_transform="AgX"
    s.render.filepath=str(OUT/(name+".png"))
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(name+".blend")),compress=True);bpy.ops.render.render(write_still=True)
    return {"objects":sum(o.type=="MESH" for o in s.objects),"resolution":[s.render.resolution_x,s.render.resolution_y]}
print("Building interior geometry",flush=True)
s=reset();p=palette();fabric_texture(p["Navy woven upholstery"]);ivory=p["Porcelain sidewall"];carpet=p["Slate carpet"];led=p["LED warm"];carpet_texture(carpet)
box("Cabin floor",(0,0,-.08),(15,4.15,.16),carpet)
for side in (-1,1):
    box("Aisle floor light channel",(0,side*.405,.005),(14.8,.019,.011),p["Graphite rubber"],.003)
    for x in np.arange(-6.8,7.1,1.5):
        box("Emergency aisle marker",(x,side*.405,.013),(.17,.014,.007),p["Cabin signage"],.002)
box("Forward bulkhead",(7.4,0,1.25),(.18,3.5,2.5),ivory)
box("Forward galley door",(7.27,0,1.08),(.09,.83,2.15),p["Window reveal"],.018)
box("Forward exit sign",(7.16,0,2.27),(.06,.37,.12),p["Graphite rubber"],.01)
text_panel("Exit lettering","EXIT",(7.12,0,2.27),.075,p["Cabin signage"])
# Continuous curved shell with genuine openings; longitudinal ceiling panel.
tube_x("Curved ceiling",-7.5,7.5,[(y,2.68-.30*(abs(y)/1.45)**2) for y in np.linspace(-1.45,1.45,33)],ivory)
for side in [-1,1]:
    tube_x("Curved lower sidewall",-7.5,7.5,[(side*cabin_y(z),z) for z in np.linspace(0,.89,18)],ivory)
    tube_x("Curved upper sidewall",-7.5,7.5,[(side*cabin_y(z),z) for z in np.linspace(1.59,2.57,18)],ivory)
    for n in range(15):
        x=-7+n;window_section(x,side,ivory,p["Window reveal"],p["Graphite rubber"])
        box("Window shade handle",(x,side*(cabin_y(1.54)-.08),1.54),(.12,.035,.035),ivory,.012)
    for n in range(10):
        x=-6.75+n*1.5
        cushion("Contoured overhead bin",(x,side*1.40,2.26),(1.48,.89,.48),ivory,.55)
        box("Luggage bin latch",(x,side*.96,2.22),(.18,.045,.045),p["Satin aluminum"],.015)
        box("Passenger service panel",(x,side*.96,2.05),(.65,.18,.08),ivory,.02)
        for d in [-.15,0,.15]:
            cushion("Adjustable air nozzle",(x+d,side*1.025,2.012),(.056,.053,.028),p["Graphite rubber"],.73)
            box("Call button",(x+d,side*.894,2.007),(.022,.023,.012),p["Display amber"],.004)
            cushion("Reading light",(x+d,side*.96,2.005),(.065,.065,.035),led,.8)
    box("Indirect ceiling LED",(0,side*.90,2.48),(14.6,.045,.04),led,.01)
    for i in range(8):
        x=-5.1+i*1.50
        for yy in [.69,1.22,1.75]:seat(x,side*yy,p)
        light("Window daylight",(x,side*2.65,1.62),(x,0,.9),75,1.1,(.66,.80,1))
for x in [-4,0,4]:light("Cabin ceiling softbox",(x,0,2.39),(x,0,.5),105,2,(1,.89,.76))
cabin=export_scene(s,"cabin",(-6.9,0,1.75),(5.5,0,1.42),22)
# Additional actual window-seat render at the eye position used by web.
cam=s.camera;cam.location=(-3.05,1.66,1.34);aim(cam,(-3.0,3.6,1.20));cam.data.lens=24
# Keep the optical aperture open for the real-time renderer. Add an exterior
# only to this Blender shot, after the web GLB has been exported.
aircraft_path=os.environ.get("SKY_WINDOW_AIRCRAFT")
if aircraft_path:
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=aircraft_path)
    for ob in set(bpy.data.objects)-before:
        if ob.type=="MESH" and any(part in ob.name.lower() for part in ("swept wing","winglet","moving flap","moving aileron","nacelle","cowling","intake")):
            ob.location+=Vector((-2,0,-1.60))
        else:
            ob.hide_render=True
    world=s.world.node_tree
    sky=world.nodes.new("ShaderNodeTexSky");sky.sky_type="NISHITA";sky.sun_elevation=math.radians(16);sky.sun_rotation=math.radians(220);sky.altitude=10
    world.links.new(sky.outputs["Color"],world.nodes.get("Background").inputs["Color"])
s.render.filepath=str(OUT/"cabin-window.png")
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"cabin-window.blend"),compress=True)
bpy.ops.render.render(write_still=True)
print("Building interior geometry",flush=True)
s=reset();p=palette();fabric_texture(p["Navy woven upholstery"]);ivory=p["Porcelain sidewall"];dark=p["Dark console"];cyan=p["Display cyan"];amber=p["Display amber"]
box("Cockpit floor",(0,0,-.06),(6.0,3.65,.12),p["Slate carpet"]);box("Cockpit ceiling",(.1,0,2.45),(5.8,3.6,.16),ivory)
for side in [-1,1]:
    box("Sidewall",(0,side*1.80,.57),(5.8,.16,1.14),ivory)
    box("Upper sidewall",(0,side*1.80,2.18),(5.8,.16,.50),ivory)
    seat(-.8,side*.82,p,True)
    box("Side console",(.40,side*1.40,.82),(2.30,.42,.36),dark,.08)
    rail("Raked windshield outer post",[(2.82,side*1.65,1.43),(2.57,side*1.59,1.89),(2.24,side*1.48,2.37)],ivory,.075)
    rail("Side window frame",[(2.82,side*1.65,1.43),(.72,side*1.78,1.43),(.35,side*1.78,2.08),(2.24,side*1.48,2.37)],ivory,.055)
box("Main instrument housing",(1.75,0,.90),(.80,3.45,.83),dark,.14)
box("Glare shield",(1.30,0,1.34),(.78,3.52,.13),dark,.055)
box("Forward avionics recess",(1.14,0,1.255),(.16,1.05,.13),p["Graphite rubber"],.018)
box("Latch-type gear selector housing",(1.171,.88,1.257),(.085,.20,.14),p["Graphite rubber"],.01)
rail("Landing gear selector stem",[(1.12,.88,1.248),(1.04,.88,1.264)],p["Satin aluminum"],.012)
cushion("Landing gear wheel grip",(1.024,.88,1.267),(.062,.077,.055),p["Warm ivory headrest"],.75)
for yy in (-.312,0,.312):
    box("Autopilot LED readout",(1.043,yy,1.263),(.008,.122,.040),cyan,.002)
for yy in (-.22,.22):
    rail("Low-profile windshield wiper",[(2.65,yy,1.475),(2.53,yy*4.5,1.69)],p["Graphite rubber"],.012)

rail("Raked center windshield frame",[(2.72,0,1.43),(2.49,0,1.91),(2.24,0,2.37)],ivory,.055)
rail("Windshield header",[(2.24,-1.48,2.37),(2.24,0,2.37),(2.24,1.48,2.37)],ivory,.065)
box("Windshield sill",(2.66,0,1.43),(.18,3.42,.12),ivory,.03)
def screen(i,y):
    box("Screen bezel",(1.31,y,.96),(.12,.67,.55),p["Satin aluminum"],.035)
    # UV-mapped display plane is replaced by a live canvas in Three.js.
    name=["PFD_L","NAV","ENGINE","PFD_R"][i]
    ob=mesh_obj("LIVE_"+name,[(1.235,y-.294,.725),(1.235,y+.294,.725),(1.235,y+.294,1.195),(1.235,y-.294,1.195)],[(3,2,1,0)],p["Display blue"],False)
    uv=ob.data.uv_layers.new(name="ScreenUV")
    for loop in ob.data.loops:
        co=ob.data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=((y+.294-co.y)/.588,(co.z-.725)/.47)
    # Static Blender preview is a separate textured material (web replaces it).
    m=material("LIVE_"+name,(.025,.035,.045),0,.7)
    N=256;pix=np.ones((N,N,4),np.float32);pix[:,:,:3]=(.025,.045,.06)
    if name.startswith("PFD"):
        pix[30:128,52:204,:3]=(.32,.21,.10);pix[128:226,52:204,:3]=(.12,.40,.68)
        pix[126:130,52:204,:3]=(.9,.9,.9)
        for k in range(58,210,22):pix[k:k+2,104:152,:3]=(.8,.85,.9)
    elif name=="NAV":
        yy,xx=np.ogrid[:N,:N];rr=np.sqrt((xx-128)**2+(yy-116)**2)
        pix[(abs(rr-64)<1.2)|(abs(rr-94)<1.2),:3]=(.2,.55,.45)
        pix[42:212,126:130,:3]=(.3,.95,.65)
    else:
        yy,xx=np.ogrid[:N,:N]
        for x in (75,181):
            rr=np.sqrt((xx-x)**2+(yy-146)**2);pix[(abs(rr-43)<2)&(yy>116),:3]=(.25,.8,.55)
            pix[65:115,x-12:x+12,:3]=(.15,.58,.3)
    im=bpy.data.images.new("Preview "+name,width=N,height=N,alpha=True);im.colorspace_settings.name="sRGB";im.pixels.foreach_set(pix.ravel());im.pack()
    n=m.node_tree.nodes.new("ShaderNodeTexImage");n.image=im;pr=m.node_tree.nodes.get("Principled BSDF")
    m.node_tree.links.new(n.outputs["Color"],pr.inputs["Base Color"]);m.node_tree.links.new(n.outputs["Color"],pr.inputs["Emission Color"]);pr.inputs["Emission Strength"].default_value=1.5
    ob.data.materials[0]=m
for idx,y in enumerate([-1.27,-.49,.49,1.27]):screen(idx,y)
box("Center pedestal",(.15,0,.72),(1.60,.48,.55),dark,.08)
for side in [-1,1]:
    y=side*.82
    rail("Yoke column",[(.64,y,.32),(.65,y,.88),(.49,y,1.08)],dark,.045)
    rail("Sculpted yoke",[(.49,y-.24,1.20),(.49,y-.22,1.02),(.49,y, .96),(.49,y+.22,1.02),(.49,y+.24,1.20)],dark,.045)
    box("Yoke hub",(.47,y,1.04),(.12,.18,.15),p["Satin aluminum"],.025)
    for dy in [-.09,.09]:box("Yoke switch",(.43,y+dy,1.08),(.035,.045,.04),amber,.008)
    for dy in [-.16,0,.16]:box("Autopilot selector", (1.08,y+dy,1.29),(.12,.09,.08),p["Satin aluminum"],.015)
    for dx in [-.25,.05,.35]:box("Pedal",(.90+dx,y,.20),(.14,.18,.09),dark,.02)
for y in [-.11,.11]:
    box("Throttle lever",(.35,y,1.09),(.10,.08,.27),p["Satin aluminum"],.018)
    box("Throttle grip",(.35,y,1.24),(.19,.13,.08),dark,.025)
for y in (-.23,.23):
    rail("Pedestal side guide",[(-.54,y,.98),(.54,y,.98)],p["Satin aluminum"],.01)
for x in [-.3,0,.3,.6]:
    for y in [-.14,0,.14]:box("Switch",(x,y,1.006),(.065,.065,.035),cyan if x==.6 else p["Satin aluminum"],.009)
for side in (-1,1):
    y=side*.82
    for i in range(3):
        cushion("Mode control rotary knob",(1.066,y+(i-1)*.15,1.275),(.065,.075,.075),p["Graphite rubber"],.72)
        box("Mode annunciator",(1.026,y+(i-1)*.15,1.324),(.012,.049,.012),cyan,.003)
    rail("Chart holder",( (1.19,y-.17,1.416),(1.19,y+.17,1.416) ),p["Satin aluminum"],.009)
    box("Glare shield stitched lip",(1.01,y,1.359),(.045,1.39,.035),p["Graphite rubber"],.006)
for i in range(8):
    for j in range(4):
        box("Radio keypad key",(-.38+i*.075,(j-1.5)*.084,1.008),(.051,.059,.022),p["Graphite rubber"],.003)
for y in (-.2,.2):
    box("Throttle arc guide",(.39,y,.997),(.51,.035,.029),p["Satin aluminum"],.004)
box("Parking brake grip",(-.45,.21,1.069),(.09,.063,.071),p["Caution cap"],.012)
box("Overhead panel",(.6,0,2.30),(1.65,1.08,.16),dark,.06)
for i in range(6):
    for j in range(5):box("Overhead switch",(-.05+i*.24,-.40+j*.20,2.21),(.08,.07,.05),p["Satin aluminum"],.008)
light("Windshield daylight",(3.5,0,2.4),(0,0,.8),350,3,(.75,.86,1))
light("Cockpit fill",(-1.5,0,2.25),(1.3,0,1),100,2,(1,.85,.68))
cockpit=export_scene(s,"cockpit",(-.36,-.82,1.60),(2.10,-.63,1.38),22)
(OUT/"interior-manifest.json").write_text(json.dumps({"cabin":cabin,"cockpit":cockpit},indent=2))
