// Arcade simulation only. Airport coordinates are rounded geographic reference points.
export const ports=[
 ["DAD","Đà Nẵng","Việt Nam",16.0439,108.1994],
 ["NRT","Tokyo","Nhật Bản",35.772,140.3929],
 ["CDG","Paris","Pháp",49.0097,2.5479],
 ["ZRH","Zurich","Thụy Sĩ",47.4581,8.5555],
 ["JFK","New York","Hoa Kỳ",40.6413,-73.7781],
 ["OSL","Oslo","Na Uy",60.1939,11.1004]
];
const rad=Math.PI/180,deg=1/rad,R=6371.0088;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,k)=>a+(b-a)*k;
const normLon=x=>((x+180)%360+360)%360-180;
const normHeading=x=>((x%360)+360)%360;
export function bearing(a,b){
 const p=a.lat*rad,q=b.lat*rad,d=normLon(b.lon-a.lon)*rad;
 return normHeading(Math.atan2(Math.sin(d)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(d))*deg);
}
const xyz=p=>[Math.cos(p.lat*rad)*Math.cos(p.lon*rad),Math.cos(p.lat*rad)*Math.sin(p.lon*rad),Math.sin(p.lat*rad)];
export function makeRoute(from,to){
 const a=ports.find(p=>p[0]===from),b=ports.find(p=>p[0]===to);
 if(!a||!b||from===to)throw Error("Choose distinct airports");
 const start={lat:a[3],lon:a[4]},end={lat:b[3],lon:b[4]},u=xyz(start),v=xyz(end);
 const angle=Math.acos(clamp(u.reduce((s,x,i)=>s+x*v[i],0),-1,1)),dist=R*angle;
 return {from,to,start,end,distance:dist,point(t){
  t=clamp(t,0,1);if(t===0)return {...start};if(t===1)return {...end};
  const sa=Math.sin((1-t)*angle)/Math.sin(angle),sb=Math.sin(t*angle)/Math.sin(angle);
  const [x,y,z]=u.map((n,i)=>n*sa+v[i]*sb);
  return {lat:Math.atan2(z,Math.hypot(x,y))*deg,lon:normLon(Math.atan2(y,x)*deg)};
 }};
}
export const phases=["gate","taxi","takeoff","climb","cruise","descent","approach","arrival"];
export const phaseNames={gate:"Sẵn sàng khởi hành",taxi:"Đang lăn bánh",takeoff:"Đang cất cánh",climb:"Đang leo cao",cruise:"Đang bay hành trình",descent:"Đang hạ độ cao",approach:"Đang tiếp cận",arrival:"Đã đến nơi"};
export function newFlight(route){return {route,phase:"gate",active:false,paused:false,auto:true,travel:0,progress:0,velocity:0,altitude:0,pitch:0,bank:0,throttle:.75,heading:bearing(route.start,route.end),position:route.start,elapsed:0,eta:null,trackOffset:0};}
export function startFlight(f){Object.assign(f,newFlight(f.route),{active:true,phase:"taxi",auto:f.auto});return f;}
function smooth(a,b,t){t=clamp(t,0,1);return mix(a,b,t*t*(3-2*t));}
function phaseAt(f){
 const d=f.route.distance,x=f.travel,r=d-x;
 const taxi=Math.min(2,d*.005),take=Math.min(12,d*.025),climb=Math.min(180,d*.22),approach=Math.min(25,d*.055),desc=Math.min(200,d*.25);
 if(x<taxi)return "taxi";if(x<take)return "takeoff";if(x<climb)return "climb";if(r>desc)return "cruise";if(r>approach)return "descent";return "approach";
}
export function advance(f,seconds,controls={}){
 if(!f.active||f.paused||!(seconds>0))return f;
 // Integrate in bounded steps so results are independent of rendering cadence.
 let remain=Math.min(seconds,300);
 while(remain>1e-8&&f.active){
  const dt=Math.min(1,remain);remain-=dt;
  f.phase=phaseAt(f);
  const targetSpeed={taxi:32,takeoff:260,climb:650,cruise:850,descent:560,approach:205}[f.phase];
  const targetAlt={taxi:0,takeoff:120,climb:10500,cruise:10500,descent:1800,approach:0}[f.phase];
  const k=1-Math.exp(-dt/20),ka=1-Math.exp(-dt/45);
  if(f.auto){f.throttle=mix(f.throttle,{taxi:.18,takeoff:1,climb:.88,cruise:.76,descent:.42,approach:.30}[f.phase],k);f.pitch=mix(f.pitch,{taxi:0,takeoff:.14,climb:.08,cruise:0,descent:-.04,approach:-.025}[f.phase],k);f.bank=mix(f.bank,0,k);f.trackOffset=mix(f.trackOffset,0,k);}
  else{f.throttle=clamp(f.throttle+(controls.throttle||0)*dt*.002,.18,1);f.pitch=mix(f.pitch,(controls.pitch||0)*.16,k);f.bank=mix(f.bank,(controls.bank||0)*.35,k);f.trackOffset=clamp(f.trackOffset+f.bank*dt*.40,-35,35);}
  const speed=targetSpeed*(f.auto?1:clamp(f.throttle/.75,.45,1.25));
  f.velocity=mix(f.velocity,speed,k);f.altitude=mix(f.altitude,clamp(targetAlt+(f.auto?0:f.pitch*3200),0,12000),ka);
  f.travel=Math.min(f.route.distance,f.travel+Math.max(0,f.velocity)*dt/3600*Math.cos(f.trackOffset*rad));
  f.progress=f.travel/f.route.distance;f.position=f.route.point(f.progress);f.elapsed+=dt;
  const next=f.route.point(Math.min(1,f.progress+.002));
  const anchor=f.progress>=1-1e-9?f.route.point(.9999):f.position;
  f.heading=normHeading(bearing(anchor,next)+f.trackOffset);
  f.eta=Math.max(0,(f.route.distance-f.travel)/Math.max(180,f.velocity)*60);
  if(f.travel>=f.route.distance-1e-7){f.travel=f.route.distance;f.progress=1;f.position=f.route.end;f.velocity=0;f.altitude=0;f.pitch=0;f.bank=0;f.throttle=0;f.eta=0;f.phase="arrival";f.active=false;}
 }return f;
}
