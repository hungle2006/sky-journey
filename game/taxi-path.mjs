// Centerlines of the Blender airfield, in the rendered X/Z plane.
export function taxiPose(progress){
 const r=17, turn=Math.PI*r/2;
 const first=90-r, connector=85-2*r, last=130-r;
 let s=Math.max(0,Math.min(1,progress))*(first+connector+last+2*turn);
 if(s<first)return {x:-650+s,z:-85,yaw:0};
 s-=first;
 if(s<turn){const a=s/r;return {x:-560-r+r*Math.sin(a),z:-85+r*(1-Math.cos(a)),yaw:a};}
 s-=turn;
 if(s<connector)return {x:-560,z:-85+r+s,yaw:Math.PI/2};
 s-=connector;
 if(s<turn){const a=s/r;return {x:-560+r*(1-Math.cos(a)),z:-r+r*Math.sin(a),yaw:Math.PI/2-a};}
 return {x:Math.min(-430,-560+r+s-turn),z:0,yaw:0};
}
