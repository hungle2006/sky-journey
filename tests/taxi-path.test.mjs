import assert from 'node:assert/strict';
import {taxiPose} from '../game/taxi-path.mjs';
import {journeyAt} from '../game/journey-timeline.mjs';
import {sceneryState} from '../game/world-state.mjs';
const route={from:'DAD',to:'NRT',distance:3700};
const paved=(x,z)=>Math.abs(z)<=24 && Math.abs(x)<=800 ||
 z>=-97.5 && z<=-72.5 && Math.abs(x)<=770 ||
 Math.abs(x+560)<=12 && z>=-73 && z<=-23;
for(let i=0;i<=2000;i++){
 const {x,z,yaw}=taxiPose(i/2000);
 assert(paved(x,z));
 for (const [ahead,lateral] of [[12.2,.13],[12.2,-.13],[-1.5,3.08],[-1.5,-3.08]]){
  const wheelX=x+ahead*Math.cos(yaw)-lateral*Math.sin(yaw);
  const wheelZ=z+ahead*Math.sin(yaw)+lateral*Math.cos(yaw);
  assert(paved(wheelX,wheelZ),JSON.stringify({i,wheelX,wheelZ,x,z,yaw}));
 }
}
const near=p=>sceneryState({...journeyAt(p,route.distance),route});
assert(Math.hypot(near(.039999).x-near(.04).x,near(.039999).z-near(.04).z)<.1);
assert.equal(near(.048).z,0);
assert.equal(near(.97).z,0);
console.log('PASS: 2,001 poses and 8,004 wheel samples on paved geometry and continuous runway handoff.');
