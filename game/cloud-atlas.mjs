// Original tileable density/height atlas. No expensive 3D hash loops in the pixel shader.
export function cloudAtlas(size=256,seed=441){
 let s=seed>>>0;const rand=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
 const levels=[4,8,16,32,64].map(n=>({n,grid:Float32Array.from({length:n*n},rand)}));
 const fade=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t;
 function sample(l,u,v){const {n,grid}=l,x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),fx=fade(x-i),fy=fade(y-j);
 const at=(a,b)=>grid[((b%n+n)%n)*n+(a%n+n)%n];
 return mix(mix(at(i,j),at(i+1,j),fx),mix(at(i,j+1),at(i+1,j+1),fx),fy)}
 const pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){let u=x/size,v=y/size;const warp=sample(levels[1],u,v)-.5;
 const a=sample(levels[0],u+warp*.07,v+warp*.045),b=sample(levels[1],u,v),c=sample(levels[2],u,v),d=sample(levels[3],u,v),e=sample(levels[4],u,v);
 const density=a*.38+b*.29+c*.19+d*.10+e*.04,k=(y*size+x)*4;
 pixels[k]=Math.round(density*255);pixels[k+1]=Math.round((a*.62+b*.28+c*.10)*255);pixels[k+2]=Math.round((c*.5+d*.35+e*.15)*255);pixels[k+3]=255;}
 return pixels;
}
export function backgroundBudget(q,width,height){const scale=q<.9?.32:q<1.2?.45:.6,cap=q<.9?384:q<1.2?512:720;const k=Math.min(scale,cap/Math.max(1,width,height));return {width:Math.max(2,Math.round(width*k)),height:Math.max(2,Math.round(height*k)),interval:q<.9?.16:q<1.2?.10:.066};}
