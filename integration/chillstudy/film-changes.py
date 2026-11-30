from pathlib import Path

source = Path('chillstudy/src')
page = source / 'index.html'
html = page.read_text().replace('sanctuary647rc1', 'sanctuary647rc2').replace('6.4.7 RC1', '6.4.7 RC2')
old = '<figure class="sky-art"><img src="/sky-journey/cover.png" alt="Góc nhìn ghế cửa sổ từ game Sky Journey hiện tại" width="960" height="800" decoding="async"><figcaption><span>Ghế cạnh cửa sổ</span><small>Ảnh từ game hiện tại</small></figcaption></figure>'
new = '''<figure class="sky-art">
<img src="/sky-journey/films/647rc2/cover.webp" alt="Cánh máy bay trên tầng mây nhìn từ ghế cửa sổ" width="960" height="540" decoding="async">
<figcaption><span>Trên tầng mây</span><button id="skyOpenFilm" type="button" aria-haspopup="dialog">▶ Xem phim</button></figcaption>
</figure>
<dialog id="skyFilm" class="sky-film" aria-labelledby="skyFilmTitle">
<div class="sky-film-head"><h3 id="skyFilmTitle">Phim Sky Journey</h3><button type="button" id="skyFilmClose" autofocus>Đóng</button></div>
<div class="sky-film-tabs" role="group" aria-label="Chọn đoạn phim"><button type="button" data-film="cruise" aria-pressed="true">Trên tầng mây</button><button type="button" data-film="takeoff" aria-pressed="false">Cất cánh trong game</button></div>
<video id="skyFilmVideo" aria-label="Trên tầng mây" preload="none" controls playsinline muted></video>
<p id="skyFilmStatus" role="status">Cảnh ngoại thất và ghế cửa sổ dựng bằng Blender.</p>
</dialog>'''
assert html.count(old) == 1
page.write_text(html.replace(old, new))

script = source / 'features' / 'sky-journey.js'
js = script.read_text()
entry = """  const film = $('skyFilm'), filmVideo = $('skyFilmVideo'), filmStatus = $('skyFilmStatus');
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
"""
assert js.count("  const model = globalThis.ChillSkyStudyModel") == 1
js = js.replace("  const model = globalThis.ChillSkyStudyModel", entry + "  const model = globalThis.ChillSkyStudyModel")
js = js.replace("  function close() {\n    removeFrame();", "  function close() {\n    closeFilm();\n    removeFrame();")
js = js.replace("    journeyStage=''; kind = mode;", "    closeFilm();\n    journeyStage=''; kind = mode;")
js = js.replace("if (document.hidden) send('mute'); else paint();", "if (document.hidden) { filmVideo.pause(); send('mute'); } else paint();")
script.write_text(js)

css = source / 'styles' / '95-sky-lounge.css'
with css.open('a') as f:
    f.write('''
#skyjourney .sky-art img{object-position:57% center}
#skyjourney .sky-art figcaption{align-items:center}
#skyjourney #skyOpenFilm{min-height:40px;padding:6px 12px;background:#102b39;color:#faf8f2;border:1px solid #ffffff67;border-radius:9px;white-space:nowrap}
#skyjourney .sky-film{width:min(760px,calc(100% - 24px));max-height:calc(100% - 24px);padding:16px;box-sizing:border-box;border:1px solid #5c777e;border-radius:16px;background:#142f3a;color:#faf8f2}
#skyjourney .sky-film::backdrop{background:#071a25be}
#skyjourney .sky-film-head,#skyjourney .sky-film-tabs{display:flex;gap:8px;align-items:center}
#skyjourney .sky-film-head{justify-content:space-between;margin-bottom:10px}
#skyjourney .sky-film-head h3{margin:0;color:inherit;font-size:18px}
#skyjourney .sky-film button{min-height:44px;background:#284854;color:#faf8f2;border:1px solid #64838e}
#skyjourney .sky-film button[aria-pressed=true]{background:#eadebe;color:#182e38;border-color:#eadebe}
#skyjourney .sky-film video{display:block;width:100%;max-height:58dvh;aspect-ratio:16/9;background:#081923;margin-top:12px;border-radius:9px}
#skyjourney .sky-film p{margin:10px 0 0;color:#e1e8e5;font-size:13px}
''')
