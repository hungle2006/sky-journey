import assert from 'node:assert/strict';
import {cloudAtlas,backgroundBudget} from '../game/cloud-atlas.mjs';
const a=cloudAtlas(),b=cloudAtlas();assert.deepEqual(a,b);assert.equal(a.length,256*256*4);
let min=255,max=0,seam=0;for(let y=0;y<256;y++){seam+=Math.abs(a[y*1024]-a[y*1024+1020]);for(let x=0;x<256;x++){const v=a[(y*256+x)*4];min=Math.min(min,v);max=Math.max(max,v);}}
assert(max-min>75);assert(seam/256<12,"tile seam");
for(const q of [.75,1,1.5]){const s=backgroundBudget(q,1920,1080);assert(s.width<=720&&s.height<=720&&s.width>0);assert(Math.abs(s.width/s.height-1920/1080)<.02)}
console.log("CLOUD ATLAS PASS",min,max,"seam",seam/256);
