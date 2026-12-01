import {taxiPose} from './taxi-path.mjs';
// Visual scenery deliberately compresses world distance; separate from flight physics.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(x)=>{x=clamp(x,0,1);return x*x*(3-2*x)};
export function sceneryState(f){
 const inbound=["descent","approach","arrival"].includes(f.phase),code=inbound?f.route.to:f.route.from;
 const altitude=Math.max(0,f.altitude),remaining=f.route.distance-f.travel;
 // Gate/taxi, takeoff and touchdown are mapped to a local fictional runway.
 let x=0;
 if(f.phase==="gate")x=-650;
 else if(f.phase==="taxi")x=-650+(f.apronOffset??smooth(f.travel/2)*220);
 else if(f.phase==="takeoff")x=-430+smooth((f.travel-2)/10)*850;
 else if(f.phase==="climb")x=420+Math.min(580,Math.max(0,f.travel-12)*12);
 else if(f.phase==="descent")x=-1000;
 else if(f.phase==="approach")x=-1000+smooth((25-remaining)/25)*1500;
 else if(f.phase==="arrival")x=500+(f.rollout??0)*260;
 let taxi;
 if(f.phase==="gate")taxi=taxiPose(0);
 if(f.phase==="taxi")taxi=taxiPose(f.taxiProgress??(f.travel/Math.min(2,f.route.distance*.005)));
 if(taxi)x=taxi.x;
 if(Number.isFinite(f.takeoffVisual))x=f.takeoffVisual;
 if(Number.isFinite(f.landingVisual))x=f.landingVisual;
 const z=taxi?.z??0,yaw=taxi?.yaw??0;
 // The ground lowers as altitude grows, then disappears beyond scenery LOD.
 // Keep the pivoted main wheel at pavement level at touchdown.
 const mainWheelContact = Number.isFinite(f.landingVisual) && altitude < 200
   ? -4.18*Math.cos(f.pitch)-1.50*Math.sin(f.pitch)
   : -4.18;
 const groundY=mainWheelContact-altitude*.065;
 const groundVisible=altitude<3800&&f.phase!=="cruise";
 const cloudVisible=altitude>1100;
 const gear=f.phase==="gate"||f.phase==="taxi"||f.phase==="arrival"?1:f.phase==="takeoff"||f.phase==="climb"?1-smooth((altitude-80)/420):f.phase==="approach"?smooth(1-altitude/1300):0;
 return {code,inbound,x,z,yaw,groundY,groundVisible,cloudVisible,taxi:Boolean(taxi),gear:clamp(gear,0,1)};
}
export const profiles={
 DAD:{label:"Đà Nẵng · ven biển",kind:"coast",base:[.23,.40,.22],hill:[.13,.29,.19],water:true},
 NRT:{label:"Narita · đồng quê",kind:"fields",base:[.29,.43,.19],hill:[.19,.32,.17],water:false},
 CDG:{label:"Paris · đồng bằng",kind:"fields",base:[.34,.43,.23],hill:[.25,.35,.19],water:false},
 ZRH:{label:"Zurich · đồi núi",kind:"alpine",base:[.23,.37,.21],hill:[.25,.33,.26],water:false},
 JFK:{label:"New York · ven biển",kind:"coast",base:[.23,.34,.22],hill:[.15,.24,.22],water:true},
 OSL:{label:"Oslo · rừng và vịnh",kind:"alpine",base:[.20,.33,.23],hill:[.25,.34,.32],water:true}
};
export function terrainHeight(x,z,kind){
 // Runway/apron clearance. The airport spans x +-800, z roughly -25..200.
 const mask=smooth(Math.max((Math.abs(x)-860)/440,(Math.abs(z)-235)/330));
 const wave=Math.sin(x*.0034+z*.0018)*Math.cos(z*.005)+.39*Math.sin(z*.011-x*.007)+.17*Math.sin(x*.027+z*.018);
 const ridge=(Math.exp(-Math.pow((z+850+120*Math.sin(x*.004))/380,2))*Math.exp(-Math.pow((x-100)/1450,2)));
 const peaks=.5+.5*Math.sin(x*.008+Math.sin(z*.004)*1.7);
 const amp=kind==="alpine"?250:kind==="coast"?135:27;
 return mask*(Math.max(0,wave+.25)*amp*.38+ridge*amp*(.48+.52*peaks));
}
