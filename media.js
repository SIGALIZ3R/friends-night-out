/* Friends Night Out \u2014 full-screen event media layer.
   API:
     FNOMedia.mount(el, venue, opts?) -> handle   fills `el` (position:relative recommended) with video or
                                                   Ken Burns photo crossfade + name/area/price overlay
     FNOMedia.unmount(el?)                         tear down one mount (or every mount if no el)
     FNOMedia.next(el) / FNOMedia.pause(el,bool)   manual control
   venue: venues.json shape {name, area, type, vibe[], priceTHB, closes, nearestBTS_MRT, walkMinFromStation, photos[], video}
          or the in-app EVENTS shape {t, v, cat, price, start, dur, ...}. Missing media -> warm aura fallback.
   opts:  {info:true, bars:true, pad:<px reserved at bottom for host buttons>, interval:<ms per photo>}
   The layer is pointer-events:none, so the host's swipe/drag on `el` keeps working. */
(function(){
  'use strict';
  const MOUNTS = new Map();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function norm(v){
    v = v || {};
    /* Diego 3's media/manifest.js: window.FNO_MEDIA_MANIFEST[id] = {photos, video, credit} (JS global so it works on file://) */
    const MF = window.FNO_MEDIA_MANIFEST, mf = MF && v.id != null && MF[v.id];
    if (mf && !(Array.isArray(v.photos) && v.photos.length) && !v.video) {
      v = Object.assign({}, v, {photos: mf.photos || [], video: mf.video || null, photosRemote: v.photosRemote || mf.photosRemote, credit: v.credit || mf.credit});
    }
    const photos = (Array.isArray(v.photos) ? v.photos : (v.photo ? [v.photo] : (v.img ? [v.img] : []))).filter(Boolean);
    const hh = h => { if (h == null || h === '') return ''; if (typeof h === 'string') return h;
      const H = Math.floor(h) % 24, M = Math.round((h % 1) * 60); return String(H).padStart(2,'0') + ':' + String(M).padStart(2,'0'); };
    const price = v.priceTHB != null ? v.priceTHB : v.price;
    let closes = v.closes || '';
    if (!closes && v.start != null && v.dur != null) closes = hh(v.start + v.dur);
    const station = v.nearestBTS_MRT || '';
    const walk = v.walkMinFromStation != null ? v.walkMinFromStation : (v.bts != null ? v.bts : null);
    const remote = Array.isArray(v.photosRemote) ? v.photosRemote : [];
    const TYPE = {rooftop:'Rooftop', cocktail:'Cocktail bar', live:'Live music', wine:'Wine bar', club:'Club', street:'Street food', shisha:'Shisha', beer:'Beer'};
    const type = v.type ? (TYPE[v.type] || v.type) : (v.cat || '');
    return {
      credit: v.credit || '', remote: photos.length ? remote : [], tagline: v.tagline || v.d || '',
      id: v.id || v.name || v.t || '',
      name: v.name || v.t || 'Tonight',
      area: v.area || v.v || '',
      type,
      tags: (Array.isArray(v.vibe) ? v.vibe : []).slice(0, 4),
      price: price == null ? '' : (price === 0 ? 'Free' : '\u0E3F' + Number(price).toLocaleString('en-US')),
      start: v.start != null ? hh(v.start) : '',
      closes,
      transit: station ? (station + (walk != null ? ' \u00B7 ' + walk + "'" : '')) : (walk != null ? walk + ' min walk' : ''),
      photos, video: v.video || null,
      seed: String(v.id || v.name || v.t || 'x')
    };
  }

  function hash(s){ let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* palette from the 07:22 references, rotated per venue so every fallback looks different */
  const AURAS = [
    ['#1a0d07','#9fb3b8','#fbe7c6','#c8642a'],
    ['#140b06','#d9a066','#f6d7b0','#8a3b1c'],
    ['#0f0d0c','#c97a4a','#ffe9c9','#5b2a17'],
    ['#1b120c','#7f8f8c','#f2a65a','#a8461e']
  ];

  function auraHTML(seed){
    const p = AURAS[hash(seed) % AURAS.length];
    return `<div class="fnom-aura" style="--a1:${p[0]};--a2:${p[1]};--a3:${p[2]};--a4:${p[3]}"><i></i><i></i><i></i><i></i></div>`;
  }

  function infoHTML(n, o){
    const cells = [];
    if (n.price) cells.push(['Per person', n.price]);
    if (n.start && n.closes) cells.push(['Time', n.start + '\u2013' + n.closes]);
    else if (n.closes) cells.push(['Open till', n.closes]);
    if (n.transit) cells.push(['Getting there', n.transit]);
    while (cells.length < 3 && n.type && !cells.some(c => c[0] === 'Type')) cells.push(['Type', n.type]);
    const panel = cells.length ? `<div class="fnom-panel" style="grid-template-columns:repeat(${cells.length},1fr)">${cells.slice(0,3).map(c => `<div><small>${esc(c[0])}</small><b>${esc(c[1])}</b></div>`).join('')}</div>` : '';
    const tags = n.tags.length ? `<div class="fnom-tags">${n.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : '';
    return `<div class="fnom-info">
      ${n.type ? `<p class="fnom-kicker">${esc(n.type)}</p>` : ''}
      <h3 class="fnom-title">${esc(n.name)}</h3>
      ${n.area || n.tagline ? `<p class="fnom-area">${esc([n.area, n.tagline].filter(Boolean).join(' \u00B7 '))}</p>` : ''}
      ${tags}${panel}
      ${n.credit && (n.photos.length || n.video) ? `<p class="fnom-credit">Photo: ${esc(n.credit)}</p>` : ''}
    </div>`;
  }

  function mount(el, venue, opts){
    if (!el) return null;
    unmount(el);
    opts = Object.assign({info: true, bars: true, pad: 0, interval: 0}, opts || {});
    const n = norm(venue);
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';

    const root = document.createElement('div');
    root.className = 'fnom';
    root.setAttribute('aria-label', n.name);
    if (opts.pad) { root.dataset.pad = '1'; root.style.setProperty('--fnom-pad', opts.pad + 'px'); }
    if (opts.interval) root.style.setProperty('--fnom-dur', opts.interval + 'ms');
    const dur = opts.interval || parseInt(getComputedStyle(document.documentElement).getPropertyValue('--fnom-dur')) || 5200;

    root.innerHTML = `<div class="fnom-stage">${auraHTML(n.seed)}</div><div class="fnom-grade"></div>
      ${opts.bars ? '<div class="fnom-bars"></div>' : ''}
      <div class="fnom-top">${n.type ? `<span class="fnom-chip"><span class="live"></span>Tonight</span>` : '<span></span>'}${n.price ? `<span class="fnom-chip">${esc(n.price)}</span>` : ''}</div>
      ${opts.info ? infoHTML(n, opts) : ''}`;
    el.insertBefore(root, el.firstChild);

    const st = {el, root, n, idx: -1, slides: [], timer: null, paused: false, dead: false, io: null, video: null, dur};
    MOUNTS.set(el, st);

    const useVideo = n.video && !reduced();
    if (useVideo) startVideo(st); else startPhotos(st);

    /* pause when off-screen or tab hidden \u2014 saves battery and CPU on the 8 GB Mac */
    if ('IntersectionObserver' in window) {
      st.io = new IntersectionObserver(es => es.forEach(e => setPaused(st, !e.isIntersecting)), {threshold: 0.15});
      st.io.observe(root);
    }
    st.onVis = () => setPaused(st, document.hidden);
    document.addEventListener('visibilitychange', st.onVis);
    return {el, next: () => next(st), pause: b => setPaused(st, b !== false), unmount: () => unmount(el)};
  }

  function startVideo(st){
    const v = document.createElement('video');
    Object.assign(v, {muted: true, loop: true, autoplay: true, playsInline: true, preload: 'auto'});
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.className = 'fnom-video';
    if (st.n.photos[0]) v.poster = st.n.photos[0];
    v.src = st.n.video;
    v.style.opacity = '0'; v.style.transition = 'opacity .8s ease';
    v.addEventListener('playing', () => { v.style.opacity = '1'; }, {once: true});
    v.addEventListener('error', () => { if (st.dead) return; v.remove(); st.video = null; startPhotos(st); }, {once: true});
    st.root.querySelector('.fnom-stage').appendChild(v);
    st.video = v;
    const p = v.play(); if (p && p.catch) p.catch(() => {});
    const bars = st.root.querySelector('.fnom-bars'); if (bars) bars.remove();
  }

  function startPhotos(st){
    const stage = st.root.querySelector('.fnom-stage');
    const bars = st.root.querySelector('.fnom-bars');
    let list = st.n.photos.slice(0, 6);
    if (!list.length && st.n.remote.length) list = st.n.remote.slice(0, 6);
    if (!list.length) { if (bars) bars.remove(); return; }       /* aura stays */
    st.slides = list.map((src, i) => {
      const s = document.createElement('div');
      s.className = 'fnom-slide'; s.dataset.kb = String(i % 4);
      const img = new Image(); img.alt = ''; img.decoding = 'async'; img.draggable = false;
      img.referrerPolicy = 'no-referrer';
      if (i < 2) img.src = src; else img.dataset.src = src;      /* lazy: preload one ahead */
      const alt = st.n.remote[i];
      img.onerror = () => {
        if (alt && img.src.indexOf(alt) < 0 && !img.dataset.tried) { img.dataset.tried = '1'; img.src = alt; return; }  /* local 404 -> hotlinked copy */
        s.dataset.bad = '1'; if (st.slides[st.idx] === s) next(st);
      };
      s.appendChild(img); stage.appendChild(s);
      return s;
    });
    if (bars) bars.innerHTML = st.slides.length > 1 ? st.slides.map(() => '<b><i></i></b>').join('') : '';
    show(st, 0);
  }

  function show(st, i){
    if (st.dead || !st.slides.length) return;
    const good = st.slides.map((s, k) => k).filter(k => st.slides[k].dataset.bad !== '1');
    if (!good.length) { st.slides.forEach(s => s.remove()); st.slides = []; const b = st.root.querySelector('.fnom-bars'); if (b) b.remove(); return; }
    if (st.slides[i] && st.slides[i].dataset.bad === '1') i = good.find(k => k > i) ?? good[0];
    st.idx = i;
    st.slides.forEach((s, k) => {
      const on = k === i;
      if (on) { const im = s.firstChild; im.style.animation = 'none'; void im.offsetWidth; im.style.animation = ''; }
      s.classList.toggle('on', on);
    });
    /* preload the next one */
    const nx = st.slides[(i + 1) % st.slides.length]; const ni = nx && nx.firstChild;
    if (ni && ni.dataset.src) { ni.src = ni.dataset.src; delete ni.dataset.src; }
    const bars = st.root.querySelectorAll('.fnom-bars b');
    bars.forEach((b, k) => { b.classList.toggle('done', k < i); b.classList.remove('on'); });
    if (bars[i]) { void bars[i].offsetWidth; bars[i].classList.add('on'); }
    schedule(st);
  }

  function schedule(st){
    clearTimeout(st.timer);
    if (st.paused || st.slides.length < 2 || reduced()) return;
    st.started = Date.now();
    st.timer = setTimeout(() => next(st), st.left || st.dur);
    st.left = 0;
  }

  function next(st){ if (!st || st.dead || !st.slides.length) return; show(st, (st.idx + 1) % st.slides.length); }

  function setPaused(st, p){
    if (st.dead || st.paused === p) return;
    st.paused = p;
    st.root.classList.toggle('paused', p);
    if (st.video) { if (p) st.video.pause(); else { const q = st.video.play(); if (q && q.catch) q.catch(() => {}); } }
    if (p) { clearTimeout(st.timer); st.left = Math.max(300, st.dur - (Date.now() - (st.started || Date.now()))); }
    else schedule(st);
  }

  function unmount(el){
    if (!el) { [...MOUNTS.keys()].forEach(k => unmount(k)); return; }
    const st = MOUNTS.get(el); if (!st) return;
    st.dead = true; clearTimeout(st.timer);
    if (st.io) st.io.disconnect();
    document.removeEventListener('visibilitychange', st.onVis);
    if (st.video) { st.video.pause(); st.video.removeAttribute('src'); st.video.load(); }
    st.root.remove();
    MOUNTS.delete(el);
  }

  window.FNOMedia = {
    mount, unmount,
    next: el => next(MOUNTS.get(el)),
    pause: (el, b) => { const st = MOUNTS.get(el); if (st) setPaused(st, b !== false); },
    normalize: norm
  };
})();
