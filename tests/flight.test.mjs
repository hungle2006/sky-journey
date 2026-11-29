import assert from 'node:assert/strict';
import {makeRoute,newFlight,startFlight,advance,ports,phases} from '../game/flight.mjs';
const r=makeRoute('DAD','NRT');assert(r.distance>3500&&r.distance<4500);assert.deepEqual(r.point(0),r.start);assert.deepEqual(r.point(1),r.end);
assert.throws(()=>makeRoute('DAD','DAD'));const polar=makeRoute('NRT','JFK');assert(polar.distance>9000&&polar.distance<12000);
for(let n=0;n<=100;n++){const p=polar.point(n/100);assert(Number.isFinite(p.lat)&&Math.abs(p.lon)<=180)}
const a=startFlight(newFlight(r)),b=startFlight(newFlight(r));for(let i=0;i<600;i++)advance(a,1);for(let i=0;i<60;i++)advance(b,10);assert(Math.abs(a.travel-b.travel)<1e-7);
a.paused=true;const prev=a.travel;advance(a,120);assert.equal(a.travel,prev);a.paused=false;a.auto=false;advance(a,60,{bank:1,pitch:1,throttle:1});assert(a.bank>0&&a.pitch>0&&a.trackOffset>0);a.auto=true;
const f=startFlight(newFlight(r)),seen=new Set([f.phase]);let last=0;for(let n=0;n<50000&&f.active;n++){advance(f,1);seen.add(f.phase);assert(f.progress>=last&&f.progress<=1&&Number.isFinite(f.altitude));last=f.progress}
assert.equal(f.phase,'arrival');assert.equal(f.velocity,0);assert.deepEqual(f.position,r.end);for(const ph of phases.slice(1))assert(seen.has(ph),ph);
console.log('FLIGHT CORE PASS',Math.round(r.distance),[...seen].join(','));
