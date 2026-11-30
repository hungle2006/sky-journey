// Original procedural aircraft ambience; opt-in and no network or recorded tracks.
export function createFlightAudio(){
 let ctx=null,master=null,noiseGain=null,toneGain=null,windFilter=null,osc=null,enabled=false;
 async function enable(){
  if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error("AudioContext unavailable");ctx=new AC();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
   const length=ctx.sampleRate*4,buf=ctx.createBuffer(1,length,ctx.sampleRate),data=buf.getChannelData(0);let seed=27,last=0;
   for(let i=0;i<length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;last=.94*last+.06*(seed/4294967296*2-1);data[i]=last*2.1}
   const source=ctx.createBufferSource();source.buffer=buf;source.loop=true;windFilter=ctx.createBiquadFilter();windFilter.type="lowpass";windFilter.frequency.value=550;noiseGain=ctx.createGain();noiseGain.gain.value=.12;source.connect(windFilter).connect(noiseGain).connect(master);source.start();
   osc=ctx.createOscillator();osc.type="sine";osc.frequency.value=54;toneGain=ctx.createGain();toneGain.gain.value=.024;osc.connect(toneGain).connect(master);osc.start();
  }await ctx.resume();enabled=true;master.gain.setTargetAtTime(.45,ctx.currentTime,.25);
 }
 function disable(){enabled=false;if(ctx)master.gain.setTargetAtTime(0,ctx.currentTime,.15)}
 function update(f,view){if(!ctx||!enabled)return;const t=ctx.currentTime,inside=view!=="aircraft",power=f.active&&!f.paused?f.throttle:.12;noiseGain.gain.setTargetAtTime(.045+power*.12,t,.2);toneGain.gain.setTargetAtTime(.014+power*.045,t,.2);osc.frequency.setTargetAtTime(42+power*55,t,.22);windFilter.frequency.setTargetAtTime(inside?260+power*190:650+power*750,t,.2);master.gain.setTargetAtTime(f.paused?0:.45,t,.2)}
 return {dispose(){enabled=false;if(ctx){void ctx.close();ctx=null}},enable,disable,update,get enabled(){return enabled}};
}
