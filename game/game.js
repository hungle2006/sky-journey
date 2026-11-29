import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createAtmosphere} from './atmosphere.js';
import {installInstruments} from './instruments.js';
import {ports,makeRoute,newFlight,startFlight,advance,phaseNames} from './flight.mjs';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createWorld} from './world.js';
import {createFlightAudio} from './audio.js';
const $=id=>document.getElementById(id);
for(const [code,city,country] of ports)for(const id of ["origin","destination"]){const o=document.createElement("option");o.value=code;o.textContent=code+" · "+city+" / "+country;$(id).append(o)}
$("destination").value="NRT";
$("panelToggle").onclick=()=>{const open=document.body.classList.toggle("panel-open");$("panelToggle").setAttribute("aria-expanded",String(open));$("panelToggle").textContent=open?"Thu gọn điều khiển":"Mở điều khiển"};
// Use a single real WebGL context; software drivers use a lower-cost framebuffer.
const qa=new URLSearchParams(location.search).has("qa");
const canvas=document.createElement("canvas");
let renderer;try{renderer=new THREE.WebGLRenderer({canvas,antialias:!qa&&!matchMedia("(max-width:800px)").matches,powerPreference:"high-performance"});}catch(e){$("status").textContent="Thiết bị không hỗ trợ WebGL 2";throw e}
const gl=renderer.getContext(),debug=gl.getExtension("WEBGL_debug_renderer_info");const adapter=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):"";const software=/swiftshader|llvmpipe|software/i.test(adapter);document.body.dataset.adapter=software?"software":"hardware-or-unknown";
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;$("viewport").append(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9bbddd);
const hemi=new THREE.HemisphereLight(0xe4f3ff,0x647184,.9);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffecd5,2.5);sun.position.set(45,65,-25);scene.add(sun);
const camera=new THREE.PerspectiveCamera(44,1,.035,3000);
const loader=new GLTFLoader(),models={};
const world=createWorld(scene);const audio=createFlightAudio();
const atmosphere=createAtmosphere(renderer,scene,sun,hemi);atmosphere.initialize();
let instruments=null;const wingView=new THREE.Group();scene.add(wingView);wingView.visible=false;
const interiorLight=new THREE.PointLight(0xffe6cf,2.2,18,2);interiorLight.position.set(-2,2.05,.30);scene.add(interiorLight);interiorLight.visible=false;
let view="aircraft",yaw=.92,elev=.2,dist=61,lookYaw=0,lookPitch=0,flight=newFlight(makeRoute("DAD","NRT")),viewToken=0;
const pending={},fans=[],surfaces=[],lamps=[];let simTime=0,uiClock=0;
const small=matchMedia("(max-width:800px)");
let stamps=[];try{stamps=JSON.parse(localStorage.getItem("sky-stamps")||"[]");if(!Array.isArray(stamps))stamps=[]}catch{}
const keys=new Set(), clamp=THREE.MathUtils.clamp;
function route(){
 const a=ports.find(p=>p[0]===$("origin").value),b=ports.find(p=>p[0]===$("destination").value);
 $("fromCode").textContent=a[0];$("fromName").textContent=a[1];$("toCode").textContent=b[0];$("toName").textContent=b[1];
 if(a===b){$("routeDistance").textContent="Chọn hai sân bay khác nhau";$("start").disabled=true;return false}
 if(!flight.active){const wasAuto=flight.auto;flight=newFlight(makeRoute(a[0],b[0]));flight.auto=wasAuto;}
 $("routeDistance").textContent=Math.round(flight.route.distance).toLocaleString("vi-VN")+" km · đường tròn lớn";
 $("start").disabled=!models.aircraft;return true
}
function updateHUD(){
 const f=flight;$("phase").textContent=phaseNames[f.phase];$("alt").textContent=Math.round(f.altitude).toLocaleString("vi-VN")+" m";
 $("speed").textContent=Math.round(f.velocity)+" km/h";$("percent").textContent=Math.floor(f.progress*100)+"%";$("progress").style.width=f.progress*100+"%";
 $("eta").textContent=f.eta==null?"—":Math.floor(f.eta/60)+"h "+Math.round(f.eta%60)+"m";
 $("heading").textContent=String(Math.round(f.heading)%360).padStart(3,"0")+"°";
 $("position").textContent=f.position.lat.toFixed(2)+"°, "+f.position.lon.toFixed(2)+"°";
 $("stamps").textContent=stamps.length+" / 6";document.body.dataset.phase=f.phase;
}
function windowSection(model){
 // Clone just the visible seat neighborhood before batching the full cabin.
 // Keep long shell/floor/ceiling surfaces intersecting this volume.
 model.updateMatrixWorld(true);const section=new THREE.Group(),bounds=new THREE.Box3(),inv=model.matrixWorld.clone().invert();let all=0,kept=0;
 model.traverse(o=>{if(!o.isMesh)return;all++;bounds.setFromObject(o);
 if(bounds.max.x<-5.3||bounds.min.x>-.8||bounds.min.z>-.35)return;
 const mesh=new THREE.Mesh(o.geometry,o.material);mesh.name=o.name;mesh.matrix.copy(inv).multiply(o.matrixWorld);mesh.matrixAutoUpdate=false;section.add(mesh);kept++;});
 section.updateMatrixWorld(true);optimizeCabin(section,false);section.visible=false;scene.add(section);models.window=section;
 document.body.dataset.windowSourceMeshes=String(kept);document.body.dataset.cabinSourceMeshes=String(all);
}
function optimizeCabin(model,report=true){
 // Bake static meshes by identical material and compatible attribute layout.
 // Preserve mixed material meshes and named interactive geometry.
 model.updateMatrixWorld(true);const groups=new Map(),rootInverse=model.matrixWorld.clone().invert();
 model.traverse(o=>{if(!o.isMesh||Array.isArray(o.material)||!o.geometry||/shade|tray latch/i.test(o.name))return;
 const attrs=Object.keys(o.geometry.attributes).sort().join(",");const key=o.material.uuid+"|"+attrs+"|"+Boolean(o.geometry.index)+"|"+Math.floor(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x/3);
 if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o)});
 let removed=0;
 for(const list of groups.values()){if(list.length<2)continue;const copies=list.map(o=>o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(rootInverse,o.matrixWorld)));
 const merged=mergeGeometries(copies,false);copies.forEach(x=>x.dispose());if(!merged)continue;
 const m=new THREE.Mesh(merged,list[0].material);m.name="Batched cabin surfaces";model.add(m);
 for(const o of list){o.removeFromParent();removed++}}
 if(report)document.body.dataset.cabinBatched=String(removed);return model;
}
function batchAircraft(model){
 // Batch only stationary opaque meshes; fan pivots and translucent surfaces stay independent.
 model.updateMatrixWorld(true);const inv=model.matrixWorld.clone().invert(),groups=new Map();let before=0,removed=0;
 model.traverse(o=>{if(!o.isMesh)return;before++;if(!o.geometry||Array.isArray(o.material)||o.material.transparent||o.material.transmission>0)return;
 for(let p=o;p&&p!==model;p=p.parent)if(fans.includes(p)||surfaces.some(s=>s.pivot===p)||lamps.some(l=>l.mesh===p))return;
 const key=o.material.uuid+"|"+Object.keys(o.geometry.attributes).sort().join(",")+"|"+Boolean(o.geometry.index);
 if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o)});
 for(const list of groups.values()){if(list.length<2)continue;
 const copies=list.map(o=>o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)));
 const merged=mergeGeometries(copies,false);copies.forEach(x=>x.dispose());if(!merged)continue;
 merged.computeBoundingSphere();const mesh=new THREE.Mesh(merged,list[0].material);mesh.name="Static aircraft / "+list[0].material.name;model.add(mesh);
 for(const o of list)o.removeFromParent();removed+=list.length-1;}
 document.body.dataset.aircraftMeshesBefore=String(before);document.body.dataset.aircraftMeshesAfter=String(before-removed);
}
function prepareAircraft(model){
 model.updateMatrixWorld(true);const blades=[[],[]],moving=[];
 model.traverse(o=>{if(!o.isMesh)return;
 if(/Main.swept.wing|Upturned.winglet|Navigation.lamp/.test(o.name)){const copy=new THREE.Mesh(o.geometry,o.material);copy.matrix.copy(o.matrixWorld);copy.matrixAutoUpdate=false;wingView.add(copy)}
 if(/Moving.flap|Moving.aileron/.test(o.name))moving.push(o);
 if(/Navigation.lamp|Wing.strobe|Beacon.upper|Beacon.lower/.test(o.name)&&!Array.isArray(o.material)){o.material=o.material.clone();const c=o.material.color.clone();o.material.emissive.copy(c);o.material.emissiveIntensity=.45;lamps.push({mesh:o,flash:/strobe|beacon/i.test(o.name)})}
 if(/Swept.fan.blade|Fan.spinner/.test(o.name)){const center=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());blades[center.z<0?0:1].push(o)}});
 for(let j=0;j<2;j++){if(!blades[j].length)continue;const pivot=new THREE.Group();pivot.position.set(4.04,-2.15,j===0?-5:5);model.add(pivot);pivot.updateMatrixWorld(true);for(const blade of blades[j])pivot.attach(blade);fans.push(pivot)}
 for(const o of moving){
 const center=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()),sign=Math.sign(center.z)||1,flap=/flap/i.test(o.name);
 const p1=flap?new THREE.Vector3(3.8-7*.7225,-.4,sign*4.8):new THREE.Vector3(.7-4.4*.7225,.05,sign*10.2);
 const p2=flap?new THREE.Vector3(.7-4.4*.7225,.05,sign*10.2):new THREE.Vector3(-2.9-1.6*.7225,.75,sign*16.8);
 const axis=p2.clone().sub(p1).normalize(),pivot=new THREE.Group();pivot.position.copy(p1);model.add(pivot);pivot.updateMatrixWorld(true);pivot.attach(o);
 const windowPivot=new THREE.Group();windowPivot.position.copy(p1);wingView.add(windowPivot);const copy=new THREE.Mesh(o.geometry,o.material);copy.position.copy(o.position);copy.quaternion.copy(o.quaternion);copy.scale.copy(o.scale);windowPivot.add(copy);
 surfaces.push({pivot,windowPivot,axis,sign,flap,angle:0});
 }
 document.body.dataset.surfaceCount=String(surfaces.length);document.body.dataset.fanGroups=String(fans.length);wingView.position.set(-2,-1.6,0);batchAircraft(model);
}
async function loadModel(name){
 if(models[name])return models[name];if(pending[name])return pending[name];
 pending[name]=loader.loadAsync("./assets/"+name+".glb").then(result=>{const m=result.scene;m.visible=false;scene.add(m);models[name]=m;
 if(name==="aircraft")prepareAircraft(m);
 if(name==="cabin"){windowSection(m);optimizeCabin(m)}
 if(name==="cockpit"){instruments=installInstruments(m);document.body.dataset.instruments=String(instruments.count)}
 return m;}).catch(e=>{delete pending[name];throw e});return pending[name];
}
async function show(v){
 const token=++viewToken,name=v;document.body.dataset.viewLoading=v;
 $("status").textContent="Đang tải góc nhìn…";
 try{await loadModel(name==="window"?"cabin":name);if(token!==viewToken)return;view=v;lookYaw=lookPitch=0;
 for(const [n,m] of Object.entries(models))m.visible=n===name;wingView.visible=v==="window";interiorLight.visible=v!=="aircraft";atmosphere.setView(v);
 document.body.dataset.view=v;document.body.dataset.renderedView="";document.body.dataset.viewLoading="";$("status").textContent="3D sẵn sàng";
 document.querySelectorAll(".cameraBar button[data-view]").forEach(b=>{b.classList.toggle("selected",b.dataset.view===v);b.setAttribute("aria-pressed",String(b.dataset.view===v))});
 $("cameraLabel").textContent={aircraft:"EXTERIOR / 3D REALTIME",cabin:"CABIN / 3D REALTIME",window:"WINDOW SEAT / 3D REALTIME",cockpit:"COCKPIT / 3D REALTIME"}[v];
 }catch(e){if(token===viewToken){$("status").textContent="Không tải được cảnh · chọn lại để thử";document.body.dataset.viewLoading="";}console.warn(e)}
}
for(const b of document.querySelectorAll(".cameraBar button[data-view]"))b.addEventListener("click",()=>show(b.dataset.view));
for(const id of ["origin","destination"])$(id).addEventListener("change",route);
$("start").onclick=()=>{if(flight.active||!route())return;startFlight(flight);$("pause").textContent="Tạm dừng";$("origin").disabled=$("destination").disabled=true;$("start").disabled=true;$("cancelFlight").disabled=false;if(small.matches&&document.body.classList.contains("panel-open"))$("panelToggle").click();updateHUD()};
$("auto").onclick=()=>{flight.auto=!flight.auto;$("auto").textContent="Tự động: "+(flight.auto?"Bật":"Tắt")};
$("pause").onclick=()=>{if(!flight.active)return;flight.paused=!flight.paused;$("pause").textContent=flight.paused?"Tiếp tục":"Tạm dừng"};
$("cancelFlight").onclick=()=>{const auto=flight.auto;flight=newFlight(flight.route);flight.auto=auto;$("origin").disabled=$("destination").disabled=false;$("start").disabled=false;$("cancelFlight").disabled=true;$("pause").textContent="Tạm dừng";updateHUD()};
$("sound").onclick=async()=>{try{if(audio.enabled)audio.disable();else await audio.enable();$("sound").textContent=audio.enabled?"Âm thanh: Bật":"Âm thanh: Tắt";$("sound").setAttribute("aria-pressed",String(audio.enabled))}catch(e){$("status").textContent="Không hỗ trợ âm thanh";console.warn(e)}};
$("hudToggle").onclick=()=>{const hidden=document.body.classList.toggle("hud-hidden");$("hudToggle").setAttribute("aria-pressed",String(hidden));$("hudToggle").textContent=hidden?"Hiện HUD":"Ẩn HUD"};
$("quality").onchange=()=>{const q=Number($("quality").value);document.body.dataset.quality=String(q);renderer.setPixelRatio(Math.min(devicePixelRatio,q));atmosphere.setQuality(q);const box=$("viewport");renderer.setSize(box.clientWidth,box.clientHeight,false)};
for(const id of ["period","weather"])$(id).onchange=()=>atmosphere.setPreset($("period").value,$("weather").value);
addEventListener("keydown",e=>{if(["INPUT","SELECT","TEXTAREA"].includes(document.activeElement.tagName))return;if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyW","KeyS"].includes(e.code)){keys.add(e.code);e.preventDefault()}});addEventListener("keyup",e=>keys.delete(e.code));addEventListener("blur",()=>keys.clear());
for(const b of document.querySelectorAll("[data-key]")){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.key)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(b.dataset.key)}
let drag=null;const el=renderer.domElement;
el.onpointerdown=e=>{drag=[e.clientX,e.clientY];el.setPointerCapture(e.pointerId)};
el.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];if(view==="aircraft"){yaw-=dx*.006;elev=clamp(elev+dy*.005,.05,1.0)}else{lookYaw=clamp(lookYaw-dx*.004,-.38,.38);lookPitch=clamp(lookPitch-dy*.004,-.22,.22)}drag=[e.clientX,e.clientY]};
el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>drag=null;
el.addEventListener("wheel",e=>{if(view==="aircraft"){dist=clamp(dist+e.deltaY*.04,40,100);e.preventDefault()}},{passive:false});
new ResizeObserver(()=>{const box=$("viewport");camera.aspect=box.clientWidth/Math.max(1,box.clientHeight);camera.updateProjectionMatrix();renderer.setSize(box.clientWidth,box.clientHeight,false)}).observe($("viewport"));
route();updateHUD();$("quality").value=small.matches||software?".75":"1";$("quality").onchange();
try{await Promise.all([loadModel("aircraft"),loader.loadAsync("./assets/airport.glb").then(x=>world.setAirport(x.scene))]);await show("aircraft");$("start").disabled=false;world.update(flight,0,view);document.body.dataset.assetsReady="true"}catch(e){$("status").textContent="Lỗi tải máy bay · hãy tải lại trang";console.warn(e)}
let last=performance.now();let perfClock=0,perfFrames=0,slowWindows=0;
let capture=false,frameId=0,fence=null;
// Diagnostic captures preserve the last real frame and drain outstanding GPU work.
// Only enabled on an explicit QA URL; not used for regular user sessions.
if(qa)window.skyCapture={freeze(){capture=true;cancelAnimationFrame(frameId);gl.finish();if(fence){gl.deleteSync(fence);fence=null}return {...document.body.dataset}},resume(){if(!capture)return;capture=false;last=performance.now();frameId=requestAnimationFrame(frame)}};

