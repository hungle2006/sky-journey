import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createAtmosphere} from './atmosphere.js';
import {installInstruments} from './instruments.js';
const $=id=>document.getElementById(id);
const ports=[["DAD","Đà Nẵng","Việt Nam"],["NRT","Tokyo","Nhật Bản"],["CDG","Paris","Pháp"],["ZRH","Zurich","Thụy Sĩ"],["JFK","New York","Hoa Kỳ"],["OSL","Oslo","Na Uy"]];
for(const [code,city,country] of ports)for(const id of ["origin","destination"]){const o=document.createElement("option");o.value=code;o.textContent=code+" · "+city+" / "+country;$(id).append(o)}
$("destination").value="NRT";
$("panelToggle").onclick=()=>{const open=document.body.classList.toggle("panel-open");$("panelToggle").setAttribute("aria-expanded",String(open));$("panelToggle").textContent=open?"Thu gọn điều khiển":"Mở điều khiển"};
let renderer;try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});}catch(e){$("status").textContent="Thiết bị không hỗ trợ WebGL 2";throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;$("viewport").append(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9bbddd);
scene.add(new THREE.HemisphereLight(0xe4f3ff,0x647184,.9));
const sun=new THREE.DirectionalLight(0xffecd5,2.5);sun.position.set(45,65,-25);scene.add(sun);
const camera=new THREE.PerspectiveCamera(44,1,.035,900);
const loader=new GLTFLoader(),models={};
const atmosphere=createAtmosphere(renderer,scene);
let instruments=null;const wingView=new THREE.Group();scene.add(wingView);wingView.visible=false;
const interiorLight=new THREE.PointLight(0xffe4bd,9,18,2);interiorLight.position.set(-2,2.2,0);scene.add(interiorLight);interiorLight.visible=false;
let view="aircraft",yaw=.92,elev=.2,dist=61,auto=true,paused=false,active=false,progress=0,velocity=0,altitude=0,pitch=0,bank=0,throttle=.75;
let stamps=[];try{stamps=JSON.parse(localStorage.getItem("sky-stamps")||"[]");if(!Array.isArray(stamps))stamps=[]}catch{}
const keys=new Set(), clamp=THREE.MathUtils.clamp;
function route(){const a=ports.find(p=>p[0]===$("origin").value),b=ports.find(p=>p[0]===$("destination").value);$("fromCode").textContent=a[0];$("fromName").textContent=a[1];$("toCode").textContent=b[0];$("toName").textContent=b[1];}
function show(v){view=v;for(const [n,m] of Object.entries(models))m.visible=n===(v==="window"?"cabin":v);wingView.visible=v==="window";interiorLight.visible=v!=="aircraft";atmosphere.setView(v);document.body.dataset.view=v;document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("selected",b.dataset.view===v));$("cameraLabel").textContent={aircraft:"EXTERIOR / 3D REALTIME",cabin:"CABIN / 3D REALTIME",window:"WINDOW SEAT / 3D REALTIME",cockpit:"COCKPIT / 3D REALTIME"}[v];}
for(const b of document.querySelectorAll("[data-view]"))b.addEventListener("click",()=>show(b.dataset.view));
for(const id of ["origin","destination"])$(id).addEventListener("change",route);
$("start").onclick=()=>{if($("origin").value===$("destination").value){$("phase").textContent="Chọn hai sân bay khác nhau";return}active=true;paused=false;progress=0;velocity=0;altitude=0;pitch=bank=0;throttle=.75;$("pause").textContent="Tạm dừng";$("origin").disabled=$("destination").disabled=true;route();};
$("auto").onclick=()=>{auto=!auto;$("auto").textContent="Tự động: "+(auto?"Bật":"Tắt")};
$("pause").onclick=()=>{paused=!paused;$("pause").textContent=paused?"Tiếp tục":"Tạm dừng"};
addEventListener("keydown",e=>{if(["INPUT","SELECT","BUTTON"].includes(document.activeElement.tagName))return;if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyW","KeyS"].includes(e.code)){keys.add(e.code);e.preventDefault()}});addEventListener("keyup",e=>keys.delete(e.code));addEventListener("blur",()=>keys.clear());
for(const b of document.querySelectorAll("[data-key]")){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.key)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(b.dataset.key)}
let drag=null;const el=renderer.domElement;
el.onpointerdown=e=>{drag=[e.clientX,e.clientY];el.setPointerCapture(e.pointerId)};
el.onpointermove=e=>{if(!drag||view!=="aircraft")return;yaw-=(e.clientX-drag[0])*.006;elev=clamp(elev+(e.clientY-drag[1])*.005,.05,1.0);drag=[e.clientX,e.clientY]};
el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>drag=null;
el.addEventListener("wheel",e=>{if(view==="aircraft"){dist=clamp(dist+e.deltaY*.04,40,100);e.preventDefault()}},{passive:false});
new ResizeObserver(()=>{const box=$("viewport");camera.aspect=box.clientWidth/Math.max(1,box.clientHeight);camera.updateProjectionMatrix();renderer.setSize(box.clientWidth,box.clientHeight,false)}).observe($("viewport"));
route();$("stamps").textContent=stamps.length+" / 6";
try{await Promise.all(["aircraft","cabin","cockpit"].map(async n=>{const g=await loader.loadAsync("./assets/"+n+".glb");models[n]=g.scene;g.scene.visible=false;scene.add(g.scene)}));models.aircraft.updateMatrixWorld(true);models.aircraft.traverse(o=>{if(o.isMesh&&/Main.swept.wing|Upturned.winglet|Navigation.lamp/.test(o.name)){const copy=new THREE.Mesh(o.geometry,o.material);copy.matrix.copy(o.matrixWorld);copy.matrixAutoUpdate=false;wingView.add(copy)}});wingView.position.set(-2,-1.6,0);instruments=installInstruments(models.cockpit);document.body.dataset.instruments=String(instruments.count);show(view);$("status").textContent="3D sẵn sàng";$("start").disabled=false;document.body.dataset.ready="true"}catch(e){$("status").textContent="Lỗi tải tài nguyên 3D";console.error(e)}
let last=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.08,(now-last)/1000);last=now;
if(active&&!paused){const factor=Number($("rate").value);if(!auto){if(keys.has("KeyW"))throttle=clamp(throttle+dt*.3,.15,1);if(keys.has("KeyS"))throttle=clamp(throttle-dt*.3,.15,1);pitch=THREE.MathUtils.lerp(pitch,(Number(keys.has("ArrowUp"))-Number(keys.has("ArrowDown")))*.18,dt*3);bank=THREE.MathUtils.lerp(bank,(Number(keys.has("ArrowLeft"))-Number(keys.has("ArrowRight")))*.38,dt*3)}else{pitch=Math.sin(now*.0004)*.018;bank=Math.sin(now*.00035)*.045}
progress=clamp(progress+dt*factor/100*(auto?1:throttle/.75),0,1);
const phase=progress<.16?"Đang cất cánh":progress<.84?"Đang bay hành trình":progress<1?"Đang hạ độ cao":"Đã đến nơi";$("phase").textContent=phase;
const f=Math.min(1,progress/.16,(1-progress)/.16);altitude=Math.max(0,10500*f+(!auto?pitch*600*f:0));velocity=(250+600*f)*(auto?1:throttle/.75)*Math.min(1,(1-progress)/.025);
if(progress===1){active=false;$("origin").disabled=$("destination").disabled=false;const code=$("destination").value;if(!stamps.includes(code)){stamps.push(code);try{localStorage.setItem("sky-stamps",JSON.stringify(stamps))}catch{}}}
$("alt").textContent=Math.round(altitude).toLocaleString("vi-VN")+" m";$("speed").textContent=Math.round(velocity)+" km/h";$("percent").textContent=Math.floor(progress*100)+"%";$("progress").style.width=progress*100+"%";$("stamps").textContent=stamps.length+" / 6";
atmosphere.update(dt,factor)}
if(models.aircraft){models.aircraft.rotation.x=bank;models.aircraft.rotation.z=pitch}
if(view==="aircraft"){camera.fov=44;camera.position.set(dist*Math.cos(elev)*Math.cos(yaw),dist*Math.sin(elev),dist*Math.cos(elev)*Math.sin(yaw));camera.lookAt(0,0,0)}
else if(view==="cabin"){camera.fov=70;camera.position.set(-6.9,1.75,0);camera.lookAt(5.5,1.42,0)}
else if(view==="window"){camera.fov=64;camera.position.set(-3.05,1.34,-1.66);camera.lookAt(-3.0,1.20,-3.6)}
else{camera.fov=68;camera.position.set(-.36,1.60,.82);camera.lookAt(2.10,1.38,.63)}
if(instruments&&view==="cockpit"){instruments.update(dt,{velocity,altitude,pitch,bank,progress,throttle});document.body.dataset.instrumentSpeed=String(Math.round(velocity/1.852));}
camera.updateProjectionMatrix();renderer.render(scene,camera);document.body.dataset.drawCalls=String(renderer.info.render.calls)}
requestAnimationFrame(frame);
