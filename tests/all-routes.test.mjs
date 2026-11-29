import assert from 'node:assert/strict';
import {ports,makeRoute,newFlight,startFlight,advance,bearing} from '../game/flight.mjs';
import {sceneryState} from '../game/world-state.mjs';
let count=0;
for(const a of ports)for(const b of ports){if(a===b)continue;const route=makeRoute(a[0],b[0]),f=startFlight(newFlight(route));let prior=0;
 for(let n=0;n<10000&&f.active;n++){advance(f,60);assert(f.progress>=prior&&f.progress<=1);prior=f.progress;assert(Number.isFinite(f.heading)&&Number.isFinite(f.altitude));}
 assert.equal(f.phase,"arrival");assert.deepEqual(f.position,route.end);
 const expected=bearing(route.point(.9999),route.end);assert(Math.abs(((f.heading-expected+540)%360)-180)<.001,"arrival course mismatch");
 assert.equal(sceneryState(f).code,b[0]);assert.equal(sceneryState(f).gear,1);count++;
}assert.equal(count,30);console.log("ALL ROUTES PASS",count);