const target=new THREE.Vector3(),direction=new THREE.Vector3();
function frame(now){if(capture)return;frameId=requestAnimationFrame(frame);if(fence){const wait=gl.clientWaitSync(fence,0,0);if(wait===gl.TIMEOUT_EXPIRED)return;gl.deleteSync(fence);fence=null}const realDt=Math.max(0,(now-last)/1000);const dt=Math.min(.1,realDt);last=now;
 const f=flight;
 if(f.active&&!f.paused){
  const factor=Number($("rate").value),wasActive=f.active;
  const controls={throttle:Number(keys.has("KeyW"))-Number(keys.has("KeyS")),pitch:Number(keys.has("ArrowUp"))-Number(keys.has("ArrowDown")),bank:Number(keys.has("ArrowLeft"))-Number(keys.has("ArrowRight"))};
  advance(f,Math.min(.5,realDt)*120*factor,controls);simTime+=dt;
  if(wasActive&&!f.active&&f.phase==="arrival"){const code=f.route.to;if(!stamps.includes(code)){stamps.push(code);try{localStorage.setItem("sky-stamps",JSON.stringify(stamps))}catch{}}$("origin").disabled=$("destination").disabled=false;$("start").disabled=false;$("cancelFlight").disabled=true;updateHUD()}
 }
 audio.update(f,view);const environment=world.update(f,dt,view);atmosphere.setAltitude(f.altitude);if(!f.paused)atmosphere.update(dt,f.active?Math.min(8,Number($("rate").value)):1);
 uiClock+=dt;if(uiClock>.1){updateHUD();$("sceneryLabel").textContent=environment.label;uiClock=0}
 if(models.aircraft){for(const s of surfaces){const target=s.flap?(f.phase==="approach"?.38:f.phase==="takeoff"?.20:0):f.bank*.65;s.angle=THREE.MathUtils.lerp(s.angle,target,1-Math.exp(-dt*4));s.pivot.quaternion.setFromAxisAngle(s.axis,s.flap?s.sign*s.angle:s.angle);s.windowPivot.quaternion.copy(s.pivot.quaternion)}document.body.dataset.flapAngle=String(Math.max(0,...surfaces.filter(s=>s.flap).map(s=>s.angle)));for(const l of lamps)l.mesh.material.emissiveIntensity=l.flash?(Math.sin(now*.008)>.92?4:.08):($("period").value==="night"?2.3:.55);models.aircraft.rotation.x=f.bank;models.aircraft.rotation.z=f.pitch;for(const fan of fans){if(!f.paused&&f.active)fan.rotation.x=(fan.rotation.x+dt*(2+f.throttle*28))%(Math.PI*2)}}
 if(view==="aircraft"){camera.fov=f.phase==="cruise"?39:44;const fit=Math.max(1,1.14/Math.max(.4,camera.aspect));const radius=dist*fit;camera.position.set(radius*Math.cos(elev)*Math.cos(yaw),radius*Math.sin(elev),radius*Math.cos(elev)*Math.sin(yaw));target.set(0,f.phase==="cruise"?1.8:0,0)}
 else if(view==="cabin"){camera.fov=70;camera.position.set(-6.9,1.75,0);target.set(5.5,1.42,0)}
 else if(view==="window"){camera.fov=67;camera.position.set(-3.10,1.37,-1.26);target.set(-3.0,1.16,-3.6)}
 else{camera.fov=68;camera.position.set(-.48,1.60,.82);target.set(2.10,.98,.63)}
 if(view!=="aircraft"){direction.copy(target).sub(camera.position).normalize();direction.applyAxisAngle(new THREE.Vector3(0,1,0),lookYaw);direction.y+=lookPitch;target.copy(camera.position).add(direction)}
 camera.lookAt(target);
 if(instruments&&view==="cockpit"){instruments.update(dt,f);document.body.dataset.instrumentSpeed=String(Math.round(f.velocity/1.852));}
 camera.updateProjectionMatrix();camera.updateMatrixWorld();atmosphere.renderBackground(camera,dt);renderer.render(scene,camera);if(software){fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}document.body.dataset.renderedView=view;document.body.dataset.frame=String((Number(document.body.dataset.frame)||0)+1);if(document.body.dataset.assetsReady==="true")document.body.dataset.ready="true";document.body.dataset.drawCalls=String(renderer.info.render.calls);document.body.dataset.triangles=String(renderer.info.render.triangles);perfClock+=realDt;perfFrames++;if(perfClock>=1){const fps=Math.round(perfFrames/perfClock);document.body.dataset.fps=String(fps);$("perf").textContent=fps+" FPS · "+renderer.info.render.calls+" draw calls";if($("adaptive").checked&&document.visibilityState==="visible"){slowWindows=fps<23?slowWindows+1:0;if(slowWindows>=3&&Number($("quality").value)>.75){$("quality").value=Number($("quality").value)>1?"1":".75";$("quality").onchange();slowWindows=0;document.body.dataset.adaptiveReduced="true"}}perfClock=0;perfFrames=0;}
}
frameId=requestAnimationFrame(frame);
