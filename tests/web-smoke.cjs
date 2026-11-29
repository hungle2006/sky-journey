const {chromium}=require(process.env.SKY_WEB_DEPS+"/node_modules/playwright");
const http=require("node:http"),fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve("output/site"),types={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".glb":"model/gltf-binary",".json":"application/json"};
const server=http.createServer((req,res)=>{let f=path.resolve(root,"."+new URL(req.url,"http://localhost").pathname);if(f===root)f=path.join(root,"index.html");if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(f,(e,b)=>{if(e){res.writeHead(404).end();return}res.setHeader("Content-Type",types[path.extname(f)]||"application/octet-stream");res.end(b)})});
const reports=[];
(async()=>{let browser;const errors=[];try{
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 browser=await chromium.launch({headless:true,args:["--enable-webgl","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 async function fresh(width=960,height=640){
  const page=await browser.newPage({viewport:{width,height}});page.setDefaultTimeout(90000);
  page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  await page.goto("http://127.0.0.1:"+server.address().port+"/?qa=1");
  await page.waitForSelector("body[data-ready=true]",{timeout:90000});if(width<=800){await page.locator("#panelToggle").click();await page.locator("#adaptive").uncheck();await page.locator("#panelToggle").click()}else await page.locator("#adaptive").uncheck();if(width>800){const fits=await page.evaluate(()=>{const r=document.querySelector(".stage").getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&document.documentElement.scrollHeight<=innerHeight+1});assert(fits,"desktop stage must fit without page scroll")}return page;
 }
 async function frameAfter(page,action){
  const prev=await page.evaluate(()=>Number(document.body.dataset.frame));
  await action();await page.waitForFunction(n=>Number(document.body.dataset.frame)>n,prev,{timeout:90000});
 }
 async function shot(page,label,fullPage=false){
  const before=await page.evaluate(()=>Number(document.body.dataset.frame));
  await page.waitForFunction(n=>Number(document.body.dataset.frame)>n,before,{timeout:90000});
  const t=Date.now();const d=await page.evaluate(()=>window.skyCapture.freeze());
  try{
   assert.equal(d.renderedView,d.view);assert(Number(d.triangles)>0);
   if(d.view==="aircraft"){assert(Number(d.aircraftMeshesAfter)<Number(d.aircraftMeshesBefore)*.65,"aircraft batching budget");assert(Number(d.drawCalls)<160,"aircraft draw call budget");}
   await page.screenshot({path:"output/web-"+label+".png",fullPage,timeout:45000});
   const result={label,view:d.view,quality:d.quality,background:d.backgroundSize,drawCalls:Number(d.drawCalls),triangles:Number(d.triangles),fps:Number(d.fps||0),captureMs:Date.now()-t,adapter:d.adapter,windowMeshes:Number(d.windowSourceMeshes||0),cabinMeshes:Number(d.cabinSourceMeshes||0),aircraftMeshesBefore:Number(d.aircraftMeshesBefore||0),aircraftMeshesAfter:Number(d.aircraftMeshesAfter||0)};
   reports.push(result);console.log("CAPTURE PASS",JSON.stringify(result));
  }finally{await page.evaluate(()=>window.skyCapture.resume())}
 }
 async function view(page,v){await page.locator('.cameraBar button[data-view="'+v+'"]').click();await page.waitForFunction(v=>document.body.dataset.renderedView===v,v,{timeout:90000});assert.equal(await page.locator(".cameraBar button[aria-pressed=true]").count(),1);assert.equal(await page.locator("body").getAttribute("aria-pressed"),null);}
 let page=await fresh();assert.equal(await page.locator("body").getAttribute("data-fan-groups"),"2");assert.equal(await page.locator("body").getAttribute("data-airport-loaded"),"true");assert.equal(await page.locator("body").getAttribute("data-surface-count"),"4");
 for(const q of [".75","1","1.5"]){await frameAfter(page,()=>page.locator("#quality").selectOption(q));await shot(page,"quality-"+q)}
 await frameAfter(page,()=>page.locator("#quality").selectOption("1"));await shot(page,"exterior");
 await frameAfter(page,()=>page.locator("#quality").selectOption(".75"));
 for(const p of ["dawn","sunset","night"]){await frameAfter(page,()=>page.locator("#period").selectOption(p));await shot(page,p)}
 await frameAfter(page,()=>page.locator("#period").selectOption("day"));
 for(const w of ["cloudy","rain","fog","snow"]){await frameAfter(page,()=>page.locator("#weather").selectOption(w));await shot(page,w)}
 await page.close();
 page=await fresh(1366,850);await shot(page,"desktop-wide");await page.close();
 // Fresh contexts isolate view-specific failures instead of accumulating all weather GPU resources.
 for(const v of ["cabin","window","cockpit"]){page=await fresh();await view(page,v);await shot(page,v);
  if(v==="cabin")assert(Number(await page.locator("body").getAttribute("data-cabin-batched"))>=100);
  if(v==="window"){const d=await page.evaluate(()=>({...document.body.dataset}));assert(Number(d.windowSourceMeshes)>0&&Number(d.windowSourceMeshes)<Number(d.cabinSourceMeshes)*.65,"window geometry budget");}
  if(v==="cockpit")assert.equal(await page.locator("body").getAttribute("data-instruments"),"4");
  await page.close();
 }
 page=await fresh();await view(page,"cockpit");await page.locator("#sound").click();assert.equal(await page.locator("#sound").getAttribute("aria-pressed"),"true");await page.locator("#sound").click();assert.equal(await page.locator("#sound").getAttribute("aria-pressed"),"false");await page.locator("#hudToggle").click();assert.equal(await page.locator("#hudToggle").getAttribute("aria-pressed"),"true");await page.locator("#hudToggle").click();
 await page.locator("#rate").selectOption("16");await page.locator("#start").click();
 await page.waitForFunction(()=>parseInt(document.getElementById("percent").textContent)>0);await page.waitForFunction(()=>Number(document.body.dataset.instrumentSpeed)>0);
 await page.locator("#pause").click();const progress=await page.locator("#percent").textContent();await page.waitForTimeout(600);assert.equal(await page.locator("#percent").textContent(),progress);await page.locator("#cancelFlight").click();assert.equal(await page.locator("#percent").textContent(),"0%");
 await view(page,"aircraft");await page.locator("#start").click();await page.waitForFunction(()=>document.body.dataset.phase==="cruise",{},{timeout:180000});await shot(page,"cruise");await view(page,"window");await shot(page,"cruise-window");await view(page,"aircraft");await view(page,"aircraft");await page.locator("#cancelFlight").click();await page.waitForFunction(()=>document.body.dataset.phase==="gate"&&document.body.dataset.ground==="true");
 await page.locator("#origin").selectOption("CDG");await page.locator("#destination").selectOption("ZRH");await view(page,"aircraft");await page.locator("#start").click();
 await page.waitForFunction(()=>document.body.dataset.phase==="arrival",{},{timeout:180000});assert.equal(await page.locator("body").getAttribute("data-scenery"),"ZRH");assert.equal(await page.locator("body").getAttribute("data-ground"),"true");await shot(page,"arrival");await page.close();
 // Mobile is a separate context so it starts with actual mobile defaults.
 page=await fresh(390,844);assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)));await view(page,"window");await shot(page,"mobile",true);await page.locator("#panelToggle").click();assert.equal(await page.locator("#panelToggle").getAttribute("aria-expanded"),"true");await page.locator("#panelToggle").click();assert.equal(await page.locator("#panelToggle").getAttribute("aria-expanded"),"false");
 if(errors.length)throw Error(errors.join("; "));console.log("WEB SMOKE PASS");
 }finally{fs.writeFileSync("output/web-perf.json",JSON.stringify({note:"Software Chromium QA; captureMs includes GPU drain and screenshot, not hardware FPS benchmark",captures:reports,errors},null,2));if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
