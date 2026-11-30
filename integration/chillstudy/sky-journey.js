/* The parent owns study time. The sandbox owns only rendering and flight controls. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const host = $('skyFrame'), panel = $('skyjourney');
  if (!host || !panel) return;
  const film = $('skyFilm'), filmVideo = $('skyFilmVideo'), filmStatus = $('skyFilmStatus');
  const filmButtons = Array.from(film.querySelectorAll('[data-film]'));
  const clips = {
    cruise: {title:'Trên tầng mây', description:'Cảnh ngoại thất và ghế cửa sổ dựng bằng Blender.'},
    takeoff: {title:'Cất cánh trong game', description:'Ghi từ góc nhìn ngoại thất trong chuyến bay 3D.'}
  };
  function playFilm(key) {
    const clip = clips[key];
    for (const button of filmButtons) button.setAttribute('aria-pressed', String(button.dataset.film === key));
    filmStatus.textContent = clip.description;
    filmVideo.setAttribute('aria-label', clip.title);
    filmVideo.poster = key === 'cruise' ? '/sky-journey/films/647rc2/cover.webp' : '';
    filmVideo.defaultMuted = filmVideo.muted = true;
    filmVideo.src = '/sky-journey/films/647rc2/' + key + '.mp4';
    filmVideo.play().catch(() => {}); // Native controls also allow playback when autoplay is blocked.
  }
  function releaseFilm() {
    filmVideo.pause();
    if (filmVideo.hasAttribute('src')) {
      filmVideo.removeAttribute('src');
      filmVideo.load();
    }
  }
  function closeFilm() {
    releaseFilm();
    if (film.open) film.close();
  }
  $('skyOpenFilm').addEventListener('click', () => { film.showModal(); playFilm('cruise'); });
  $('skyFilmClose').addEventListener('click', closeFilm);
  film.addEventListener('close', releaseFilm);
  for (const button of filmButtons) button.addEventListener('click', () => playFilm(button.dataset.film));
  filmVideo.addEventListener('error', () => {
    if (film.open && filmVideo.hasAttribute('src')) filmStatus.textContent = 'Chưa tải được đoạn phim. Hãy chọn lại để thử lần nữa.';
  });
  filmVideo.addEventListener('volumechange', () => {
    if (film.open && !filmVideo.paused && !filmVideo.muted && filmVideo.volume > 0) globalThis.ChillStudyAudio?.stop();
  });
  const model = globalThis.ChillSkyStudyModel, channel = 'chill-sky-451-b';
  const read = () => globalThis.ChillStudySession?.snapshot();
  let frame = null, timeout = 0, active = false, kind = null, ready = false;
  let config = null, attachedId = null, finished = false, lastPayload = '', requestId = 0;
  let journeyStage = '';
  const stageNames={flare:'Nâng mũi trước khi chạm đất',rotate:'Nâng mũi cất cánh',pushback:'Rời vị trí đỗ',landing:'Hạ cánh',gate:'Tại sân đỗ',taxi:'Lăn ra đường băng',takeoff:'Cất cánh',climb:'Leo cao',cruise:'Bay hành trình',descent:'Hạ độ cao',approach:'Tiếp cận đường băng',arrival:'Chạm bánh và giảm tốc',landed:'Đã hạ cánh'};
  let launchMode = 'study', state = 'ready', lastOrigin = $('skyOrigin').value, lastDestination = $('skyDestination').value;
  function setState(next, message) {
    state = next; panel.dataset.state = next;
    panel.setAttribute('aria-busy', String(next === 'loading' || next === 'starting'));
    $('skyRetry').hidden = next !== 'error';
    $('skyClose').textContent = next === 'loading' || next === 'starting' ? 'Hủy tải' : 'Thoát';
    if (message) $('skyStatus').textContent = message;
  }
  function send(type, data = {}) {
    // The sandbox intentionally has an opaque origin. Source + channel are validated on reception.
    if (frame?.contentWindow) frame.contentWindow.postMessage({channel, type, ...data}, '*');
  }
  function error(message) { $('skyError').textContent = message; $('skyError').hidden = false; }
  function fit() {
    if (!frame) return;
    const nav = $('studioNavigation');
    const bottom = nav && innerWidth <= 740 ? Math.max(0, innerHeight - nav.getBoundingClientRect().top) : 0;
    host.style.setProperty('--sky-available', Math.max(240, Math.floor(innerHeight - host.getBoundingClientRect().top - bottom - 18)) + 'px');
  }
  function removeFrame() {
    clearTimeout(timeout); timeout = 0;
    if (frame) { send('dispose'); frame.src = 'about:blank'; frame.remove(); frame = null; }
    requestId++; ready = false;
  }
  function fail(reason) {
    if (!frame && state !== 'loading' && state !== 'starting') return;
    $('skyFallbackRetry').hidden = false; $('skyFallback').querySelector('p').textContent = 'Chuyến bay chưa thể cất cánh.';
    removeFrame(); setState('error', 'Chuyến bay tạm thời chưa sẵn sàng');
    host.hidden = true; $('skyStudyBar').hidden = true;
    $('skyFallback').hidden = false; $('skyFallbackReason').textContent = reason;
    $('skyError').hidden = true;
  }
  function close() {
    closeFilm();
    removeFrame();
    panel.classList.remove('sky-playing', 'sky-immersive'); panel.removeAttribute('data-mode');
    // Keep the shared study session alive when leaving the flight.
    if (kind === 'study') globalThis.ChillStudyAudio?.stop();
    kind = null; attachedId = null; finished = false; lastPayload = '';
    for (const id of ['skyFrame', 'skyControls', 'skyStudyBar', 'skyFallback', 'skyError']) $(id).hidden = true;
    $('skyLaunch').hidden = false;
    $('skyImmersive').setAttribute('aria-pressed', 'false'); $('skyImmersive').textContent = 'Ẩn thông tin';
    setState('ready');
  }
  function currentConfig() {
    return {from:$('skyOrigin').value, to:$('skyDestination').value, minutes:Number($('skyMinutes').value), view:$('skyView').value, period:$('skyPeriod').value, weather:$('skyWeather').value, quality:$('skyQuality').value, arrivalLight:$('skyArrivalLight').value};
  }
  function open(mode) {
    if (!active || frame || ['loading', 'starting', 'running'].includes(state)) return;
    const c = currentConfig();
    if (!model.validConfig(c)) { error('Chọn hai sân bay khác nhau và thời lượng từ 1 đến 180 phút.'); return; }
    if (mode === 'study' && model.classify(read()) === 'blocked') { error('Bạn đang có phiên nghỉ hoặc bấm giờ. Hãy hoàn tất phiên đó trong Góc học trước.'); return; }
    closeFilm();
    journeyStage=''; kind = mode; panel.dataset.mode=mode; $('skyImmersive').hidden=mode!=='study'; config = c; ready = false; attachedId = null; finished = false; lastPayload = ''; requestId++;
    globalThis.ChillStudyAudio?.stop(); window.dispatchEvent(new CustomEvent('chill:studio-audio'));
    $('skyLaunch').hidden = true; host.hidden = false; $('skyControls').hidden = false;
    $('skyStudyBar').hidden = true; $('skyFallback').hidden = false; $('skyFallback').querySelector('p').textContent = 'Đang chuẩn bị chuyến bay…';
    $('skyFallbackReason').textContent = 'Đang mở không gian 3D. Bạn có thể hủy tải bất cứ lúc nào.';
    $('skyFallbackRetry').hidden = true; $('skyError').hidden = true;
    setState('loading', 'Đang mở không gian 3D…');
    $('skyClose').focus();
    frame = document.createElement('iframe'); frame.title = 'Sky Journey — không gian bay 3D';
    frame.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); frame.setAttribute('allow', 'fullscreen'); frame.referrerPolicy = 'no-referrer';
    frame.src = '/sky-journey/game/4.5.1/?mode=' + mode + '&bridge=quiet1';
    frame.addEventListener('error', () => fail('Không tải được game. Kiểm tra kết nối rồi thử lại.'), {once:true});
    host.replaceChildren(frame); panel.classList.add('sky-playing');
    if(mode==='study')fit();
    timeout = setTimeout(() => fail('Tải game quá lâu. Kiểm tra kết nối hoặc thử đồ họa Thấp. Bạn vẫn có thể học ở Góc học.'), 60000);
  }
  function retry() {
    if (state !== 'error') return;
    $('skyFallbackRetry').hidden = false;
    const mode = kind || launchMode; setState('ready'); open(mode);
  }
  function markReady() {
    ready = true; clearTimeout(timeout); setState('running', kind === 'study' ? 'Chill Flight · Chuyến bay sẵn sàng' : 'Flight Simulator · Sẵn sàng khởi hành');
    $('skyCameraLive').value=config.view; $('skyCameraLive').hidden=kind!=='study';
    $('skyFallback').hidden = true; host.hidden = false; $('skyStudyBar').hidden = kind !== 'study';
    $('skyError').hidden = true; requestAnimationFrame(fit); paint(); if(kind==='study')$('skyStudyStart').focus({preventScroll:true});
  }
  function paint() {
    if (!active || !frame || kind !== 'study' || !ready) return;
    const s = read(); if (!s) return;
    const same = attachedId !== null && s.id === attachedId && !s.free && ['focus','deep'].includes(s.mode);
    if (attachedId && !same) { attachedId = null; finished = false; send('study', {running:false,progress:0,completed:false}); error('Phiên học đã thay đổi. Chọn Bắt đầu học để liên kết lại.'); }
    const done = same && s.phase === 'completed'; if (done) finished = true;
    const sec = Math.max(0, Math.floor(same || model.classify(s) === 'existing' ? s.seconds : config.minutes * 60));
    $('skyClock').textContent = String(Math.floor(sec / 60)).padStart(2,'0') + ':' + String(sec % 60).padStart(2,'0');
    $('skyStudyPhase').textContent = finished ? (journeyStage==='landed'?'Phiên học hoàn thành · Đã hạ cánh':'Phiên học hoàn thành · Đang kết thúc chuyến bay') : same ? (s.running ? 'Đang tập trung' : 'Đã tạm dừng') : model.classify(s) === 'existing' ? 'Có phiên học đang diễn ra' : 'Chuyến bay sẵn sàng';
    $('skyStudyStart').disabled = finished || model.classify(s) === 'blocked';
    $('skyStudyStart').textContent = finished ? 'Đã hoàn thành' : same ? (s.running ? 'Tạm dừng' : 'Tiếp tục') : model.classify(s) === 'existing' ? 'Dùng phiên học hiện tại' : 'Bắt đầu học';
    const progress = same ? model.progress(s) : 0;
    $('skyProgress').value = progress * 100; $('skyRouteLabel').textContent = config.from + ' → ' + config.to + ' · ' + (stageNames[journeyStage]||'Hành trình mô phỏng');
    if (same) { const payload = {running:s.running,progress,completed:done}; const key = JSON.stringify(payload); if (key !== lastPayload) { lastPayload = key; send('study', payload); } }
    $('skyMusic').textContent = globalThis.ChillStudyAudio?.playing() ? 'Tạm dừng nhạc' : 'Phát nhạc Chill Study';
  }
  function startStudy() {
    if (!ready || kind !== 'study' || finished) return;
    const session = globalThis.ChillStudySession, s = read(); if (!session || !s) return;
    if (attachedId && s.id === attachedId) { session.toggle(); paint(); return; }
    const result = session.startFlightStudy(config.minutes);
    if (!result.ok || !result.id) { error(result.message || 'Không thể xác nhận phiên học.'); return; }
    attachedId = result.id; lastPayload = ''; $('skyError').hidden = true; paint();
  }
  const reasons = {
    webgl: 'Trình duyệt hiện tại chưa mở được WebGL 2. Hãy bật tăng tốc đồ họa hoặc dùng trình duyệt hỗ trợ. Bạn vẫn có thể tiếp tục học ở Góc học.',
    assets: 'Không tải được tài nguyên 3D. Kiểm tra kết nối rồi thử lại.',
    context: 'Kết nối đồ họa đã bị gián đoạn. Thử tải lại với chất lượng Thấp.',
    camera: 'Góc nhìn chưa tải xong. Chọn góc nhìn khác hoặc thử lại.'
  };
  window.addEventListener('message', e => {
    if (!frame || e.source !== frame.contentWindow || e.origin !== 'null' || !e.data || typeof e.data !== 'object' || e.data.channel !== channel) return;
    const d = e.data;
    if (d.type === 'stage' && ['engine','models','render'].includes(d.stage)) {
      const text = {engine:'Đang mở bộ dựng 3D…',models:'Đang tải mô hình máy bay…',render:'Đang dựng góc nhìn đầu tiên…'}[d.stage];
      $('skyStatus').textContent = text; $('skyFallbackReason').textContent = text;
    } else if(d.type==='restore-controls'&&panel.classList.contains('sky-immersive')){$('skyImmersive').click();$('skyImmersive').focus();
    } else if(d.type==='journey'&&Object.hasOwn(stageNames,d.stage)){journeyStage=d.stage;paint();
    } else if (d.type === 'ready' && state === 'loading') {
      setState('starting', 'Đang chuẩn bị góc nhìn…'); send('configure', {config,requestId});
    } else if (d.type === 'configured' && state === 'starting' && d.requestId === requestId) markReady();
    else if (d.type === 'error') { $('skyFallbackRetry').hidden = false; $('skyFallback').querySelector('p').textContent = 'Chuyến bay chưa thể cất cánh.'; fail(reasons[d.code] || reasons.assets); }
    else if (d.type === 'audio-on') { globalThis.ChillStudyAudio?.stop(); window.dispatchEvent(new CustomEvent('chill:studio-audio')); paint(); }
  });
  function updateLaunch() {
    const study = launchMode === 'study';
    $('skyChooseStudy').setAttribute('aria-pressed', String(study)); $('skyChooseSimulator').setAttribute('aria-pressed', String(!study));
    $('skyOpenStudy').hidden = !study; $('skyOpen').hidden = study;
    // Duration is retained for switching modes; simulator never starts the timer.
    $('skyDurationLabel').hidden = !study;
    $('skyModeDescription').textContent = study ? 'Chọn chỗ ngồi, ngắm mây trôi. Một khoảng yên dành riêng cho việc học.' : 'Tự điều khiển máy bay, đổi góc nhìn và khám phá thế giới 3D theo nhịp riêng.';
    $('skyLaunchNote').textContent = study ? 'Bạn chọn bắt đầu đồng hồ sau khi chuyến bay sẵn sàng.' : 'Chơi mô phỏng không tự cộng thời gian học.';
    $('skyFromCode').textContent = $('skyOrigin').value; $('skyToCode').textContent = $('skyDestination').value;
  }
  $('skyChooseStudy').addEventListener('click', () => { launchMode = 'study'; updateLaunch(); });
  $('skyChooseSimulator').addEventListener('click', () => { launchMode = 'simulator'; updateLaunch(); });
  for (const id of ['skyOrigin','skyDestination']) $(id).addEventListener('change', () => {
    if ($('skyOrigin').value === $('skyDestination').value) {
      if (id === 'skyOrigin') $('skyDestination').value = lastOrigin; else $('skyOrigin').value = lastDestination;
    }
    lastOrigin = $('skyOrigin').value; lastDestination = $('skyDestination').value; updateLaunch();
  });
  $('skySwap').addEventListener('click', () => {
    const from = $('skyOrigin').value; $('skyOrigin').value = $('skyDestination').value; $('skyDestination').value = from;
    lastOrigin = $('skyOrigin').value; lastDestination = $('skyDestination').value; updateLaunch();
  });
  $('skyOpen').addEventListener('click', () => open('simulator')); $('skyOpenStudy').addEventListener('click', () => open('study'));
  $('skyStudyStart').addEventListener('click', startStudy);
  $('skyRetry').addEventListener('click', retry); $('skyFallbackRetry').addEventListener('click', retry);
  $('skyClose').addEventListener('click', () => { close(); $(launchMode === 'study' ? 'skyOpenStudy' : 'skyOpen').focus(); });
  $('skyCameraLive').addEventListener('change',()=>{if(ready)send('camera',{view:$('skyCameraLive').value})});
  $('skyMusic').addEventListener('click', () => { if (!ready) return; send('mute'); globalThis.ChillStudyAudio?.toggle(); paint(); });
  window.addEventListener('chill:studio-audio', () => { if (frame && globalThis.ChillStudyAudio?.playing()) send('mute'); });
  document.addEventListener('keydown', event=>{if(event.key==='Escape'&&panel.classList.contains('sky-immersive'))$('skyImmersive').click();});
  $('skyImmersive').addEventListener('click', () => {
    const hidden = panel.classList.toggle('sky-immersive'); $('skyImmersive').setAttribute('aria-pressed', String(hidden));
    $('skyImmersive').textContent = hidden ? 'Hiện điều khiển' : 'Ẩn thông tin'; send('immersive',{enabled:hidden}); requestAnimationFrame(fit);
  });
  $('skyFullscreen').addEventListener('click', async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else if (panel.requestFullscreen) await panel.requestFullscreen(); else throw Error(); } catch { error('Trình duyệt không hỗ trợ toàn màn hình.'); } });
  window.addEventListener('resize', fit); document.addEventListener('fullscreenchange', () => requestAnimationFrame(fit));
  window.addEventListener('pagehide', close);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { filmVideo.pause(); send('mute'); } else paint(); });
  setInterval(paint, 500); updateLaunch(); setState('ready');
  globalThis.ChillSkyJourney = Object.freeze({setActive(value) { active = !!value; if (!active) close(); }});
})();
