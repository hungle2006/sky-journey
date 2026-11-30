import assert from 'node:assert/strict';
import {journeyAt} from '../game/journey-timeline.mjs';

const distance = 3900;
const phases = new Set();
let last = journeyAt(0, distance);
for (let i = 0; i <= 1000; i++) {
  const next = journeyAt(i / 1000, distance);
  phases.add(next.phase);
  assert(next.travel >= last.travel && next.travel <= distance);
  assert(next.altitude >= 0 && next.sunset >= last.sunset);
  last = next;
}
assert.deepEqual([...phases], ['gate','taxi','takeoff','climb','cruise','descent','approach','arrival']);
assert.equal(journeyAt(.5, distance).altitude, 10500);
assert.equal(journeyAt(.97, distance).altitude, 0);
assert.equal(journeyAt(.97, distance).rollout, 0);
assert.equal(last.rollout, 1);
assert.equal(last.velocity, 0);
assert.equal(last.sunset, 1);
console.log('Journey timeline: eight stages, sunset, touchdown and rollout passed.');
