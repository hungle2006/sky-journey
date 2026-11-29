import * as THREE from 'three';
// Background-only cloud ray integration, with a bounded sample count.
const vertex=`
varying vec3 vWorld;
void main(){vec4 p=modelMatrix*vec4(position,1.);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}
`;
const fragment=`
uniform vec3 skyTop,skyHorizon,skyBottom,sunDir,sunTint;
uniform float daylight,cloudiness,cloudTime,aboveCloud,quality,volumes,wetness;
varying vec3 vWorld;
float hash(vec3 p){p=fract(p*.3183099+vec3(.13,.71,.37));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float field(vec3 p,float bottom,float top){
 float y=(p.y-bottom)/(top-bottom);
 vec3 q=p*vec3(.012,.033,.012)+vec3(cloudTime*.009,0.,cloudTime*.002);
 float n=noise(q)*.58+noise(q*2.15+9.3)*.27+noise(q*4.3+2.1)*.15;
 float shape=smoothstep(0.,.18,y)*(1.-smoothstep(.65,1.,y));
 return smoothstep(.70-cloudiness*.38,.91-cloudiness*.32,n)*shape;
}
void main(){
 vec3 d=normalize(vWorld-cameraPosition);
 float h=max(d.y,0.);
 vec3 color=mix(skyHorizon,skyTop,pow(h,.45));color=mix(color,skyBottom,smoothstep(0.,.85,-d.y));
 float s=max(dot(d,sunDir),0.);
 color+=sunTint*daylight*(.22*pow(s,20.)+3.2*pow(s,1500.));
 if(daylight<.15){vec3 p=floor(d*950.);float star=step(.9987,hash(p))*smoothstep(.04,.30,d.y);color+=vec3(star*.6);}
 if(volumes>.5&&abs(d.y)>.015){
  float bottom=mix(65.,-48.,aboveCloud),top=mix(112.,-12.,aboveCloud);
  float ta=(bottom-cameraPosition.y)/d.y,tb=(top-cameraPosition.y)/d.y;
  float entry=max(0.,min(ta,tb)),leave=min(980.,max(ta,tb));
  if(leave>entry){
   float count=quality<.9?8.:quality<1.2?12.:20.;
   float ds=(leave-entry)/count,trans=1.;vec3 accum=vec3(0.);
   for(int i=0;i<20;i++){
    if(float(i)>=count||trans<.025)break;
    vec3 p=cameraPosition+d*(entry+(float(i)+.5)*ds);
    float density=field(p,bottom,top);
    if(density>.002){
     float shade=clamp(.63+(density-field(p+sunDir*12.,bottom,top))*2.3,0.,1.);
     vec3 dark=mix(vec3(.035,.055,.095),vec3(.49,.64,.79),daylight);
     vec3 lit=mix(vec3(.18,.23,.36),vec3(1.55,1.52,1.45)*mix(vec3(1.),sunTint,.37),daylight);
     vec3 c=mix(dark,lit,shade)*(1.-wetness*.35);
     float alpha=1.-exp(-density*ds*.16);accum+=trans*alpha*c;trans*=1.-alpha;
    }
   }
   color=color*trans+accum;
  }
 }
 color=mix(color,skyHorizon,wetness*.30);
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
const presets={
 dawn:{top:[.15,.26,.56],horizon:[.98,.57,.34],bottom:[.32,.25,.36],sun:[.95,.18,-.24],tint:[1,.55,.28],day:.68,power:1.7},
 day:{top:[.045,.22,.59],horizon:[.64,.82,.98],bottom:[.25,.48,.72],sun:[.65,.62,-.38],tint:[1,.94,.84],day:1,power:2.7},
 sunset:{top:[.16,.20,.46],horizon:[1,.46,.22],bottom:[.29,.18,.27],sun:[-.93,.15,-.34],tint:[1,.43,.20],day:.61,power:1.6},
 night:{top:[.005,.012,.038],horizon:[.055,.09,.17],bottom:[.022,.035,.07],sun:[.25,.65,-.3],tint:[.48,.62,1],day:.08,power:.15}
};
const weather={clear:{cloud:.42,wet:0,fog:0},cloudy:{cloud:.88,wet:.12,fog:.1},rain:{cloud:.98,wet:.8,fog:.35},fog:{cloud:.75,wet:.4,fog:.8},snow:{cloud:.9,wet:.48,fog:.48}};
export function createAtmosphere(renderer,scene,sun,hemi){
 const p=presets.day;
 const uniforms={skyTop:{value:new THREE.Color(...p.top)},skyHorizon:{value:new THREE.Color(...p.horizon)},skyBottom:{value:new THREE.Color(...p.bottom)},sunDir:{value:new THREE.Vector3(...p.sun).normalize()},sunTint:{value:new THREE.Color(...p.tint)},daylight:{value:p.day},cloudiness:{value:.55},cloudTime:{value:0},aboveCloud:{value:0},quality:{value:1},volumes:{value:1},wetness:{value:0}};
 const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,side:THREE.BackSide,depthWrite:false});
 const sky=new THREE.Mesh(new THREE.SphereGeometry(2700,32,20),material);sky.renderOrder=-100;sky.frustumCulled=false;scene.add(sky);
 const iblScene=new THREE.Scene(),iblMat=material.clone();iblMat.uniforms.volumes.value=0;
 const dome=new THREE.Mesh(new THREE.SphereGeometry(10,32,20),iblMat);iblScene.add(dome);
 const pmrem=new THREE.PMREMGenerator(renderer);let target=null,period="day",condition="clear",view="aircraft",q=1,dirty=true,high=false;
 const rainCount=200,rainPositions=new Float32Array(rainCount*6),rainSeeds=[];
 let seed=71;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let n=0;n<rainCount;n++)rainSeeds.push([(rand()-.5)*120,(rand()-.5)*75,(rand()-.5)*120]);
 const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute("position",new THREE.BufferAttribute(rainPositions,3).setUsage(THREE.DynamicDrawUsage));
 const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:0xc7dce9,transparent:true,opacity:.38,depthWrite:false}));rain.frustumCulled=false;rain.visible=false;scene.add(rain);
 const snowGeo=new THREE.BufferGeometry();const snowPositions=new Float32Array(rainCount*3);snowGeo.setAttribute("position",new THREE.BufferAttribute(snowPositions,3).setUsage(THREE.DynamicDrawUsage));
 const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:0xeef4ff,size:.38,transparent:true,opacity:.65,depthWrite:false}));snow.frustumCulled=false;snow.visible=false;scene.add(snow);
 function particles(dt){for(let n=0;n<rainCount;n++){let p=rainSeeds[n];p[1]-=dt*(rain.visible?22:3);p[0]-=dt*3;if(p[1]<-38)p[1]+=76;if(p[0]<-60)p[0]+=120;rainPositions.set([p[0],p[1],p[2],p[0]+.55,p[1]+2.1,p[2]],n*6);snowPositions.set(p,n*3)}rainGeo.attributes.position.needsUpdate=true;snowGeo.attributes.position.needsUpdate=true}
 function refreshIBL(){for(const k of ["skyTop","skyHorizon","skyBottom","sunDir","sunTint","daylight"]) {const v=uniforms[k].value;iblMat.uniforms[k].value=typeof v==="number"?v:v.clone()}const next=pmrem.fromScene(iblScene,.04,.1,100);scene.environment=next.texture;if(target)target.dispose();target=next;dirty=false;}
 function apply(){const pp=presets[period],ww=weather[condition];uniforms.skyTop.value.setRGB(...pp.top);uniforms.skyHorizon.value.setRGB(...pp.horizon);uniforms.skyBottom.value.setRGB(...pp.bottom);uniforms.sunDir.value.set(...pp.sun).normalize();uniforms.sunTint.value.setRGB(...pp.tint);uniforms.daylight.value=pp.day;uniforms.cloudiness.value=ww.cloud;uniforms.wetness.value=ww.wet;
 sun.position.copy(uniforms.sunDir.value).multiplyScalar(100);sun.color.copy(uniforms.sunTint.value);sun.intensity=pp.power*(1-ww.wet*.55);
 hemi.intensity=.3+pp.day*.7;hemi.color.copy(uniforms.skyHorizon.value);scene.environmentIntensity=(view==="aircraft"?.85:.42)*(.22+.78*pp.day);
 if(scene.fog){scene.fog.color.copy(uniforms.skyHorizon.value);scene.fog.near=THREE.MathUtils.lerp(180,12,ww.fog);scene.fog.far=THREE.MathUtils.lerp(2100,190,ww.fog)}
 rain.visible=condition==="rain"&&view==="aircraft"&&!high;snow.visible=condition==="snow"&&view==="aircraft"&&!high;
 document.body.dataset.period=period;document.body.dataset.weather=condition;document.body.dataset.cloudQuality=String(q);
 if(dirty)refreshIBL();particles(0);
 }
 return {setView(v){view=v;apply()},setQuality(v){q=v;uniforms.quality.value=q;apply()},setPreset(t,c){if(presets[t]&&period!==t){period=t;dirty=true}if(weather[c])condition=c;apply()},setAltitude(v){const now=v>1100;if(now!==high){high=now;uniforms.aboveCloud.value=now?1:0;apply()}},update(dt,speed){uniforms.cloudTime.value+=dt*Math.min(speed,8)*2.6;if(rain.visible||snow.visible)particles(dt)},initialize(){apply()}};
}
