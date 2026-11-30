/* Installed before the module graph: WebGL and module-import failures must reach the parent. */
(() => {
 const channel='chill-sky-451-b',origin=location.origin;
 let failed=false;
 function post(type,data={}){if(parent!==window)parent.postMessage({channel,type,...data},origin)}
 globalThis.skyBootStage=stage=>{if(!failed)post('stage',{stage})};
 globalThis.skyBootError=code=>{if(failed)return;failed=true;post('error',{code})};
 addEventListener('error',()=>globalThis.skyBootError(/WebGL/i.test(document.getElementById('status')?.textContent||'')?'webgl':'assets'),true);
 addEventListener('unhandledrejection',()=>globalThis.skyBootError(/WebGL/i.test(document.getElementById('status')?.textContent||'')?'webgl':'assets'),true);
 globalThis.skyBootStage('engine');
})();
