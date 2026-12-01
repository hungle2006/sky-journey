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
function district(profile,x,z){
 const side=Math.sign(z),row=Math.abs(z);
 const waterfront=profile.water&&side===1;
 return Math.abs(x)<(waterfront?1220:1600)&&row>310&&row<(waterfront?810:990);
}
function gable(){
 const vertices=[-.5,0,-.5,.5,0,-.5,0,1,-.5,-.5,0,.5,.5,0,.5,0,1,.5];
 const geo=new THREE.BufferGeometry();
 geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
 geo.setIndex([0,2,1,3,4,5,0,3,5,0,5,2,1,2,5,1,5,4,0,1,4,0,4,3]);
 const flat=geo.toNonIndexed();geo.dispose();flat.computeVertexNormals();return flat;
}
function streets(group,profile){
 const vertices=[];
 function strip(x,z,endX,endZ,width){
  const length=Math.hypot(endX-x,endZ-z),segments=Math.max(1,Math.ceil(length/25));
  const dx=(endX-x)/segments,dz=(endZ-z)/segments,nx=-(endZ-z)/length*width/2,nz=(endX-x)/length*width/2;
  const point=(i,side)=>{
   const px=x+i*dx+side*nx,pz=z+i*dz+side*nz;
   vertices.push(px,terrainHeight(px,pz,profile.kind)+.36,pz);
  };
  for(let i=0;i<segments;i++){point(i,-1);point(i,1);point(i+1,-1);point(i+1,-1);point(i,1);point(i+1,1);}
 }
 for(const side of [-1,1]){
  const coastal=profile.water&&side===1,n=coastal?10:13,rows=coastal?4:6;
  for(let i=0;i<=rows;i++)strip(-n*118/2,(320+i*108)*side,n*118/2,(320+i*108)*side,i===0?13:7);
  for(let i=0;i<=n;i++)strip((i-n/2)*118,320*side,(i-n/2)*118,(320+rows*108)*side,i%4===1?12:7);
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();
 group.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x52565a,roughness:.94,side:THREE.DoubleSide})));
}
function landscape(code){
 const profile=profiles[code]||profiles.DAD,rng=random([...code].reduce((s,c)=>s+c.charCodeAt(0),19)),group=new THREE.Group();
 const geo=new THREE.PlaneGeometry(5600,5200,128,128);geo.rotateX(-Math.PI/2);
 const pos=geo.attributes.position,colors=[],base=new THREE.Color(...profile.base),hill=new THREE.Color(...profile.hill),sand=new THREE.Color(.48,.44,.32),water=new THREE.Color(.042,.20,.27),field=new THREE.Color(.33,.39,.23),urban=new THREE.Color(.30,.31,.29);
 for(let k=0;k<pos.count;k++){
  const x=pos.getX(k),z=pos.getZ(k),height=terrainHeight(x,z,profile.kind);
  const shoreline=1040+110*Math.sin(x*.0022)+31*Math.sin(x*.008);
  const coast=profile.water&&z>shoreline;
  const c=coast?water.clone().multiplyScalar(.9+.16*Math.sin(x*.008+z*.009)):base.clone().lerp(hill,Math.min(1,height/120));
  if(profile.water&&!coast&&shoreline-z<58)c.lerp(sand,.85*(1-(shoreline-z)/58));
  if(!coast){
   const slope=Math.abs(terrainHeight(x+24,z,profile.kind)-terrainHeight(x-24,z,profile.kind))+Math.abs(terrainHeight(x,z+24,profile.kind)-terrainHeight(x,z-24,profile.kind));
   c.multiplyScalar(.84+.19*rng());c.lerp(sand,Math.min(.47,slope*.025));
   if(Math.abs(z)>310&&!district(profile,x,z)){
    const u=x+z*.25,v=z-x*.19;
    const parcel=.5+.5*Math.sin(Math.floor(u/145)*1.7+Math.floor(v/85)*4.7);
    c.lerp(field,parcel*.4);
   }
   if(district(profile,x,z))c.lerp(urban,.30);
  }
  pos.setY(k,coast?-.12:height-.09);colors.push(c.r,c.g,c.b);
 }
 geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 group.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,map:surfaceTexture()})));
 streets(group,profile);
 const fc=document.createElement("canvas");fc.width=128;fc.height=128;const fctx=fc.getContext("2d");
 fctx.fillStyle="#beb9ad";fctx.fillRect(0,0,128,128);
 for(let y=4;y<126;y+=16)for(let x=7;x<126;x+=21){
  fctx.fillStyle="#ded8cd";fctx.fillRect(x-1,y-1,14,10);
  fctx.fillStyle=rng()<.14?"#b5a17e":"#455b6b";fctx.fillRect(x,y,12,8);
  fctx.fillStyle="#8497a0";fctx.fillRect(x+2,y+1,9,2);
  fctx.fillStyle="#8e897c";fctx.fillRect(x-3,y+9,17,1);
 }
 const facade=new THREE.CanvasTexture(fc);facade.colorSpace=THREE.SRGBColorSpace;facade.anisotropy=2;
 const box=new THREE.BoxGeometry(1,1,1),capacity=520;
 const buildings=new THREE.InstancedMesh(box,new THREE.MeshStandardMaterial({map:facade,roughness:.86}),capacity);
 const pitched=new THREE.InstancedMesh(gable(),new THREE.MeshStandardMaterial({roughness:.91}),capacity);
 const rooftop=new THREE.InstancedMesh(box,new THREE.MeshStandardMaterial({roughness:.82}),capacity);
 const trees=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0x436844,roughness:.95}),440);
 const item=new THREE.Object3D();
 let b=0,g=0,hvac=0,t=0;
 function instance(mesh,index,x,y,z,w,h,d,yaw,color){
  item.position.set(x,y,z);item.scale.set(w,h,d);item.rotation.set(0,yaw,0);item.updateMatrix();mesh.setMatrixAt(index,item.matrix);mesh.setColorAt(index,color);
 }
 const park=new THREE.Color(),tint=new THREE.Color(),roofColor=new THREE.Color();
 for(const side of [-1,1]){
  const coastal=profile.water&&side===1,columns=coastal?10:13,rows=coastal?4:6;
  for(let i=0;i<columns;i++)for(let row=0;row<rows;row++){
   const cx=(i+.5-columns/2)*118,cz=(374+row*108)*side;
   const downtown=coastal&&i>2&&i<8||code==="JFK"&&Math.abs(cx)<460;
   if((i+row*3)%11===3){
    for(let j=0;j<6;j++){const x=cx+(rng()-.5)*84,z=cz+(rng()-.5)*76;const h=3.5+rng()*5;park.setRGB(.65+rng()*.29,.79+rng()*.20,.60+rng()*.34);instance(trees,t++,x,terrainHeight(x,z,profile.kind)+h*.75,z,h*.40,h*.48,h*.40,0,park);}
    continue;
   }
   for(const dx of [-35,0,35])for(const dz of [-28,28]){
    if(rng()<.36||b>=capacity)continue;
    const x=cx+dx+(rng()-.5)*6,z=cz+dz+(rng()-.5)*6;
    const w=14+rng()*11,d=13+rng()*15,high=downtown&&rng()<.52;
    const h=high?24+rng()*(code==="JFK"?81:48):5+rng()*11;
    const foot=terrainHeight(x,z,profile.kind)-.95,yaw=(rng()>.65?Math.PI/2:0),v=.70+rng()*.30;
    tint.setRGB(v,v*(.84+rng()*.14),v*(.74+rng()*.26));
    instance(buildings,b++,x,foot+(h+2)/2,z,w,h+2,d,yaw,tint);
    if((high||rng()>.72)&&hvac+2<=capacity){
     roofColor.setRGB(.37+rng()*.23,.41+rng()*.20,.40+rng()*.20);
     instance(rooftop,hvac++,x,foot+h+2.4,z,w*1.02,.8,d*1.02,yaw,roofColor);
     if(high&&hvac<capacity){roofColor.multiplyScalar(.88);instance(rooftop,hvac++,x,foot+h+3.5,z,w*.36,2.2,d*.38,yaw,roofColor);}
    }else{
     roofColor.setRGB(.24+rng()*.22,.14+rng()*.13,.11+rng()*.14);
     instance(pitched,g++,x,foot+h+1.94,z,w*1.07,Math.min(w,d)*.20,d*1.08,yaw,roofColor);
    }
   }
  }
 }
 for(let k=0;k<220&&t<440;k++){
  const x=(rng()-.5)*4750,z=(rng()-.5)*4600;
  if(district(profile,x,z)||Math.abs(z)<295||profile.water&&z>910)continue;
  const h=5+rng()*8;
  park.setRGB(.52+rng()*.36,.73+rng()*.24,.54+rng()*.28);instance(trees,t++,x,terrainHeight(x,z,profile.kind)+h*.63,z,h*.38,h*.64,h*.38,0,park);
 }
 buildings.count=b;pitched.count=g;rooftop.count=hvac;trees.count=t;
 group.add(buildings,pitched,rooftop,trees);
 group.userData.buildings=b;
 return group;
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
 function change(codeNext){if(code===codeNext)return;code=codeNext;if(land){scenery.remove(land);land.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.material.map)o.material.map.dispose();o.material.dispose()}})}land=landscape(code);scenery.add(land);document.body.dataset.cityBuildings=String(land.userData.buildings)}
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
  // The route is eased in progress space. Easing X and Z independently cuts corners.
  if(st.taxi){visual.x=st.x;visual.z=st.z;visual.yaw=st.yaw;}
  root.rotation.y=visual.yaw;
  root.position.set(-visual.x*Math.cos(visual.yaw)-visual.z*Math.sin(visual.yaw),visual.groundY,visual.x*Math.sin(visual.yaw)-visual.z*Math.cos(visual.yaw));root.visible=st.groundVisible;
  airportRoot.visible=st.groundVisible&&Math.abs(visual.x)<1650;
  gear.visible=view==="aircraft"&&visual.gear>.04;for(const pivot of gear.children){const fold=(1-visual.gear)*Math.PI*.48;pivot.rotation.x=pivot.userData.fold*fold;pivot.rotation.z=pivot.userData.fold?0:fold}gear.rotation.x=f.bank;gear.rotation.z=f.pitch;
  shadow.visible=st.groundVisible&&view==="aircraft"&&f.altitude<180;shadow.position.set(0,visual.groundY+.065,0);shadow.material.opacity=Math.max(0,1-f.altitude/180);shadow.scale.setScalar(1+Math.min(1,f.altitude/180)*.45);
  if(!f.paused&&f.active&&f.altitude<.5)for(const wheel of wheels)wheel.rotation.z+=dt*f.velocity*.04;
  document.body.dataset.groundTrack=[visual.x,visual.z].map(Math.round).join(",");document.body.dataset.scenery=st.code;document.body.dataset.ground=String(st.groundVisible);document.body.dataset.gear=visual.gear.toFixed(2);
  return {label:st.groundVisible?(profiles[st.code]||profiles.DAD).label:"Trên tầng mây",clouds:st.cloudVisible};
 }};
}
