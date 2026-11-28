import * as THREE from 'three';
// Analytic sky is a single source for visible background and PMREM lighting.
// Web clouds are layered world-space density sheets, not Blender volumes.
// No external HDRI or texture downloads.
const skyVertex=`
varying vec3 vDirection;
void main(){vDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;
const skyFragment=`
varying vec3 vDirection;
void main(){
 vec3 d=normalize(vDirection);
 float h=max(d.y,0.0);
 vec3 horizon=vec3(.56,.74,.91);
 vec3 zenith=vec3(.045,.19,.49);
 vec3 nadir=vec3(.20,.40,.66);
 vec3 color=mix(horizon,zenith,pow(h,.55));
 color=mix(color,nadir,smoothstep(0.,.85,-d.y));
 float sun=max(dot(d,normalize(vec3(.65,.62,-.38))),0.);
 color+=vec3(1.,.79,.49)*(.27*pow(sun,18.)+2.8*pow(sun,850.));
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
const cloudVertex=`
varying vec3 vWorld;
void main(){vec4 world=modelMatrix*vec4(position,1.);vWorld=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}
`;
const cloudFragment=`
uniform float offset;
uniform float layer;
varying vec3 vWorld;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float n=0.;float a=.5;for(int i=0;i<5;i++){n+=a*noise(p);p=mat2(.8,-.6,.6,.8)*p*2.04+17.1;a*=.5;}return n;}
float density(vec2 p){return smoothstep(.38,.65,fbm(p));}
void main(){
 vec2 p=(vWorld.xz+vec2(offset,layer*91.))* .036;
 float d=density(p);
 float side=density(p+vec2(.095,-.08));
 float shade=clamp(.76+(d-side)*1.9,0.,1.);
 vec3 shadow=vec3(.43,.58,.77),lit=vec3(1.15,1.13,1.08);
 vec3 col=mix(shadow,lit,shade);
 float edge=1.-smoothstep(240.,370.,length(vWorld.xz));
 float alpha=d*edge*(.63+layer*.07);
 gl_FragColor=vec4(col,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
export function createAtmosphere(renderer,scene){
 const sky=new THREE.Mesh(new THREE.SphereGeometry(760,32,20),new THREE.ShaderMaterial({vertexShader:skyVertex,fragmentShader:skyFragment,side:THREE.BackSide,depthWrite:false}));
 sky.renderOrder=-100;scene.add(sky);
 const iblScene=new THREE.Scene();
 const dome=new THREE.Mesh(new THREE.SphereGeometry(10,32,20),sky.material.clone());iblScene.add(dome);
 const pmrem=new THREE.PMREMGenerator(renderer);const target=pmrem.fromScene(iblScene,.05,.1,100);
 scene.environment=target.texture;scene.environmentIntensity=.85;pmrem.dispose();dome.geometry.dispose();dome.material.dispose();
 const cloudGroup=new THREE.Group();scene.add(cloudGroup);
 for(let i=0;i<3;i++){
  const material=new THREE.ShaderMaterial({vertexShader:cloudVertex,fragmentShader:cloudFragment,uniforms:{offset:{value:0},layer:{value:i}},side:THREE.DoubleSide,transparent:true,depthWrite:false});
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(760,760),material);plane.rotation.x=-Math.PI/2;plane.position.y=-18-i*12;plane.renderOrder=1+i;cloudGroup.add(plane);
 }
 let time=0;
 return {cloudGroup,update(dt,speed){time+=dt*speed*2.6;for(const p of cloudGroup.children)p.material.uniforms.offset.value=time;},setView(view){cloudGroup.visible=true;scene.environmentIntensity=view==="aircraft"?.85:.42;}};
}
