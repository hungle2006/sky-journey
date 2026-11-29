import * as THREE from 'three';
export function installInstruments(model){
 const displays=[];
 model.traverse(o=>{
  if(!o.isMesh||!o.material)return;
  const mat=Array.isArray(o.material)?o.material[0]:o.material;
  if(!mat.name.startsWith("LIVE_"))return;
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=400;
  const ctx=canvas.getContext("2d"),tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=false;
  o.material=new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide,toneMapped:false});
  displays.push({ctx,tex,type:mat.name.slice(5)});
 });
 let acc=1;
 return {count:displays.length,update(dt,state){acc+=dt;if(acc<.1)return;acc=0;
 for(const {ctx:c,tex,type} of displays){
  const W=512,H=400;const {velocity,altitude,pitch,bank,progress,throttle}=state;
  const speed=Math.round(velocity/1.852),alt=Math.round(altitude*3.28084);
  c.fillStyle="#07131b";c.fillRect(0,0,W,H);c.font="bold 22px monospace";c.textAlign="center";c.fillStyle="#8ae8d1";
  c.fillText(type.replace("_"," "),W/2,31);
  if(type.startsWith("PFD")){
   c.save();c.beginPath();c.rect(100,51,312,295);c.clip();c.translate(256,196);c.rotate(-bank);c.translate(0,pitch*200);
   c.fillStyle="#3178b5";c.fillRect(-600,-650,1200,650);c.fillStyle="#8b5a32";c.fillRect(-600,0,1200,650);
   c.strokeStyle="#fff";c.lineWidth=3;c.beginPath();c.moveTo(-600,0);c.lineTo(600,0);c.stroke();
   for(let k=-4;k<=4;k++){if(!k)continue;c.beginPath();c.moveTo(-36,k*31);c.lineTo(36,k*31);c.stroke()}c.restore();
   c.strokeStyle="#ffd566";c.lineWidth=5;c.beginPath();c.moveTo(170,198);c.lineTo(226,198);c.lineTo(256,211);c.lineTo(286,198);c.lineTo(342,198);c.stroke();
   for(const [x,v,l] of [[48,speed,"KTS"],[464,alt,"FT"]]){c.fillStyle="#14262e";c.fillRect(x-42,90,84,215);c.fillStyle="#a9d5d1";c.font="18px monospace";c.fillText(l,x,80);for(let j=-2;j<=2;j++)c.fillText(String(v+j*(l==="FT"?100:10)),x,196+j*40);c.strokeStyle="#9be9bb";c.strokeRect(x-42,174,84,36)}
  }else if(type==="NAV"){
   c.strokeStyle="#315c65";c.lineWidth=2;for(const rr of [65,125,175]){c.beginPath();c.arc(256,225,rr,0,Math.PI*2);c.stroke()}c.strokeStyle="#77e6a9";c.lineWidth=4;c.beginPath();c.moveTo(256,330);c.lineTo(256,75);c.stroke();c.fillStyle="#ecfffa";c.fillText("▲",256,235);c.fillText(Math.round(progress*100)+"% ROUTE",256,380);
  }else{
   for(const x of [140,372]){c.strokeStyle="#3c6f74";c.lineWidth=15;c.beginPath();c.arc(x,180,80,Math.PI*.8,Math.PI*2.2);c.stroke();c.strokeStyle="#89e8b6";c.beginPath();c.arc(x,180,80,Math.PI*.8,Math.PI*(.8+1.4*throttle));c.stroke();c.fillStyle="#d1fff1";c.font="28px monospace";c.fillText(Math.round(throttle*100)+"%",x,190);c.font="19px monospace";c.fillText("N1",x,225)}c.fillText("SIMULATED ENGINE",256,350);
  }tex.needsUpdate=true;
 }
 }};
}
