import * as THREE from 'three';
import {cloudAtlas,backgroundBudget} from './cloud-atlas.mjs?cinema=c2';
// Texture-driven cloud banks rendered into a separate low-resolution background pass.
const vertex=`
varying vec3 vWorld;
void main(){vec4 p=modelMatrix*vec4(position,1.);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}
`;
const fragment=`
uniform vec3 skyTop,skyHorizon,skyBottom,sunDir,sunTint;
uniform float daylight,cloudiness,cloudTime,cloudBottom,aboveCloud,volumes,wetness,quality;
uniform sampler2D densityMap;
varying vec3 vWorld;
float hash(vec3 p){p=fract(p*.3183099+vec3(.13,.71,.37));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec4 wisps(vec3 d,float altitude,float scale,float offset){
 if(abs(d.y)<.012)return vec4(0.);
 float t=(altitude-cameraPosition.y)/d.y;
 if(t<0.||t>1550.)return vec4(0.);
 vec2 uv=(cameraPosition.xz+d.xz*t)*scale+vec2(cloudTime*(.00022+offset*.00031),cloudTime*(.00009-offset*.00015))+offset;
 vec3 n=texture2D(densityMap,uv).rgb;
 vec3 detail=texture2D(densityMap,uv*2.73+vec2(.23,-.41)).rgb;
 float macro=texture2D(densityMap,uv*.27+vec2(offset*.55,.31)).g;
 float density=n.r*.66+detail.r*.14+n.b*.05+macro*.15;
 float threshold=mix(.62,.44,cloudiness)-aboveCloud*.009;
 float alpha=smoothstep(threshold-.038,threshold+.095,density);
 float edge=1.-smoothstep(820.,1550.,t);
 // Sunward density gradient adds shape to the baked clouds without ray marching.
 float neighbor=texture2D(densityMap,uv+sunDir.xz*.019).r;
 float side=texture2D(densityMap,uv+vec2(-sunDir.z,sunDir.x)*.012).r;
 float lighting=clamp(.47+(n.r-neighbor)*5.9+(n.r-side)*1.65+(n.g-.5)*.75+(detail.g-.5)*.22,0.,1.);
 vec3 shadow=mix(vec3(.025,.04,.085),vec3(.26,.36,.48),daylight);
 vec3 lit=mix(vec3(.13,.19,.32),vec3(1.14,1.20,1.27)*mix(vec3(1.),sunTint,.46),daylight);
 float silver=smoothstep(.03,.25,alpha)*(1.-smoothstep(.4,.95,alpha))*pow(max(dot(d,sunDir),0.),4.);
 vec3 color=(mix(shadow,lit,lighting)+sunTint*silver*.24)*(1.-wetness*.32);
 color=mix(color,skyHorizon,smoothstep(300.,1500.,t)*.24);
 return vec4(color,alpha*edge);
}
float cloudDensity(vec3 p){
 vec2 offset=vec2(cloudTime*4.9,cloudTime*.51);
 vec2 uv=(p.xz+offset)*.00185;
 float height=(p.y-cloudBottom)/124.;
 vec2 lobes=texture2D(densityMap,uv+vec2(height*.062,-height*.039)).rg;
 float billows=texture2D(densityMap,uv*3.61+vec2(-.21,height*.26)).r;
 float scallop=texture2D(densityMap,uv*.42+vec2(.57,.13)).r;
 float shape=lobes.x*.68+billows*.20+scallop*.12;
 float floorMask=smoothstep(0.,.23,height);
 float crest=.46+.49*smoothstep(.24,.72,lobes.y*.76+billows*.24);
 float topMask=1.-smoothstep(crest-.16,crest,height);
 return smoothstep(mix(.56,.473,cloudiness),mix(.72,.64,cloudiness),shape)*floorMask*topMask;
}
vec4 cloudDeck(vec3 d){
 float slope=abs(d.y)<.0002?(d.y<0.?-.0002:.0002):d.y;
 float a=(cloudBottom-cameraPosition.y)/slope;
 float b=(cloudBottom+124.-cameraPosition.y)/slope;
 float first=max(.4,min(a,b)),last=min(4800.,max(a,b));
 if(last<=first)return vec4(0.);
 // Concentrate samples at the first visible part of the volume.
 float stepSize=min(125.,(last-first)/(quality<.73?7.:12.));
 vec3 dark=mix(vec3(.040,.066,.12),vec3(.19,.28,.44),daylight);
 vec3 light=mix(vec3(.18,.24,.38),vec3(1.23,1.34,1.51)*mix(vec3(1.),sunTint,.45),daylight);
 vec3 rgb=vec3(0.);float opacity=0.;
 for(int i=0;i<12;i++){
  if(quality<.73&&i>=7)break;
  float t=first+(float(i)+.55)*stepSize;
  if(t>last||opacity>.98)break;
  vec3 p=cameraPosition+d*t;
  float density=cloudDensity(p);
  if(density>.013){
   float sunward=cloudDensity(p+sunDir*26.);
   float height=clamp((p.y-cloudBottom)/124.,0.,1.);
   float cells=texture2D(densityMap,(p.xz+vec2(cloudTime*4.9,cloudTime*.51))*.0053).r;
   float highlights=smoothstep(.35,.69,cells);
   float illumination=clamp(.18+height*.46+(density-sunward)*.87+highlights*.32,0.,1.);
   float alpha=1.-exp(-density*stepSize*.055);
   vec3 shade=mix(dark,light,illumination);
   shade=mix(shade,skyHorizon,smoothstep(360.,4800.,t)*.45);
   rgb+=(1.-opacity)*alpha*shade;
   opacity+=(1.-opacity)*alpha;
  }
 }
 return vec4(rgb,opacity);
}
void main(){
 vec3 d=normalize(vWorld-cameraPosition);
 float h=max(d.y,0.);
 vec3 zenith=mix(skyTop,skyTop*vec3(.62,.81,1.),aboveCloud);vec3 horizon=mix(skyHorizon,skyHorizon*vec3(.54,.72,.92),aboveCloud*.85);vec3 color=mix(horizon,zenith,pow(h,.42));color=mix(color,skyBottom,smoothstep(0.,.48,-d.y));
 float s=max(dot(d,sunDir),0.);
 color+=sunTint*daylight*(.25*pow(s,18.)+3.2*pow(s,1400.));
 if(daylight<.28){float night=1.-smoothstep(.12,.28,daylight);float star=step(.9987,hash(floor(d*950.)))*smoothstep(.04,.30,d.y);color+=vec3(star*.6*night);float moon=max(dot(d,normalize(vec3(.25,.65,-.3))),0.);color+=vec3(.58,.70,.91)*(.16*pow(moon,70.)+1.1*pow(moon,6000.))*night;}
 if(volumes>.5){
  vec4 w=wisps(d,230.+cloudBottom,.0015,.17);
  color=mix(color,w.rgb,w.a*.25);
  vec4 deck=cloudDeck(d);
  color=color*(1.-deck.a)+deck.rgb;
  if(aboveCloud>.03&&d.y<-.012){
   // Thin scattered cloud tops at altitude fade into the ray-marched bank.
   vec4 tops=wisps(d,cloudBottom+76.,.00285,.37);
   color=mix(color,tops.rgb,tops.a*aboveCloud*.32);
  }
 }
 color=mix(color,skyHorizon,wetness*.24);
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
const presets={
 dawn:{top:[.15,.26,.56],horizon:[.98,.57,.34],bottom:[.32,.25,.36],sun:[.95,.18,-.24],tint:[1,.55,.28],day:.68,power:1.7},
 day:{top:[.018,.095,.32],horizon:[.29,.52,.78],bottom:[.105,.23,.37],sun:[.65,.62,-.38],tint:[1,.94,.84],day:1,power:2.7},
 sunset:{top:[.16,.20,.46],horizon:[1,.46,.22],bottom:[.29,.18,.27],sun:[-.93,.15,-.34],tint:[1,.43,.20],day:.61,power:1.6},
 night:{top:[.009,.019,.050],horizon:[.075,.12,.21],bottom:[.030,.047,.09],sun:[.25,.65,-.3],tint:[.55,.70,1],day:.12,power:.28}
};
const weather={clear:{cloud:.42,wet:0,fog:0},cloudy:{cloud:.88,wet:.12,fog:.1},rain:{cloud:.98,wet:.8,fog:.35},fog:{cloud:.75,wet:.4,fog:.8},snow:{cloud:.9,wet:.48,fog:.48}};
export function createAtmosphere(renderer,scene,sun,hemi){
 const p=presets.day;
 const atlas=new THREE.DataTexture(cloudAtlas(),256,256,THREE.RGBAFormat);atlas.wrapS=atlas.wrapT=THREE.RepeatWrapping;atlas.minFilter=THREE.LinearMipmapLinearFilter;atlas.magFilter=THREE.LinearFilter;atlas.generateMipmaps=true;atlas.needsUpdate=true;
 const uniforms={skyTop:{value:new THREE.Color(...p.top)},skyHorizon:{value:new THREE.Color(...p.horizon)},skyBottom:{value:new THREE.Color(...p.bottom)},sunDir:{value:new THREE.Vector3(...p.sun).normalize()},sunTint:{value:new THREE.Color(...p.tint)},daylight:{value:p.day},cloudiness:{value:.55},cloudTime:{value:0},cloudBottom:{value:122},aboveCloud:{value:0},quality:{value:1},volumes:{value:1},wetness:{value:0},densityMap:{value:atlas}};
 const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,side:THREE.BackSide,depthWrite:false});
 const sky=new THREE.Mesh(new THREE.SphereGeometry(2700,32,20),material);sky.renderOrder=-100;sky.frustumCulled=false;const skyScene=new THREE.Scene();skyScene.add(sky);
 const skyRT=new THREE.WebGLRenderTarget(2,2,{depthBuffer:false,stencilBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,type:THREE.UnsignedByteType});
 let backgroundDirty=true,elapsed=10;const bufferSize=new THREE.Vector2(),oldPosition=new THREE.Vector3(),oldRotation=new THREE.Quaternion();let oldFov=-1,oldAspect=-1;
 const iblScene=new THREE.Scene(),iblMat=material.clone();iblMat.uniforms.volumes.value=0;
 const dome=new THREE.Mesh(new THREE.SphereGeometry(10,32,20),iblMat);iblScene.add(dome);
 const pmrem=new THREE.PMREMGenerator(renderer);let target=null;const iblCache=new Map();let period="day",condition="clear",view="aircraft",q=1,dirty=true,high=false,journeyLight=null,cloudPass=0;
 const cloudFogColor=new THREE.Color(.71,.77,.86);
 const rainCount=200,rainPositions=new Float32Array(rainCount*6),rainSeeds=[];
 let seed=71;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let n=0;n<rainCount;n++)rainSeeds.push([(rand()-.5)*120,(rand()-.5)*75,(rand()-.5)*120]);
 const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute("position",new THREE.BufferAttribute(rainPositions,3).setUsage(THREE.DynamicDrawUsage));
 const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:0xc7dce9,transparent:true,opacity:.38,depthWrite:false}));rain.frustumCulled=false;rain.visible=false;scene.add(rain);
 const snowGeo=new THREE.BufferGeometry();const snowPositions=new Float32Array(rainCount*3);snowGeo.setAttribute("position",new THREE.BufferAttribute(snowPositions,3).setUsage(THREE.DynamicDrawUsage));
 const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:0xeef4ff,size:.38,transparent:true,opacity:.65,depthWrite:false}));snow.frustumCulled=false;snow.visible=false;scene.add(snow);
 function particles(dt){for(let n=0;n<rainCount;n++){let p=rainSeeds[n];p[1]-=dt*(rain.visible?22:3);p[0]-=dt*3;if(p[1]<-38)p[1]+=76;if(p[0]<-60)p[0]+=120;rainPositions.set([p[0],p[1],p[2],p[0]+.55,p[1]+2.1,p[2]],n*6);snowPositions.set(p,n*3)}rainGeo.attributes.position.needsUpdate=true;snowGeo.attributes.position.needsUpdate=true}
 function refreshIBL(){if(iblCache.has(period)){target=iblCache.get(period);scene.environment=target.texture;dirty=false;return}for(const k of ["skyTop","skyHorizon","skyBottom","sunDir","sunTint","daylight"]) {const v=uniforms[k].value;iblMat.uniforms[k].value=typeof v==="number"?v:v.clone()}const next=pmrem.fromScene(iblScene,.04,.1,100);scene.environment=next.texture;target=next;iblCache.set(period,next);dirty=false;}
 function apply(){backgroundDirty=true;const pp=journeyLight||presets[period],ww=weather[condition];uniforms.skyTop.value.setRGB(...pp.top);uniforms.skyHorizon.value.setRGB(...pp.horizon);uniforms.skyBottom.value.setRGB(...pp.bottom);uniforms.sunDir.value.set(...pp.sun).normalize();uniforms.sunTint.value.setRGB(...pp.tint);uniforms.daylight.value=pp.day;uniforms.cloudiness.value=ww.cloud;uniforms.wetness.value=ww.wet;
 sun.position.copy(uniforms.sunDir.value).multiplyScalar(100);sun.color.copy(uniforms.sunTint.value);sun.intensity=pp.power*(1-ww.wet*.55)*(view==="aircraft"?1:.60);
 hemi.intensity=view==="aircraft"?.36+pp.day*.52:.56+pp.day*.66;if(view==="aircraft"){hemi.color.copy(uniforms.skyHorizon.value);hemi.groundColor.set(0x647184);}else{hemi.color.set(0xf4e9d8).lerp(uniforms.skyHorizon.value,.25);hemi.groundColor.set(0x94897d);}scene.environmentIntensity=(view==="aircraft"?.85:.52)*(.22+.78*pp.day);
 if(scene.fog){scene.fog.color.copy(uniforms.skyHorizon.value).lerp(cloudFogColor,Math.min(1,cloudPass*1.3)*(.28+.72*pp.day));scene.fog.near=THREE.MathUtils.lerp(180,12,Math.max(ww.fog,cloudPass));scene.fog.far=THREE.MathUtils.lerp(2750,190,ww.fog);scene.fog.far=THREE.MathUtils.lerp(scene.fog.far,58,Math.min(1,cloudPass*1.45))}
 rain.visible=condition==="rain"&&view==="aircraft"&&!high;snow.visible=condition==="snow"&&view==="aircraft"&&!high;
 document.body.dataset.period=period;document.body.dataset.weather=condition;document.body.dataset.cloudQuality=String(q);
 if(dirty)refreshIBL();particles(0);
 }
 function renderBackground(camera,dt){
  const size=renderer.getDrawingBufferSize(bufferSize),budget=backgroundBudget(q,size.x,size.y);
  if(skyRT.width!==budget.width||skyRT.height!==budget.height){skyRT.setSize(budget.width,budget.height);backgroundDirty=true}
  elapsed+=dt;const moved=camera.position.distanceToSquared(oldPosition)>.006||1-Math.abs(camera.quaternion.dot(oldRotation))>.00002||camera.fov!==oldFov||camera.aspect!==oldAspect;
  if(backgroundDirty||moved||elapsed>=Math.max(budget.interval,view==="aircraft"?.12:.25)){
   const before=renderer.getRenderTarget();renderer.setRenderTarget(skyRT);renderer.render(skyScene,camera);renderer.setRenderTarget(before);
   // The main scene samples a small precomposed linear background. Its own geometry remains full resolution.
   scene.background=skyRT.texture;oldPosition.copy(camera.position);oldRotation.copy(camera.quaternion);oldFov=camera.fov;oldAspect=camera.aspect;elapsed=0;backgroundDirty=false;
  }
  document.body.dataset.backgroundSize=skyRT.width+"x"+skyRT.height;
 }
 return {dispose(){atlas.dispose();for(const t of iblCache.values())t.dispose();skyRT.dispose();pmrem.dispose();skyScene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});iblScene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})},setJourneyLight(start,t,end){
  const a=presets[start]||presets.day,b=end==='same'?a:presets[end]||presets.sunset;
  const mix=(x,y)=>THREE.MathUtils.lerp(x,y,t);
  journeyLight=Object.fromEntries(Object.keys(a).map(k=>[k,Array.isArray(a[k])?a[k].map((v,i)=>mix(v,b[k][i])):mix(a[k],b[k])]));
  apply();
 },airfieldLighting(){
  const daylight=uniforms.daylight.value;
  return Math.max(1-THREE.MathUtils.smoothstep(daylight,.16,.83),weather[condition].fog*.72,weather[condition].wet*.36);
 },renderBackground,setView(v){view=v;apply()},setQuality(v){q=v;uniforms.quality.value=q;apply()},setPreset(t,c){if(presets[t]&&period!==t){period=t;dirty=true}if(weather[c])condition=c;apply()},setAltitude(v){
  const virtualAltitude=v<3500?v*.068:238+(v-3500)*.023;
  const bottom=122-virtualAltitude;
  const above=THREE.MathUtils.smoothstep(virtualAltitude,215,305);
  const crossing=THREE.MathUtils.smoothstep(virtualAltitude,122,157)*(1-THREE.MathUtils.smoothstep(virtualAltitude,208,246));
  if(Math.abs(uniforms.cloudBottom.value-bottom)>.5){
   uniforms.cloudBottom.value=bottom;uniforms.aboveCloud.value=above;
   backgroundDirty=true;
  }
  const currentPass=crossing*(.30+weather[condition].cloud*.61);
  const nextHigh=v>3100;
  if(Math.abs(cloudPass-currentPass)>.035||high!==nextHigh){cloudPass=currentPass;high=nextHigh;apply();}
  document.body.dataset.cloudLayer=virtualAltitude<122?'below':virtualAltitude<246?'through':'above';
 },update(dt,speed){uniforms.cloudTime.value+=dt*Math.min(speed,8)*2.6;if(rain.visible||snow.visible)particles(dt)},initialize(){apply()}};
}
