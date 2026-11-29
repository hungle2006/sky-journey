// Visual scenery deliberately compresses world distance; separate from flight physics.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(x)=>{x=clamp(x,0,1);return x*x*(3-2*x)};
export function sceneryState(f){
 const inbound=["descent","approach","arrival"].includes(f.phase),code=inbound?f.route.to:f.route.from;
 const altitude=Math.max(0,f.altitude),remaining=f.route.distance-f.travel;
 // Gate/taxi, takeoff and touchdown are mapped to a local fictional runway.
 let x=0;
 if(f.phase==="gate")x=-650;
 else if(f.phase==="taxi")x=-650+smooth(f.travel/2)*220;
 else if(f.phase==="takeoff")x=-430+smooth((f.travel-2)/10)*850;
 else if(f.phase==="climb")x=420+Math.min(580,Math.max(0,f.travel-12)*12);
 else if(f.phase==="descent")x=-1000;
 else if(f.phase==="approach")x=-1000+smooth((25-remaining)/25)*1500;
 else if(f.phase==="arrival")x=500;
 // The ground lowers as altitude grows, then disappears beyond scenery LOD.
 const groundY=-4.18-altitude*.065;
 const groundVisible=altitude<3800&&f.phase!=="cruise";
 const cloudVisible=altitude>1100;
 const gear=f.phase==="gate"||f.phase==="taxi"||f.phase==="arrival"?1:f.phase==="takeoff"||f.phase==="climb"?1-smooth((altitude-80)/420):f.phase==="approach"?smooth(1-altitude/1300):0;
 return {code,inbound,x,groundY,groundVisible,cloudVisible,gear:clamp(gear,0,1)};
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
 const wave=Math.sin(x*.004+z*.002)*Math.cos(z*.006)+.45*Math.sin(z*.013-x*.008);
 const ridge=Math.exp(-Math.pow((z+720)/340,2))*Math.exp(-Math.pow((x-100)/1200,2));
 const amp=kind==="alpine"?170:kind==="coast"?100:20;
 return mask*(Math.max(0,wave+.25)*amp*.50+ridge*amp);
}
