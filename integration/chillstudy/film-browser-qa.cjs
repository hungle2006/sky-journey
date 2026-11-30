const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const preview = process.env.SKY_FILMS_PREVIEW;
  const proxy = new URL(process.env.HTTPS_PROXY);
  const browser = await chromium.launch({headless:true, executablePath:'/tmp/chromium', proxy:{server:proxy.origin,username:decodeURIComponent(proxy.username),password:decodeURIComponent(proxy.password)},args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},ignoreHTTPSErrors:true});
    const traffic = [], pageErrors = [];
    page.on('request', r => traffic.push(new URL(r.url()).pathname));
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.addInitScript(()=>{const now=Date.now;Date.now=()=>now()+(window.qaOffset||0);});
    await page.goto(preview+'/#skyjourney',{waitUntil:'domcontentloaded'});
    await page.locator('#skyOpenFilm').waitFor();
    await page.locator('.sky-art img').evaluate(el => el.decode());
    const state=()=>page.evaluate(()=>window.ChillStudySession.snapshot());
    const initial=await state();
    assert(!traffic.some(path => path.endsWith('.mp4') || path.startsWith('/sky-journey/game/')));
    await page.screenshot({path:'merge-studio/launch.png'});
    await page.locator('#skyOpenFilm').click();
    const playing = () => page.waitForFunction(() => document.querySelector('#skyFilmVideo').currentTime > 0.2,null,{timeout:25000});
    await playing();
    assert(await page.locator('#skyFilmVideo').evaluate(v => v.muted && v.duration > 7));
    await page.screenshot({path:'merge-studio/cruise.png'});
    await page.locator('[data-film=takeoff]').click();
    await playing();
    assert(await page.locator('#skyFilmVideo').evaluate(v => v.duration > 13));
    await page.locator('#skyFilmVideo').evaluate(v => { v.currentTime = 9; });
    await page.waitForFunction(() => !document.querySelector('#skyFilmVideo').seeking && document.querySelector('#skyFilmVideo').currentTime >= 9);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!document.querySelector('#skyFilm').open && !document.querySelector('#skyFilmVideo').hasAttribute('src'));
    assert.equal((await state()).phase, initial.phase);
    await page.setViewportSize({width:390,height:844});
    await page.locator('#skyOpenFilm').click();
    await playing();
    const dialog=await page.locator('#skyFilm').boundingBox();
    assert(dialog.x >= 0 && dialog.x+dialog.width <= 391);
    await page.screenshot({path:'merge-studio/mobile-film.png'});
    await page.locator('#skyFilmClose').click();
    await page.setViewportSize({width:1366,height:768});
    await page.locator('#skyMinutes').fill('2');
    await page.locator('#skyOpenStudy').click();
    await page.waitForFunction(()=>document.querySelector('#skyjourney').dataset.state==='running',null,{timeout:90000});
    assert.notEqual((await state()).phase, 'running');
    const flight=page.frames().find(frame=>frame.url().includes('/game/'));
    assert(flight);
    for (const view of ['cabin','cockpit','window-close','aircraft']) {
      await page.locator('#skyCameraLive').selectOption(view);
      await flight.waitForFunction(name=>document.body.dataset.renderedView===name,view,{timeout:40000});
    }
    await page.locator('#skyStudyStart').click();
    await flight.waitForFunction(()=>document.body.dataset.phase==='takeoff',null,{timeout:25000});
    await page.evaluate(()=>window.qaOffset=122000);
    await page.waitForFunction(()=>document.querySelector('#skyStudyPhase').textContent.includes('Đã hạ cánh'),null,{timeout:40000});
    assert.equal((await state()).phase,'completed');
    assert.deepEqual(pageErrors,[]);
    console.log('PASS: films, no eager MP4/3D, seek, Escape, mobile width, all 3D cameras, takeoff, timer and landing');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
