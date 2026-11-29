import assert from 'node:assert/strict';
import {makeRoute,newFlight,startFlight,advance} from '../game/flight.mjs';
import {sceneryState,terrainHeight,profiles} from '../game/world-state.mjs';
const f=newFlight(makeRoute("DAD","NRT"));assert.equal(sceneryState(f).code,"DAD");assert.equal(sceneryState(f).gear,1);assert(sceneryState(f).groundVisible);
const seen=new Set();startFlight(f);for(let i=0;i<50000&&f.active;i++){advance(f,1);const s=sceneryState(f);seen.add(f.phase);assert(Number.isFinite(s.groundY));assert(s.gear>=0&&s.gear<=1);if(f.phase==="cruise")assert(!s.groundVisible&&s.cloudVisible);if(f.phase==="approach")assert.equal(s.code,"NRT")}
assert(seen.has("cruise")&&seen.has("approach"));assert.equal(sceneryState(f).code,"NRT");assert.equal(sceneryState(f).gear,1);assert(sceneryState(f).groundVisible);
for(const p of Object.values(profiles))for(const x of [-800,0,800])for(const z of [-25,0,200])assert.equal(terrainHeight(x,z,p.kind),0);
console.log("WORLD STATE PASS", [...seen].join(","));
