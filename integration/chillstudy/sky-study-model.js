/* Sky Journey phase B: derive flight progress from the study timer. */
(()=>{'use strict';
const ports=['DAD','NRT','CDG','ZRH','JFK','OSL'];
function validConfig(c){return !!c&&ports.includes(c.from)&&ports.includes(c.to)&&c.from!==c.to&&['window','window-close','cabin','cockpit','aircraft'].includes(c.view)&&['dawn','day','sunset','night'].includes(c.period)&&['clear','cloudy','rain','fog','snow'].includes(c.weather)&&Number.isInteger(c.minutes)&&c.minutes>=1&&c.minutes<=180}
function progress(s){return s&&Number.isFinite(s.durationSeconds)&&s.durationSeconds>0&&Number.isFinite(s.seconds)?Math.min(1,Math.max(0,1-s.seconds/s.durationSeconds)):0}
function classify(s){if(!s)return 'unavailable';if(s.free&&(s.running||s.seconds>0))return 'blocked';if(s.running||s.phase==='paused')return !s.free&&['focus','deep'].includes(s.mode)?'existing':'blocked';return 'new'}
globalThis.ChillSkyStudyModel=Object.freeze({validConfig,progress,classify});})();
