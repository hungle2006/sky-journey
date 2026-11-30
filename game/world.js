import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {sceneryState,profiles,terrainHeight} from './world-state.mjs';
function batch(root){
 root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),groups=new Map();
 root.traverse(o=>{if(!o.isMesh||Array.isArray(o.material))return;const k=o.material.uuid+"|"+Object.keys(o.geometry.attributes).sort().join(",")+"|"+Boolean(o.geometry.index);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)});
 for(const list of groups.values()){if(list.length<2)continue;const geos=list.map(o=>o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)));const geo=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());if(!geo)continue;root.add(new THREE.Mesh(geo,list[0].material));list.forEach(o=>o.removeFromParent())}
}
function runwayHalo(model){
 const positions=[],colors=[],size=[],center=new THREE.Vector3();
 model.updateMatrixWorld(true);
 const inverse=model.matrixWorld.clone().invert();
 model.traverse(o=>{
  const name=o.material?.name;
  if(!name?.startsWith("Airfield light -")||name.includes("threshold")||name.includes("runway end")||!o.name.toLowerCase().match(/lamp|lens|centerline/))return;
  center.copy(o.getWorldPosition(new THREE.Vector3())).applyMatrix4(inverse);
  positions.push(center.x,center.y+.07,center.z);
  const c=o.material.emissive;
  colors.push(c.r,c.g,c.b);
  size.push(name.includes("runway")?1.45:1);
 });
 const geo=new THREE.BufferGeometry();
 geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute("tint",new THREE.Float32BufferAttribute(colors,3));
 geo.setAttribute("lensSize",new THREE.Float32BufferAttribute(size,1));
 const material=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  uniforms:{strength:{value:0},renderHeight:{value:720},fogRange:{value:2100}},
  vertexShader:`
    attribute vec3 tint;
    attribute float lensSize;
    uniform float renderHeight;
    uniform float fogRange;
    varying vec3 color;
    varying float visibility;
    void main(){
      vec4 eye=modelViewMatrix*vec4(position,1.);
      float depth=-eye.z;
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(lensSize*renderHeight/max(depth,22.),1.5,12.);
      color=tint;
      visibility=1.-smoothstep(fogRange*.2,fogRange,depth);
    }`,
  fragmentShader:`
    uniform float strength;
    varying vec3 color;
    varying float visibility;
    void main(){
      float distanceFromCenter=length(gl_PointCoord-.5)*2.;
      float alpha=(1.-smoothstep(0.,1.,distanceFromCenter))*strength*visibility;
      gl_FragColor=vec4(color,alpha);
      #include <colorspace_fragment>
    }`
 });
 return new THREE.Points(geo,material);
}
function random(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function surfaceTexture(){
 const canvas=document.createElement("canvas");canvas.width=canvas.height=128;const ctx=canvas.getContext("2d"),im=ctx.createImageData(128,128),rng=random(710);
 for(let n=0;n<128*128;n++){const x=n%128,y=Math.floor(n/128);const v=Math.round(173+30*(.5+.5*Math.sin(x*.23+Math.sin(y*.15)*1.7)*Math.sin(y*.26))+rng()*29);im.data.set([v,v,Math.max(0,v-8),255],n*4)}ctx.putImageData(im,0,0);const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(180,180);t.anisotropy=2;return t;
}
function landscape(code){
 const profile=profiles[code]||profiles.DAD,rng=random([...code].reduce((s,c)=>s+c.charCodeAt(0),19)),group=new THREE.Group();
 const geo=new THREE.PlaneGeometry(4200,4200,128,128);geo.rotateX(-Math.PI/2);
 const pos=geo.attributes.position,colors=[],base=new THREE.Color(...profile.base),hill=new THREE.Color(...profile.hill),sand=new THREE.Color(.56,.50,.33),water=new THREE.Color(.09,.29,.41);
 for(let k=0;k<pos.count;k++){
  const x=pos.getX(k),z=pos.getZ(k),height=terrainHeight(x,z,profile.kind);
  const coast=profile.water&&z>780+170*Math.sin(x*.003);
  const c=coast?water.clone().lerp(new THREE.Color(.12,.38,.46),.25+.22*Math.sin(x*.009+z*.005)):base.clone().lerp(hill,Math.min(1,height/110));
  const shore=780+170*Math.sin(x*.003);if(profile.water&&!coast&&shore-z<55)c.lerp(sand,.70*(1-(shore-z)/55));
  if(!coast&&profile.kind==="alpine"&&height>155)c.lerp(new THREE.Color(.44,.45,.43),Math.min(.65,(height-155)/135));
  if(!coast){const broad=.87+.13*Math.sin(x*.014+Math.cos(z*.009)*2)*Math.cos(z*.011);const variation=broad*(.94+.08*rng());c.multiplyScalar(variation);const slope=Math.abs(terrainHeight(x+24,z,profile.kind)-terrainHeight(x-24,z,profile.kind))+Math.abs(terrainHeight(x,z+24,profile.kind)-terrainHeight(x,z-24,profile.kind));if(slope>15)c.lerp(new THREE.Color(.30,.32,.25),Math.min(.42,(slope-15)/85));if(profile.kind==="fields"&&Math.abs(z)>260)c.lerp(sand,Math.abs(Math.sin(x*.024)*Math.sin(z*.021))*.24)}
  // Keep grass below pavement to avoid coplanar runway z-fighting.
  pos.setY(k,coast?-.15:height-.09);colors.push(c.r,c.g,c.b);
 }
 geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 group.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,map:surfaceTexture()})));
 // Stylized settlements and vegetation are instanced, keeping draw calls low.
 const buildingCount=code==="JFK"?320:180,treeCount=360;
 const fc=document.createElement("canvas");fc.width=64;fc.height=128;const fctx=fc.getContext("2d");fctx.fillStyle="#bdc1ba";fctx.fillRect(0,0,64,128);
 for(let y=8;y<124;y+=16)for(let x=6;x<62;x+=16){fctx.fillStyle=(x+y)%3===0?"#8eaaa9":"#435a65";fctx.fillRect(x,y,9,9);fctx.fillStyle="#cbd4d2";fctx.fillRect(x,y+9,9,1)}
 const facade=new THREE.CanvasTexture(fc);facade.colorSpace=THREE.SRGBColorSpace;facade.anisotropy=2;
 const buildings=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0xc2c5be,map:facade,roughness:.83}),buildingCount);
 const roofGeo=code==="JFK"?new THREE.BoxGeometry(1,1,1):new THREE.ConeGeometry(.71,1,4);if(code!=="JFK")roofGeo.rotateY(Math.PI/4);
 const roofs=new THREE.InstancedMesh(roofGeo,new THREE.MeshStandardMaterial({color:0x5b6467,roughness:.85}),buildingCount);
 const trees=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0x3b633e,roughness:.95}),treeCount);
 const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.24,1,6),new THREE.MeshStandardMaterial({color:0x635443,roughness:.96}),treeCount);
 const dummy=new THREE.Object3D();
 for(let k=0;k<buildingCount;k++){
  const cell=k%6,cx=-1100+(cell%3)*1050,cz=-460-Math.floor(cell/3)*580;
  const x=cx+(rng()-.5)*640,z=cz+(rng()-.5)*230,w=8+rng()*20,d=8+rng()*18,h=code==="JFK"?10+rng()*65:5+rng()*16;
  const y=terrainHeight(x,z,profile.kind);dummy.position.set(x,y+h/2,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,0,0);dummy.updateMatrix();buildings.setMatrixAt(k,dummy.matrix);const tone=.73+rng()*.27;buildings.setColorAt(k,new THREE.Color(tone,tone*.98,tone*.93));
  const rh=code==="JFK"?1.1:Math.max(1.4,Math.min(w,d)*.22);dummy.position.y=y+h+rh*.5;dummy.scale.set(w*1.03,rh,d*1.03);dummy.updateMatrix();roofs.setMatrixAt(k,dummy.matrix);roofs.setColorAt(k,new THREE.Color().setRGB(.65+rng()*.35,.68+rng()*.29,.70+rng()*.25));
 }
 for(let k=0;k<treeCount;k++){
  const grove=k%9,gx=-1650+(grove%5)*810,gz=-850-Math.floor(grove/5)*640;const x=gx+(rng()-.5)*590,z=gz+(rng()-.5)*430,h=5+rng()*9;
  const y=terrainHeight(x,z,profile.kind);dummy.position.set(x,y+h*.18,z);dummy.scale.set(h*.4,h*.36,h*.4);dummy.updateMatrix();trunks.setMatrixAt(k,dummy.matrix);
  dummy.position.set(x,y+h*.69,z);dummy.scale.set(h*.32,h*.43,h*.32);dummy.updateMatrix();trees.setMatrixAt(k,dummy.matrix);trees.setColorAt(k,new THREE.Color().setRGB(.7+rng()*.3,.8+rng()*.2,.7+rng()*.3));
 }
 group.add(buildings,roofs,trunks,trees);group.userData.detail=[buildings,roofs,trunks,trees];return group;
}
export function createWorld(scene){
 const root=new THREE.Group(),airportRoot=new THREE.Group(),scenery=new THREE.Group();root.add(scenery,airportRoot);scene.add(root);
 const fog=new THREE.Fog(0xb2c9dc,180,2100);scene.fog=fog;
 let code=null,land=null,visual=null,lightLevel=-1,halo=null;
 const lightMaterials=new Set();
 const gear=new THREE.Group(),wheels=[];
 const shadowCanvas=document.createElement("canvas");shadowCanvas.width=shadowCanvas.height=128;const sc=shadowCanvas.getContext("2d");const gradient=sc.createRadialGradient(64,64,4,64,64,63);gradient.addColorStop(0,"rgba(0,0,0,.47)");gradient.addColorStop(.45,"rgba(0,0,0,.27)");gradient.addColorStop(1,"rgba(0,0,0,0)");sc.fillStyle=gradient;sc.fillRect(0,0,128,128);
 sc.save();sc.translate(64,64);sc.filter="blur(3px)";sc.fillStyle="rgba(0,0,0,.35)";sc.beginPath();sc.moveTo(48,0);sc.quadraticCurveTo(50,-4,37,-5);sc.lineTo(8,-5);sc.lineTo(-15,-41);sc.lineTo(-24,-41);sc.lineTo(-10,-5);sc.lineTo(-38,-5);sc.lineTo(-46,-17);sc.lineTo(-50,-17);sc.lineTo(-45,0);sc.lineTo(-50,17);sc.lineTo(-46,17);sc.lineTo(-38,5);sc.lineTo(-10,5);sc.lineTo(-24,41);sc.lineTo(-15,41);sc.lineTo(8,5);sc.lineTo(37,5);sc.quadraticCurveTo(50,4,48,0);sc.fill();sc.restore();
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(52,34),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));shadow.rotation.x=-Math.PI/2;shadow.renderOrder=2;scene.add(shadow);
 const tire=new THREE.MeshStandardMaterial({color:0x24292c,roughness:.82}),metal=new THREE.MeshStandardMaterial({color:0xa6afb5,metalness:.7,roughness:.33});
 for(const [x,z,nose] of [[-1.5,-2.9,false],[-1.5,2.9,false],[12.2,0,true]]){
  const pivot=new THREE.Group();pivot.position.set(x,-1.68,z);pivot.userData.fold=nose?0:(z<0?-1:1);gear.add(pivot);
  const strut=new THREE.Mesh(new THREE.CylinderGeometry(nose?.075:.12,nose?.10:.15,1.78,12),metal);strut.position.y=-.89;pivot.add(strut);
  const r=nose?.36:.49;
  for(const side of [-1,1]){
   const wheel=new THREE.Mesh(new THREE.CylinderGeometry(r,r,nose?.16:.25,20),tire);wheel.rotation.x=Math.PI/2;wheel.position.set(0,-2.50+r,side*(nose?.10:.18));const axle=new THREE.Group();axle.position.copy(wheel.position);wheel.position.set(0,0,0);axle.add(wheel);pivot.add(axle);wheels.push(axle);
  }
 }
 scene.add(gear);
 function setAirport(model){
  halo=runwayHalo(model);
  batch(model);
  model.add(halo);
  model.traverse(o=>{
   const mat=o.material;
   if(mat?.name.startsWith("Airfield light -"))lightMaterials.add(mat);
   if(mat?.name==="Runway asphalt"&&mat.map)mat.map.anisotropy=4;
  });
  airportRoot.add(model);
  document.body.dataset.airportLoaded="true";
  document.body.dataset.airfieldLightGroups=String(lightMaterials.size);
 }
 function change(codeNext){if(code===codeNext)return;code=codeNext;if(land){scenery.remove(land);land.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.material.map)o.material.map.dispose();o.material.dispose()}})}land=landscape(code);scenery.add(land)}
 return {setAirport,update(f,dt,view,lighting=0){
  if(Math.abs(lighting-lightLevel)>.015){
   lightLevel=lighting;
   for(const material of lightMaterials)material.emissiveIntensity=THREE.MathUtils.lerp(.12,3.4,lighting);
   document.body.dataset.airfieldLighting=lighting.toFixed(2);
  }
  if(halo){
   halo.visible=lighting>.20;
   halo.material.uniforms.strength.value=THREE.MathUtils.smoothstep(lighting,.18,1)*.82;
   halo.material.uniforms.renderHeight.value=Math.max(240,document.documentElement.clientHeight);
   halo.material.uniforms.fogRange.value=fog.far;
  }
  const st=sceneryState(f);change(st.code);
  if(!visual||visual.code!==st.code||f.phase==="gate"||(f.phase==="arrival"&&!Number.isFinite(f.landingVisual))){visual={...st}}
  else{const k=1-Math.exp(-dt*6);visual.x=THREE.MathUtils.lerp(visual.x,st.x,k);visual.z=THREE.MathUtils.lerp(visual.z,st.z,k);visual.yaw=THREE.MathUtils.lerp(visual.yaw,st.yaw,k);visual.groundY=THREE.MathUtils.lerp(visual.groundY,st.groundY,k);visual.gear=THREE.MathUtils.lerp(visual.gear,st.gear,k)}
  root.rotation.y=visual.yaw;
  root.position.set(-visual.x*Math.cos(visual.yaw)-visual.z*Math.sin(visual.yaw),visual.groundY,visual.x*Math.sin(visual.yaw)-visual.z*Math.cos(visual.yaw));root.visible=st.groundVisible;
  airportRoot.visible=st.groundVisible&&Math.abs(visual.x)<1650;
  if(land&&land.userData.detail){for(const m of land.userData.detail){m.userData.fullCount??=m.count;m.count=view==="aircraft"?m.userData.fullCount:Math.ceil(m.userData.fullCount*.45)}}
  gear.visible=view==="aircraft"&&visual.gear>.04;for(const pivot of gear.children){const fold=(1-visual.gear)*Math.PI*.48;pivot.rotation.x=pivot.userData.fold*fold;pivot.rotation.z=pivot.userData.fold?0:fold}gear.rotation.x=f.bank;gear.rotation.z=f.pitch;
  shadow.visible=st.groundVisible&&view==="aircraft"&&f.altitude<180;shadow.position.set(0,visual.groundY+.065,0);shadow.material.opacity=Math.max(0,1-f.altitude/180);shadow.scale.setScalar(1+Math.min(1,f.altitude/180)*.45);
  if(!f.paused&&f.active&&f.altitude<.5)for(const wheel of wheels)wheel.rotation.z+=dt*f.velocity*.04;
  document.body.dataset.groundTrack=[st.x,st.z].map(Math.round).join(",");document.body.dataset.scenery=st.code;document.body.dataset.ground=String(st.groundVisible);document.body.dataset.gear=visual.gear.toFixed(2);
  return {label:st.groundVisible?(profiles[st.code]||profiles.DAD).label:"Trên tầng mây",clouds:st.cloudVisible};
 }};
}
