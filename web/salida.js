/* PlatóLive — salida para vMix, OBS o cualquier mezclador (entrada de navegador / Browser Source). */
(function () {
  'use strict';
  const { esc } = EC;
  const TX = t => (window.T ? window.T(t) : t);
  const $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const Q = new URLSearchParams(location.search);
  const NOMBRE_SALIDA = (location.pathname.split('/')[2] || 'principal');
  const CAPA = NOMBRE_SALIDA === 'capa';                     // sin fondo, para overlay
  const DIAGNOSTICO = Q.get('diagnostico') === '1';
  const PREVIEW = Q.get('preview') === '1', DEMO = Q.get('demo') || '', EDITAR = Q.get('editar') === '1';
  const W = 1920, H = 1080;
  const snd = EC.Sonidos(), SILENCIO = Q.get('mute') === '1'; if (SILENCIO) snd.mudo(true);
  // Volumen general y música de fondo, mandados desde el control
  function aplicarAudio(st) { const A = st.audio || {}; if (SILENCIO) return; snd.mudo(!!A.mudo || !!st.seguro); snd.volumen((CTX.tema.volumen != null ? CTX.tema.volumen : .8) * (A.general != null ? A.general : 1)); if (!PREVIEW && !EDITAR) snd.musica(A.musica || '', A.volMusica != null ? A.volMusica : .5, recursoUrl); }

  const stage = document.getElementById('stage');
  // 3.17 (PL-054): una imagen que no carga (borrada del disco, ruta mala) no sale rota en emisión: se cambia por un
  // marcador neutro del mismo tamaño. El aviso al operador lo da el servidor al cargar el concurso.
  const IMG_NEUTRA = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#16121c"/><text x="80" y="58" font-family="sans-serif" font-size="40" font-weight="700" text-anchor="middle" fill="#5d5568">?</text></svg>');
  stage.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.src !== IMG_NEUTRA) { console.warn('No carga la imagen ' + t.getAttribute('src') + ': se pone un marcador neutro'); const src = t.getAttribute('src'); t.src = IMG_NEUTRA; try { if (/^\/recursos\//.test(src)) CON.enviar({ t: 'falta', src }); } catch (x) { /* aún sin conexión */ } } }, true);
  const world = document.createElement('div'); world.className = 'world'; stage.appendChild(world);
  const conDiv = document.createElement('div'); conDiv.className = 'estado-con'; conDiv.textContent = TX('Sin conexión con el programa'); stage.appendChild(conDiv);
  // Siempre entera y centrada en cualquier pantalla (vMix, OBS, ordenador, tablet o móvil), sin el zoom del navegador del móvil
  const vista = () => { const v = window.visualViewport, w = document.documentElement.clientWidth || innerWidth, h = document.documentElement.clientHeight || innerHeight; return v && v.scale === 1 ? [v.width, v.height] : [w, h]; };
  function fit() { const [vw, vh] = vista(), k = Math.min(vw / W, vh / H); stage.style.transform = `translate(${(vw - W * k) / 2}px,${(vh - H * k) / 2}px) scale(${k})`; }
  addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));
  if (window.visualViewport) visualViewport.addEventListener('resize', fit);
  fit(); requestAnimationFrame(fit);

  let CTX = null, ST = null, R = null, D = {}, timers = [], primero = true, lastP = null, curL = null, pend = null, genCambio = 0, cssTema = '', estiloEl = null;
  // 3.16.1 (PL-016): si llega un `completo` (otro episodio) o se reconstruye por un error mientras la salida hace la
  // animación de cambio de diseño, la reconstrucción que estaba programada ya no vale y no debe pisar lo nuevo.
  const cancelarCambio = () => { genCambio++; pend = null; if (typeof world !== 'undefined' && world) world.classList.remove('fuera'); };
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const fx = (fn, ms) => setTimeout(fn, ms);
  const reflow = el => void el.offsetWidth;
  // 3.17 (PL-046): un color del decorado sale de su variable CSS (el tema la puede cambiar); si no hay, el de siempre
  const varDecorado = (v, def) => { try { return getComputedStyle(stage).getPropertyValue(v).trim() || def; } catch (e) { return def; } };
  window.__varDecorado = varDecorado;
  // 3.17 (PL-037): escribir en el DOM solo lo que cambia (menos repintados por cada +1 punto)
  const ponHTML = (el, h, clave = h) => { if (el && el.dataset.h !== clave) { el.innerHTML = h; el.dataset.h = clave; return true; } return false; };
  const ponTexto = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  const ponClase = (el, n) => { if (el && el.className !== n) el.className = n; };
  const recursoUrl = id => (CTX && CTX.recursos[id] ? CTX.recursos[id].url : '');
  const bigText = (txt, sup) => { const i = esc(txt) + (sup ? `<sup>${esc(sup)}</sup>` : ''); return `<span class="bw"><span class="bw-s">${i}</span><span class="bw-f">${i}</span></span>`; };
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------------- estilos resueltos con el tema (no depende de color-mix) ---------------- */
  let CSS_BASE = null;
  function hex2rgb(h) { h = h.trim(); if (h === 'transparent') return [0, 0, 0, 0]; if (h === '#fff' || h === 'white') return [255, 255, 255, 1]; if (h === '#000' || h === 'black') return [0, 0, 0, 1];
    let m = /^#([0-9a-f]{3})$/i.exec(h); if (m) return [...m[1]].map(c => parseInt(c + c, 16)).concat(1);
    m = /^#([0-9a-f]{6})$/i.exec(h); if (m) return [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)).concat(1);
    return [255, 0, 255, 1]; }
  function resolverCss(txt, vars) {
    const val = s => { s = s.trim(); const v = /^var\((--[\w-]+)\)$/.exec(s); return v ? (vars[v[1]] || '#ff00ff') : s; };
    const OP = '(var\\(--[\\w-]+\\)|#[0-9a-fA-F]{3,6}|[a-z]+)';
    return txt.replace(new RegExp(`color-mix\\(in srgb,\\s*${OP}(?:\\s+(\\d+)%)?\\s*,\\s*${OP}(?:\\s+(\\d+)%)?\\s*\\)`, 'g'), (_, a, pa, b, pb) => {
      let wa = pa != null ? +pa : null, wb = pb != null ? +pb : null;
      if (wa == null && wb == null) { wa = 50; wb = 50; } else if (wa == null) wa = 100 - wb; else if (wb == null) wb = 100 - wa;
      const tot = wa + wb, A = hex2rgb(val(a)), B = hex2rgb(val(b)), fa = wa / tot, fb = wb / tot, alpha = Math.min(1, tot / 100);
      const aa = A[3] * fa, ab = B[3] * fb, al = aa + ab || 1e-6;
      const c = [0, 1, 2].map(i => Math.round((A[i] * aa + B[i] * ab) / al));
      return `rgba(${c[0]},${c[1]},${c[2]},${+(al * alpha).toFixed(3)})`;
    });
  }
  async function aplicarTema(tema) {
    if (!CSS_BASE) CSS_BASE = await fetch('/web/salida.css').then(r => r.text());
    const c = tema.colores || {}, f = tema.fuentes || {};
    const fuente = v => { if (v && v.startsWith('rec:')) return `'F_${v.slice(4)}'`; return `'${v || 'Inter'}'`; };
    const vars = { '--neon': c.neon, '--oro': c.oro, '--placa': c.placa, '--texto': c.texto, '--tapado': c.tapado, '--acierto': c.acierto, '--fallo': c.fallo, '--fondo1': c.fondoArriba, '--fondo2': c.fondoAbajo };
    let fontFaces = '';
    Object.values(f).forEach(v => { if (v && v.startsWith('rec:')) { const u = recursoUrl(v.slice(4)); if (u) fontFaces += `@font-face{font-family:'F_${v.slice(4)}';src:url(${u});}`; } });
    const raiz = `#stage{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')};--f-rotulo:${fuente(f.rotulo)};--f-grande:${fuente(f.grande)};--f-texto:${fuente(f.texto)};}`;
    const css = fontFaces + resolverCss(CSS_BASE, vars) + raiz;
    if (css !== cssTema) { cssTema = css; if (!estiloEl) { estiloEl = document.createElement('style'); document.head.appendChild(estiloEl); } estiloEl.textContent = css; }
  }

  /* ---------------- sonido por evento ---------------- */
  const sonidoDe = tipo => { const pl = (CTX && CTX.plantilla) || {}; const s = (pl.sonidos || {})[tipo]; if (s) return s; return (CTX && CTX.modulo && CTX.modulo.sonidos[tipo]) || 'ninguno'; };
  const tocar = (tipo, o) => snd.tocar(sonidoDe(tipo), o, recursoUrl);
  let pararSuspense = null;
  function suspense(on) { if (on && !pararSuspense) pararSuspense = snd.bucle(sonidoDe('suspense'), recursoUrl); else if (!on && pararSuspense) { pararSuspense(.25); pararSuspense = null; } }

  /* ---------------- efectos ---------------- */
  const efecto = k => !(CTX && CTX.tema && CTX.tema.efectos && CTX.tema.efectos[k] === false);
  function sparkle(host, x0, y0, w, h, n) { if (!efecto('chispas')) return; for (let k = 0; k < n; k++) { const s = document.createElement('i'); s.className = 'spark'; s.style.left = (x0 + w * Math.random()) + 'px'; s.style.top = (y0 + h * Math.random()) + 'px'; s.style.animationDelay = (k * 45) + 'ms'; const sc = .5 + Math.random(); s.style.width = s.style.height = (46 * sc) + 'px'; host.appendChild(s); fx(() => s.remove(), 1600); } }
  // Chispas sobre un elemento cualquiera (coordenadas del escenario)
  function chispasEn(e, n) { if (!e || !e.getBoundingClientRect) return; const b = e.getBoundingClientRect(), sb = stage.getBoundingClientRect(), k = W / sb.width; sparkle(world, (b.left - sb.left) * k, (b.top - sb.top) * k, b.width * k, b.height * k, n); }
  function confetti() { if (!efecto('confeti')) return; const c = CTX.tema.colores, cols = [c.oro, c.neon, '#fff1c4', '#ff9a2e', '#ffd3dd']; for (let k = 0; k < 150; k++) { const e = document.createElement('i'); e.className = 'conf'; e.style.left = (Math.random() * 1920) + 'px'; e.style.background = cols[k % cols.length]; const s = .6 + Math.random() * .9; e.style.width = (12 * s) + 'px'; e.style.height = (18 * s) + 'px'; e.style.setProperty('--dx', (Math.random() * 300 - 150) + 'px'); e.style.setProperty('--r', (Math.random() * 1440 - 720) + 'deg'); e.style.animationDuration = (2.6 + Math.random() * 2.2) + 's'; e.style.animationDelay = (Math.random() * .7) + 's'; world.appendChild(e); fx(() => e.remove(), 6000); } }
  function shake() { if (!efecto('temblor')) return; world.classList.remove('shake'); reflow(world); world.classList.add('shake'); fx(() => world.classList.remove('shake'), 500); }

  /* ---------------- fondo ---------------- */
  function fondoCiudad() {
    const rnd = mulberry32(1977), c = CTX.tema.colores;
    let svg = `<svg width="1920" height="1080" viewBox="0 0 1920 1080"><defs><filter id="ng" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
    for (let i = 0; i < 140; i++) svg += `<circle cx="${(rnd() * 1920).toFixed(0)}" cy="${(rnd() * 620).toFixed(0)}" r="${(rnd() * 1.3 + .3).toFixed(1)}" fill="#fff" opacity="${(rnd() * .45 + .1).toFixed(2)}"/>`;
    const base = 1036; let x = -20; const tops = [];
    while (x < 1940) { const w = 80 + Math.floor(rnd() * 150), h = 170 + Math.floor(rnd() * 300); svg += `<rect x="${x}" y="${base - h}" width="${w}" height="${h}" fill="#0d0912" stroke="#1d1220" stroke-width="2"/>`;
      const cols = [c.oro, c.oro, c.neon, '#d9cfc6', c.neon]; for (let wy = base - h + 18; wy < base - 16; wy += 30) for (let wx = x + 14; wx < x + w - 14; wx += 26) if (rnd() < .32) svg += `<rect x="${wx}" y="${wy}" width="9" height="11" fill="${cols[Math.floor(rnd() * cols.length)]}" opacity="${(rnd() * .4 + .45).toFixed(2)}"/>`;
      tops.push([x, w, base - h]); x += w + Math.floor(rnd() * 6); }
    const sign = (t, cx, y) => `<text x="${cx}" y="${y}" text-anchor="middle" font-family="Arial Black,Arial" font-weight="900" font-size="34" fill="none" stroke="${c.neon}" stroke-width="2.4" filter="url(#ng)" letter-spacing="3">${t}</text>`;
    const tl = tops.find(t => t[0] + t[1] / 2 > 70) || tops[0], tr = [...tops].reverse().find(t => t[0] + t[1] / 2 < 1850) || tops[tops.length - 1];
    svg += sign('HOTEL', Math.max(95, Math.min(120, tl[0] + tl[1] / 2)), tl[2] - 14) + sign('BAR', Math.min(1840, Math.max(1800, tr[0] + tr[1] / 2)), tr[2] - 14);
    svg += `<rect x="0" y="${base}" width="1920" height="44" fill="#060205"/><line x1="0" y1="${base}" x2="1920" y2="${base}" stroke="${c.neon}" stroke-width="3" filter="url(#ng)"/></svg>`;
    return svg;
  }
  /** 3.18: ¿el concurso en directo va encima de la cámara (fondo transparente, sin letrero)? Solo a pantalla completa. */
  const sobreCamara = () => !!(CTX && CTX.plantilla && CTX.plantilla.modulo === 'rosco' && CTX.reglas && CTX.reglas.sobreCamara && curL !== 'dividido');
  function construirFondo(holes) {
    const t = CTX.tema, f = t.fondo || {};
    const bg = document.createElement('div'); bg.className = 'bg';
    const tipo = CAPA || sobreCamara() ? 'transparente' : f.tipo; // 3.18: el rosco «sobre la cámara» también
    document.body.classList.toggle('transp', tipo === 'transparente'); document.documentElement.classList.toggle('transp', tipo === 'transparente'); // 3.17 (PL-038)
    if (tipo === 'transparente') { bg.style.background = 'transparent'; world.appendChild(bg); return bg; }
    let html = '';
    if (tipo === 'ciudad') html += fondoCiudad();
    else if (tipo === 'imagen' && recursoUrl(f.recurso)) html += `<img class="media" src="${esc(recursoUrl(f.recurso))}">`;
    else if (tipo === 'video' && recursoUrl(f.recurso)) html += `<video class="media" src="${esc(recursoUrl(f.recurso))}" autoplay muted loop playsinline></video>`;
    if (Number(f.oscurecer) > 0) html += `<div class="oscuro" style="opacity:${Number(f.oscurecer)}"></div>`;
    if (efecto('focos')) html += `<div class="beam" data-x="460" style="left:330px;--a1:-24deg;--a2:-10deg"></div><div class="beam b2" data-x="1460" style="left:1330px;--a1:12deg;--a2:26deg"></div><div class="beam b3" style="left:830px;--a1:-6deg;--a2:8deg"></div>`;
    if (efecto('polvo')) { const rnd = mulberry32(5); for (let i = 0; i < 26; i++) html += `<i class="dust" style="left:${(rnd() * 1900).toFixed(0)}px;top:${(rnd() * 800).toFixed(0)}px;animation-duration:${(6 + rnd() * 8).toFixed(1)}s;animation-delay:-${(rnd() * 10).toFixed(1)}s"></i>`; }
    html += '<div class="vign"></div>';
    bg.innerHTML = html;
    if (holes.length) bg.style.clipPath = `path(evenodd, "M0 0H1920V1080H0Z ${holes.map(r => `M${r.x + 3} ${r.y + 3}h${r.w - 6}v${r.h - 6}h-${r.w - 6}Z`).join(' ')}")`;
    world.appendChild(bg); return bg;
  }

  /* ---------------- letrero ---------------- */
  function construirLetrero(L) {
    const e = (CTX.plantilla && CTX.plantilla.escena) || {};
    if (e.mostrarTitulo === false) return null;
    const MW = L === 'dividido' ? 900 : 1280, MH = L === 'dividido' ? 156 : 196;
    const mq = document.createElement('div'); mq.className = 'marquee'; mq.style.width = MW + 'px'; mq.style.height = MH + 'px';
    mq.innerHTML = (e.titulo ? `<div class="script">${esc(e.titulo)}</div>` : '') + (e.subtitulo ? bigText(e.subtitulo) : '');
    world.appendChild(mq);
    const w = MW - 8, hh = MH - 8, step = 34, ins = 16, xs = [], ys = [], pts = [];
    for (let x = ins + 14; x <= w - ins - 14; x += step) xs.push(x);
    for (let y = ins + step; y <= hh - ins - step / 2; y += step) ys.push(y);
    xs.forEach(x => pts.push([x, ins])); ys.forEach(y => pts.push([w - ins, y])); [...xs].reverse().forEach(x => pts.push([x, hh - ins])); [...ys].reverse().forEach(y => pts.push([ins, y]));
    if (efecto('bombillas')) pts.forEach((p, k) => { const b = document.createElement('i'); b.className = 'bulb'; b.style.left = p[0] + 'px'; b.style.top = p[1] + 'px'; b.style.setProperty('--d', (-((k * 3 / pts.length) % 1) * 2.4).toFixed(2) + 's'); mq.appendChild(b); });
    const fit = (el, st, mn) => { if (!el) return; let fs = st; el.style.fontSize = fs + 'px'; while (el.offsetWidth > MW - 170 && fs > mn) { fs -= 2; el.style.fontSize = fs + 'px'; } };
    if (L === 'dividido') { fit(mq.querySelector('.script'), 42, 24); fit(mq.querySelector('.bw'), 66, 30); } else { fit(mq.querySelector('.script'), e.subtitulo ? 54 : 80, 28); fit(mq.querySelector('.bw'), 86, 36); }
    clearInterval(construirLetrero.t); construirLetrero.t = setInterval(() => { if (!mq.isConnected) return clearInterval(construirLetrero.t); mq.classList.add('glint'); setTimeout(() => mq.classList.remove('glint'), 1700); }, 6000);
    return mq;
  }

  /* ---------------- pantalla dividida ---------------- */
  function ventanas() {
    const v = ((CTX.plantilla || {}).escena || {}).ventanas || {}, xl = 50, xr = 1440, w = 430;
    return [{ k: 'invitado', side: 'left', x: xl, y: 250, w, h: 620, tag: (v.invitado || {}).etiqueta || TX('Invitado'), foto: (v.invitado || {}).foto || '' },
      { k: 'presentador', side: 'right', x: xr, y: 250, w, h: 620, tag: (v.presentadores || {}).etiqueta || TX('Presentan'), foto: (v.presentadores || {}).foto || '' }];
  }
  let winEls = {};
  function construirVentanas(rects) {
    winEls = {};
    rects.forEach(r => {
      const el = document.createElement('div'); el.className = 'win ' + r.side + (r.foto ? ' foto' : ' hueco');
      Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      el.innerHTML = (r.foto && recursoUrl(r.foto) ? `<img src="${esc(recursoUrl(r.foto))}">` : '') + (r.tag ? `<div class="wtag"><span>${esc(r.tag)}</span></div>` : '') +
        `<div class="chy"><i class="chy-bar"></i><div class="chy-n"></div><div class="chy-d"></div></div><div class="guia"><b>${r.k === 'invitado' ? 'INVITADO' : 'PRESENTADORES'}</b><span>X ${r.x} · Y ${r.y}<br>${r.w} × ${r.h} px</span></div>`;
      world.appendChild(el); winEls[r.k] = el;
    });
  }
  function actualizarRotulos(st) {
    world.classList.toggle('guias', !!st.guias);
    Object.entries(winEls).forEach(([k, el]) => {
      const r = st.rotulos[k] || {}, chy = el.querySelector('.chy'), key = r.nombre + '|' + r.detalle, show = r.visible !== false && !!(r.nombre || r.detalle);
      const setTxt = () => { chy.querySelector('.chy-n').innerHTML = r.nombre ? bigText(r.nombre) : ''; chy.querySelector('.chy-d').textContent = r.detalle || ''; chy.dataset.key = key;
        const bw = chy.querySelector('.chy-n .bw'); if (bw) { let fs = 40; bw.style.fontSize = fs + 'px'; while (bw.scrollWidth > el.offsetWidth - 70 && fs > 20) { fs -= 2; bw.style.fontSize = fs + 'px'; } } };
      if (chy.dataset.key !== key && chy.classList.contains('on') && show && !primero) { chy.classList.remove('on'); fx(() => { setTxt(); chy.classList.add('on'); }, 450); }
      else { if (chy.dataset.key !== key) setTxt(); chy.classList.toggle('on', show); }
    });
  }

  /* ---------------- zona de juego ---------------- */
  function region(L) {
    const e = (CTX.plantilla || {}).escena || {}, conTitulo = e.mostrarTitulo !== false;
    const marcador = ST && ST.marcador && ST.marcador.visible && (CTX.episodio.jugadores || []).length;
    const top = L === 'dividido' ? (conTitulo ? 200 : 40) : (conTitulo ? 238 : 50);
    const bottom = 1080 - (marcador ? 150 : (L === 'dividido' ? 78 : 84));
    return L === 'dividido' ? { x: 510, y: top, w: 900, h: bottom - top } : { x: 70, y: top, w: 1780, h: bottom - top };
  }

  /* ================= RENDERIZADORES DE MÓDULOS ================= */
  const RENDER = {};

  /* ---------- Paneles ---------- */
  RENDER.paneles = {
    build(Z, reg, ctx, st) {
      const items = ctx.episodio.contenido.items || [], N = items.length, reglas = ctx.reglas, perm = st.mod.perm || items.map((_, i) => i);
      const BP = []; perm.forEach((ci, bp) => BP[ci] = bp); this.BP = BP; this.perm = perm;
      this.cards = []; this.slots = [];
      if (!N) { Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Sin contenido</span><small>Añade filas en Contenido</small></div>'; return; }
      const L = curL, gap = L === 'dividido' ? 20 : 34, rgap = L === 'dividido' ? 16 : 24, capOn = reglas.mostrarTitulo !== false;
      const dims = cw => { const ph = Math.round(cw * .54), ch = capOn ? Math.round(Math.min(30, Math.max(16, cw * .075))) : 0, th = Math.round(Math.min(cw * .42, 150)); return { cw, ph, ch, th, h: ph + (ch ? ch * 1.35 + 8 : 0) + 12 + th }; };
      const fitCols = c => { const rows = Math.ceil(N / c); let cw = Math.floor((reg.w - gap * (c - 1)) / c); while (rows * dims(cw).h + rgap * (rows - 1) > reg.h && cw > 80) cw -= 2; return cw; };
      let cols = 1, best = 0; for (let c = 1; c <= Math.min(8, N); c++) { const cw = fitCols(c); if (cw > best + 2) { best = cw; cols = c; } }
      const rows = Math.ceil(N / cols), cw = fitCols(cols), d = dims(cw); this.d = d;
      const gridH = rows * d.h + rgap * (rows - 1), y0 = reg.y + Math.max(0, (reg.h - gridH) / 2), cx = reg.x + reg.w / 2;
      for (let s = 0; s < N; s++) { const r = Math.floor(s / cols), inRow = Math.min(cols, N - r * cols), c = s % cols, rowW = inRow * cw + gap * (inRow - 1); this.slots.push([Math.round(cx - rowW / 2 + c * (cw + gap)), Math.round(y0 + r * (d.h + rgap))]); }
      const inner = d.th - 32, fmt = reglas.formatoOrdinal;
      const ord = n => fmt === 'es' ? [n, 'º'] : fmt === 'num' ? [n, ''] : [n, ({ 1: 'r', 2: 'n', 3: 'r', 4: 't' })[n] || 'è'];
      // 3.16: en la vista pública la posición real (pos) y la fecha solo llegan al revelar el panel
      this.trasera = (f, i) => { const p = f.pos != null ? f.pos : (CTX.publico ? -1 : i); if (p < 0) return ''; const [n, suf] = ord(p + 1), withDate = reglas.mostrarFecha !== false && f.fecha;
        return `<span class="on" style="font-size:${Math.round(inner * .98)}px">${bigText(String(n), suf)}</span>${withDate ? `<div class="date script" style="font-size:${Math.round(Math.min(inner * .36, cw * .085))}px">${esc(f.fecha)}</div>` : ''}`; };
      this.posDe = i => { const f = (CTX.episodio.contenido.items || [])[i] || {}; return f.pos != null ? f.pos : i; };
      this.itemsVistos = items;
      items.forEach((f, i) => {
        const [n, suf] = ord(i + 1), withDate = reglas.mostrarFecha !== false && f.fecha;
        const el = document.createElement('div'); el.className = 'card ent'; el.style.width = cw + 'px'; el.style.setProperty('--i', BP[i]);
        const img = recursoUrl(f.imagen);
        el.innerHTML = `<div class="photo${img ? '' : ' noimg'}" style="height:${d.ph}px">${img ? `<img src="${esc(img)}">` : ''}<div class="ph">${esc(f.titulo)}</div><div class="letter" style="transform:scale(${Math.min(1.15, Math.max(.55, cw / 400))});transform-origin:0 0"><span>${String.fromCharCode(65 + BP[i])}</span></div></div>` +
          (capOn ? `<div class="cap" style="font-size:${d.ch}px">${esc(f.titulo)}</div>` : '') +
          `<div class="tile" style="height:${d.th}px"><div class="flip"><div class="face front"><span class="q" style="font-size:${Math.round(inner * .78)}px">?</span></div><div class="face back">${this.trasera(f, i)}</div></div><i class="flash"></i><i class="halo"></i></div>`;
        const im = el.querySelector('img'); if (im) im.onerror = () => el.querySelector('.photo').classList.add('noimg');
        el.style.left = this.slots[BP[i]][0] + 'px'; el.style.top = this.slots[BP[i]][1] + 'px';
        Z.appendChild(el); this.cards.push(el);
      });
      this.spot = document.createElement('div'); this.spot.className = 'spot'; Z.appendChild(this.spot);
      this.banner = document.createElement('div'); this.banner.className = 'banner'; this.banner.innerHTML = `<span class="script">${esc(reglas.textoFinal || '¡Orden correcto!')}</span>`; world.appendChild(this.banner);
      this.aimed = -1; this.prev = null;
    },
    aim(i) {
      if (i === this.aimed) return; this.aimed = i;
      if (this.spot) { if (i < 0) this.spot.classList.remove('on'); else { const el = this.cards[i], sw = this.d.cw * 1.7, top = parseFloat(el.style.top); this.spot.style.width = sw + 'px'; this.spot.style.left = (parseFloat(el.style.left) + this.d.cw / 2 - sw / 2) + 'px'; this.spot.style.height = (top + this.d.ph + 80) + 'px'; this.spot.classList.add('on'); } }
      world.querySelectorAll('.beam[data-x]').forEach(b => {
        if (i < 0) { b.style.setProperty('--aim', getComputedStyle(b).getPropertyValue('--a1')); fx(() => { if (this.aimed < 0) b.classList.remove('aim'); }, 1000); return; }
        const el = this.cards[i], cx = parseFloat(el.style.left) + this.d.cw / 2, cy = parseFloat(el.style.top) + this.d.ph * .6;
        b.classList.add('aim'); b.style.setProperty('--aim', (-Math.atan2(cx - (+b.dataset.x), cy + 140) * 180 / Math.PI).toFixed(1) + 'deg');
      });
    },
    revelar(i, k) {
      const el = this.cards[i]; el.classList.remove('lit', 'pop'); reflow(el); el.classList.add('rev', 'pop');
      tocar('revelada', { k });
      fx(() => { const t = el.querySelector('.tile'); sparkle(el, 0, t.offsetTop - 10, el.offsetWidth, t.offsetHeight + 20, 12); shake(); }, 320);
      fx(() => el.classList.remove('pop'), 1800);
    },
    apply(st, ev, anim) {
      if (!this.cards.length) return;
      const IT = CTX.episodio.contenido.items || [];
      if (IT !== this.itemsVistos) { this.itemsVistos = IT; this.cards.forEach((el, i) => { const b = el.querySelector('.face.back'); if (b) b.innerHTML = this.trasera(IT[i] || {}, i); }); }
      const s = st.mod, prev = this.prev || { e: s.e.map(() => 0), o: false }, reveals = [];
      s.e.forEach((v, i) => {
        const el = this.cards[i]; if (!el) return;
        if (v === 2 && prev.e[i] !== 2 && anim) { reveals.push(i); return; }
        if (anim && v === 1 && prev.e[i] !== 1) tocar('iluminada');
        if (anim && v === 0 && prev.e[i] === 1) tocar('tapada');
        el.classList.toggle('lit', v === 1); el.classList.toggle('rev', v === 2);
      });
      const lit = s.e.map((v, i) => v === 1 ? i : -1).filter(i => i >= 0);
      world.classList.toggle('has-lit', lit.length > 0 && lit.length < s.e.length);
      this.aim(lit.length === 1 ? lit[0] : -1);
      suspense(anim && lit.length === 1 && !reveals.length);
      reveals.sort((a, b) => a - b).forEach((i, k) => { if (k === 0) this.revelar(i, reveals.length > 1 ? 0 : 3); else later(() => this.revelar(i, k), k * 720); });
      const ordering = anim && s.o && !prev.o, unordering = anim && !s.o && prev.o;
      const place = () => {
        if (!s.o && this.banner) this.banner.classList.remove('on');
        this.cards.forEach((el, i) => { const sl = this.slots[s.o ? this.posDe(i) : this.BP[i]]; if (ordering || unordering) { el.style.transitionDelay = (i * 70) + 'ms'; el.classList.add('moving'); later(() => { el.classList.remove('moving'); el.style.transitionDelay = ''; }, 1150 + i * 70); } el.style.left = sl[0] + 'px'; el.style.top = sl[1] + 'px'; });
        if (ordering) { tocar('desordenado', { dur: 1.1 }); later(() => { if (this.banner) this.banner.classList.add('on'); confetti(); tocar('ordenado'); }, 1250 + this.cards.length * 70); }
        else if (unordering) tocar('desordenado', { baja: true });
        if (s.o && !anim && this.banner) this.banner.classList.add('on');
      };
      if (ordering && reveals.length) later(place, (reveals.length - 1) * 720 + 1100); else place();
      this.prev = JSON.parse(JSON.stringify(s));
    }
  };

  /* ---------- Ruleta ---------- */
  RENDER.ruleta = {
    build(Z, reg, ctx, st) {
      const g = ctx.episodio.contenido.items || [], n = g.length; this.n = n; this.raf = null;
      if (!n) { Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Sin gajos</span></div>'; return; }
      const res = 96, size = Math.min(reg.w, reg.h - res), r = (size - 120) / 2, cx = reg.x + reg.w / 2, cy = reg.y + (reg.h - res) / 2;
      const c = ctx.tema.colores, pal = [c.neon, c.oro, ...['#7b3fa0', '#2f9e8f', '#ff8a3d', '#3d6bff', '#d62f6b', '#9fc43a'].map((d, k) => varDecorado('--ruleta-' + (k + 1), d))]; // 3.17 (PL-046)
      const seg = 360 / n; let s = '';
      const pt = (a, rr) => [rr * Math.sin(a * Math.PI / 180), -rr * Math.cos(a * Math.PI / 180)];
      g.forEach((it, i) => {
        const a0 = i * seg, a1 = (i + 1) * seg, [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r), col = it.color || pal[i % pal.length];
        const light = parseInt((col.replace('#', '') + '000000').slice(0, 6), 16), lum = ((light >> 16) * .299 + ((light >> 8) & 255) * .587 + (light & 255) * .114);
        s += `<path class="gj" data-i="${i}" d="M0 0 L${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${seg > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z" fill="${esc(col)}" stroke="#fff" stroke-width="3"/>`;
        const am = a0 + seg / 2, fsz = Math.max(16, Math.min(46, r * .9 * Math.PI * 2 / n / Math.max(4, (it.texto || '').length) * 1.6));
        const img = recursoUrl(it.imagen);
        if (img) s += `<image href="${esc(img)}" x="${-r * .14}" y="${-r * .86}" width="${r * .28}" height="${r * .28}" transform="rotate(${am})"/>`;
        s += `<text transform="rotate(${am}) translate(0 ${-r * .58}) rotate(90)" text-anchor="middle" dominant-baseline="middle" font-family="Inter" font-weight="900" font-size="${fsz.toFixed(0)}" fill="${lum > 150 ? '#1b0710' : '#fff'}" style="paint-order:stroke" stroke="${lum > 150 ? 'transparent' : 'rgba(0,0,0,.35)'}" stroke-width="3">${esc(it.texto || '')}</text>`;
      });
      let bulbs = ''; const nb = Math.max(16, Math.round(r / 14)); for (let k = 0; k < nb; k++) { const [bx, by] = pt(k * 360 / nb, r + 14); bulbs += `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="6" fill="${c.oro}" class="rb" style="animation-delay:${-(k % 2) * .5}s"/>`; }
      const W2 = r + 60;
      Z.innerHTML += `<div class="rueda ent" style="left:${cx - W2}px;top:${cy - W2}px;width:${W2 * 2}px;height:${W2 * 2 + res}px;--i:0">
        <svg width="${W2 * 2}" height="${W2 * 2}" viewBox="${-W2} ${-W2} ${W2 * 2} ${W2 * 2}" style="overflow:visible">
          <defs><filter id="rglow"><feGaussianBlur stdDeviation="8"/></filter></defs>
          <circle r="${r + 26}" fill="${c.placa}" stroke="${c.neon}" stroke-width="5" style="filter:drop-shadow(0 0 14px ${c.neon})"/>
          <g class="giro">${s}<circle r="${r * .16}" fill="${c.placa}" stroke="${c.oro}" stroke-width="6"/></g>
          <g class="bombillas">${bulbs}</g>
          <path d="M0 ${-r - 6} l-26 -46 h52 z" fill="${c.oro}" stroke="${c.placa}" stroke-width="5" style="filter:drop-shadow(0 4px 6px rgba(0,0,0,.6))"/>
        </svg><div class="res"></div></div>`;
      this.el = Z.querySelector('.rueda'); this.g = this.el.querySelector('.giro'); this.resEl = this.el.querySelector('.res'); this.lastSeg = null; this.prev = null;
    },
    angulo(st) { const m = st.mod; if (!m.giro) return m.angulo; const t = Math.min(1, Math.max(0, (CON.ahora() - m.giro.inicio) / m.giro.dur)); const e = 1 - Math.pow(1 - t, 4); return m.giro.desde + (m.giro.hasta - m.giro.desde) * e; },
    pintar(a) { this.g.setAttribute('transform', `rotate(${a.toFixed(2)})`); const seg = 360 / this.n, bajo = Math.floor((((-a) % 360) + 360) % 360 / seg); if (this.lastSeg !== null && bajo !== this.lastSeg && this.girando) tocar('tic', { k: bajo % 6 }); this.lastSeg = bajo; },
    apply(st, ev, anim) {
      if (!this.n) return;
      const m = st.mod, items = CTX.episodio.contenido.items || [];
      cancelAnimationFrame(this.raf);
      this.el.querySelectorAll('.gj').forEach(p => p.classList.toggle('gajo-on', m.resultado !== null && +p.dataset.i === m.resultado));
      if (m.giro) {
        this.resEl.classList.remove('on'); this.girando = true;
        if (anim && ev.some(e => e.tipo === 'giro')) tocar('giro', { dur: 1 });
        const loop = () => { this.pintar(this.angulo(st)); if (CON.ahora() < m.giro.inicio + m.giro.dur) this.raf = requestAnimationFrame(loop); };
        loop();
      } else {
        this.girando = false; this.pintar(m.angulo);
        if (m.resultado !== null) {
          const it = items[m.resultado] || {}; this.resEl.innerHTML = bigText(it.valor || it.texto || ''); this.resEl.classList.add('on');
          if (anim && ev.some(e => e.tipo === 'parada')) { tocar('parada', { k: 3 }); shake(); const b = this.el.getBoundingClientRect(); sparkle(world, this.el.offsetLeft + this.el.offsetWidth * .3, this.el.offsetTop, this.el.offsetWidth * .4, 120, 14); }
        } else this.resEl.classList.remove('on');
        if (anim && ev.some(e => e.tipo === 'reinicio')) tocar('reinicio');
      }
    }
  };

  /* ---------- Preguntas ---------- */
  RENDER.preguntas = {
    build(Z, reg, ctx, st) {
      this.reg = reg; this.Z = Z; this.idx = -1; this.prev = null;
      if (!(ctx.episodio.contenido.items || []).length) { Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Sin preguntas</span></div>'; this.vacio = true; return; }
      this.vacio = false;
      Z.innerHTML = `<div class="pq ent" style="left:${reg.x + 40}px;top:${reg.y}px;width:${reg.w - 80}px;height:${reg.h}px;justify-content:center"></div>`; this.el = Z.querySelector('.pq');
    },
    pintarPregunta(i) {
      const items = CTX.episodio.contenido.items, q = items[i] || {}, img = recursoUrl(q.imagen), dividido = curL === 'dividido';
      const opts = ['a', 'b', 'c', 'd'].filter(k => (q[k] || '').trim());
      this.el.innerHTML = `<div class="num">${esc(TX(`Pregunta ${i + 1} de ${items.length}`))}</div>` + (img ? `<div class="qimg oculto"><img src="${esc(img)}"></div>` : '') +
        `<div class="hex preg oculto" style="font-size:${dividido ? 34 : 46}px">${esc(q.pregunta)}</div><div class="opts">` +
        opts.map(k => `<div class="hex opt oculto" data-k="${k}" style="font-size:${dividido ? 26 : 36}px"><b>${k.toUpperCase()}</b><span>${esc(q[k])}</span></div>`).join('') + '</div>';
      this.idx = i;
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, q = (CTX.episodio.contenido.items || [])[m.idx] || {};
      if (m.idx !== this.idx) this.pintarPregunta(m.idx);
      const show = (sel, on, delayStep) => this.el.querySelectorAll(sel).forEach((e, j) => { if (on && e.classList.contains('oculto') && anim && delayStep) later(() => e.classList.remove('oculto'), j * delayStep); else e.classList.toggle('oculto', !on); });
      const fase = m.fase, vis = { oculta: 0, pregunta: 1, opciones: 2, elegida: 2, resuelta: 2 }[fase];
      show('.preg, .qimg', vis >= 1, 1); show('.opt', vis >= 2, 160);
      this.el.querySelectorAll('.opt').forEach(o => {
        const k = o.dataset.k; o.classList.toggle('quitada', (m.quitadas || []).includes(k));
        o.classList.toggle('elegida', m.elegida === k && fase === 'elegida');
        o.classList.toggle('ok', fase === 'resuelta' && k === q.correcta);
        o.classList.toggle('mal', fase === 'resuelta' && k === m.elegida && k !== q.correcta);
      });
      if (anim) ev.forEach(e => {
        if (['pregunta', 'opciones', 'elegida', 'comodin', 'cambio'].includes(e.tipo)) tocar(e.tipo);
        if (e.tipo === 'correcta') { tocar('correcta'); const o = this.el.querySelector(`.opt[data-k="${e.k}"]`); if (o) { const b = o.getBoundingClientRect(), sb = stage.getBoundingClientRect(), k = W / sb.width; sparkle(world, (b.left - sb.left) * k, (b.top - sb.top) * k, b.width * k, b.height * k, 14); } confetti(); }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
      });
      suspense(anim && fase === 'elegida');
      if (fase !== 'elegida') suspense(false);
    }
  };

  /* ---------- Panel de letras ---------- */
  const OC = '\u2022'; // 3.16: letra que la vista pública aún no enseña (server/publico.js)
  // Pone en las casillas ya dibujadas las letras que llegan al revelarse (en el mismo orden en que se dibujaron)
  const sincronizarLetras = (casillas, chars, poner) => { if (casillas.length !== chars.length) return; casillas.forEach((c, k) => poner(c, chars[k])); };
  const normL = ch => ch.toUpperCase().replace('Ñ', '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace('\u0001', 'Ñ');
  RENDER.letras = {
    build(Z, reg, ctx, st) { this.reg = reg; this.Z = Z; this.idx = -1; this.vacio = !(ctx.episodio.contenido.items || []).length; if (this.vacio) Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Sin paneles</span></div>'; },
    pintar(i) {
      const it = CTX.episodio.contenido.items[i] || {}, R = CTX.reglas || {}, reg = this.reg;
      const num = (v, d, lo, hi) => { v = Number(v); return Math.max(lo, Math.min(hi, isFinite(v) && v > 0 ? v : d)); };
      const cols = num(R.columnas, 14, 8, 24), nfil = num(R.filas, 3, 2, 6), gap = R.separacion === 0 || R.separacion === '0' ? 0 : num(R.separacion, 8, 0, 30), maxC = num(R.casillaMax, 86, 30, 160);
      const verCat = R.verCategoria !== false && !!it.categoria, verPista = R.verPista !== false && !!it.pista, verUsadas = R.verUsadas !== false;
      // La barra «/» corta la frase donde quiera el guionista; si no, se reparte sola por palabras
      const trozos = String(it.frase || '').toUpperCase().split(/\s*[\/|]\s*/), lineas = [];
      trozos.forEach(t => { const palabras = t.split(/\s+/).filter(Boolean); let cur = ''; palabras.forEach(p => { if (!cur) cur = p; else if ((cur + ' ' + p).length <= cols - (cols > 10 ? 2 : 0)) cur += ' ' + p; else { lineas.push(cur); cur = p; } }); if (cur) lineas.push(cur); });
      while (lineas.length < nfil) lineas[lineas.length % 2 ? 'push' : 'unshift']('');
      // Casillas tan grandes como quepan a lo ancho y a lo alto de su zona (se cambia en Posición y tamaño)
      const extraAlto = (verCat ? 70 : 0) + (verPista ? 50 : 0) + (verUsadas ? 80 : 0) + 60;
      const porAncho = Math.floor((reg.w - 76 - (cols - 1) * gap) / cols), porAlto = Math.floor(((reg.h - extraAlto) / lineas.length - 16 - gap) / 1.3);
      const cw = Math.max(14, Math.min(maxC, porAncho, porAlto)), ch = Math.round(cw * 1.3), izq = R.alinear === 'izquierda';
      const fila = l => { const pad = izq ? 0 : Math.floor((cols - l.length) / 2), cells = []; for (let c = 0; c < cols; c++) { const ch2 = l[c - pad]; cells.push(ch2 === undefined || ch2 === ' ' ? null : ch2); } return cells; };
      const fs = Math.round(ch * .62), dim = `width:${cw}px;height:${ch}px`;
      let html = `<div class="marco" style="--lt-gap:${gap}px">`;
      lineas.forEach(l => { html += '<div class="fila">' + fila(l).map(c => { if (c === null) return `<div class="cas vacia" style="${dim}"><div class="in"><div class="f"></div></div></div>`; const esL = c === OC || /[A-ZÁÉÍÓÚÜÑÇ]/i.test(c); return esL ? `<div class="cas letra" data-l="${c === OC ? '' : normL(c)}" style="${dim}"><div class="in"><div class="f"></div><div class="b" style="font-size:${fs}px">${esc(c)}</div></div></div>` : `<div class="cas signo" style="${dim}"><div class="in"><div class="f" style="font-size:${fs}px">${esc(c)}</div></div></div>`; }).join('') + '</div>'; });
      html += `</div><div class="hex cat">${esc(it.categoria || '')}</div>${verPista ? `<div class="pista script">${esc(it.pista)}</div>` : ''}<div class="usadas"${verUsadas ? '' : ' hidden'}></div>`;
      const col = (k, v) => /^#[0-9a-f]{3,8}$/i.test(String(R[k] || '')) ? `${v}:${R[k]};` : '';
      this.Z.innerHTML = `<div class="lt ent" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px;justify-content:center;${col('colorCasilla', '--lt-cas')}${col('colorLetra', '--lt-letra')}${col('colorVacia', '--lt-vacia')}${col('colorMarco', '--lt-marco')}">${html}</div>`;
      this.el = this.Z.querySelector('.lt'); this.idx = i; this.ver = new Set();
      if (!verCat) this.el.querySelector('.cat').style.display = 'none';
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod; if (m.idx !== this.idx) this.pintar(m.idx);
      const frase = (CTX.episodio.contenido.items[m.idx] || {}).frase || '';
      sincronizarLetras([...this.el.querySelectorAll('.cas:not(.vacia)')], [...String(frase).toUpperCase().split(/\s*[\/|]\s*/).join(' ')].filter(ch => !/\s/.test(ch)), (c, ch) => {
        if (!c.classList.contains('letra')) return; const l = ch === OC ? '' : normL(ch); if (c.dataset.l !== l) { c.dataset.l = l; const b = c.querySelector('.b'); if (b) b.textContent = ch; } });
      this.el.querySelector('.usadas').innerHTML = m.usadas.map(l => `<span class="${[...frase].some(ch => normL(ch) === l) ? 'si' : 'no'}">${l}</span>`).join('');
      const casillas = [...this.el.querySelectorAll('.cas.letra')];
      const debeVer = c => m.resuelto || m.usadas.includes(c.dataset.l);
      const nuevas = casillas.filter(c => debeVer(c) && !c.classList.contains('ver'));
      if (!anim) { casillas.forEach(c => { c.classList.toggle('ver', debeVer(c)); c.classList.remove('lit'); }); return; }
      ev.forEach(e => { if (e.tipo === 'fallo') { tocar('fallo'); shake(); } if (e.tipo === 'cambio') tocar('cambio'); });
      const resuelto = ev.some(e => e.tipo === 'resuelto');
      nuevas.forEach((c, k) => {
        const paso = resuelto && !ev.some(e => e.tipo === 'acierto') ? 90 : 650;
        later(() => { c.classList.add('lit'); if (!resuelto || ev.some(e => e.tipo === 'acierto')) tocar('acierto', { k: k % 8 }); }, k * paso);
        later(() => { c.classList.remove('lit'); c.classList.add('ver'); }, k * paso + (resuelto && paso < 200 ? 120 : 480));
      });
      if (resuelto) later(() => { tocar('resuelto'); confetti(); sparkle(world, this.reg.x + 100, this.reg.y + 40, this.reg.w - 200, 300, 16); }, nuevas.length * (ev.some(e => e.tipo === 'acierto') ? 650 : 90) + 400);
      casillas.forEach(c => { if (!debeVer(c)) c.classList.remove('ver', 'lit'); });
    }
  };

  /* ---------- Tablero de categorías ---------- */
  const fmtNum = (v, dec) => Number(v || 0).toLocaleString('es-ES', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  RENDER.tablero = {
    build(Z, reg, ctx, st) {
      const items = ctx.episodio.contenido.items || []; this.Z = Z; this.reg = reg; this.carta = null; this.cartaIdx = null; this.cells = {};
      if (!items.length) { Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Sin casillas</span></div>'; this.vacio = true; return; }
      this.vacio = false;
      const cats = [], col = {};
      items.forEach((it, i) => { const c = (it.categoria || '—').trim(); if (!(c in col)) { col[c] = cats.length; cats.push({ n: c, items: [] }); } cats[col[c]].items.push(i); });
      const nc = cats.length, nr = Math.max(...cats.map(c => c.items.length)), gap = curL === 'dividido' ? 10 : 16;
      const hh = Math.min(curL === 'dividido' ? 80 : 110, reg.h * .17), cw = (reg.w - gap * (nc - 1)) / nc, ch = Math.min(150, (reg.h - hh - gap * nr) / nr);
      const totalH = hh + nr * (ch + gap), y0 = reg.y + (reg.h - totalH) / 2, r = ctx.reglas;
      let html = '', k = 0;
      cats.forEach((c, ci) => {
        const x = reg.x + ci * (cw + gap), fs = Math.max(16, Math.min(34, cw / Math.max(6, c.n.length) * 1.5));
        html += `<div class="cab ent" style="left:${x}px;top:${y0}px;width:${cw}px;height:${hh}px;font-size:${fs.toFixed(0)}px;--i:${ci}">${esc(c.n)}</div>`;
        c.items.forEach((i, ri) => { const v = items[i].valor; html += `<div class="cel ent" data-i="${i}" style="left:${x}px;top:${y0 + hh + gap + ri * (ch + gap)}px;width:${cw}px;height:${ch}px;font-size:${Math.min(ch * .5, cw * .26).toFixed(0)}px;--i:${nc + k++}">${bigText((r.prefijo || '') + fmtNum(v) + (r.sufijo || ''))}</div>`; });
      });
      Z.innerHTML = `<div class="tb">${html}</div>`;
      $$('.cel', Z).forEach(el => this.cells[el.dataset.i] = el);
    },
    abrirCarta(i, anim) {
      const it = CTX.episodio.contenido.items[i] || {}, reg = this.reg, r = CTX.reglas, img = recursoUrl(it.imagen);
      const fw = reg.w - (curL === 'dividido' ? 20 : 160), fh = reg.h - 20, fx = reg.x + (reg.w - fw) / 2, fy = reg.y + 10;
      const c = document.createElement('div'); c.className = 'tbc';
      Object.assign(c.style, { left: fx + 'px', top: fy + 'px', width: fw + 'px', height: fh + 'px' });
      c.innerHTML = `<div class="cat">${esc(it.categoria || '')} · ${bigText((r.prefijo || '') + fmtNum(it.valor) + (r.sufijo || ''))}</div>${img ? `<img src="${esc(img)}">` : ''}<div class="pq2" style="font-size:${curL === 'dividido' ? 38 : 52}px">${esc(it.pregunta || '')}</div><div class="resp">${esc(it.respuesta || '')}</div>`;
      c.querySelector('.cat .bw').style.fontSize = '1.3em';
      this.Z.appendChild(c); this.carta = c; this.cartaIdx = i;
      const cel = this.cells[i];
      if (anim && cel) {
        const cx = parseFloat(cel.style.left), cy = parseFloat(cel.style.top);
        c.style.transition = 'none'; c.style.transform = `translate(${cx - fx}px,${cy - fy}px) scale(${cel.offsetWidth / fw},${cel.offsetHeight / fh})`; c.style.opacity = '.4';
        reflow(c); c.style.transition = ''; c.style.transform = 'none'; c.style.opacity = '1';
      }
    },
    cerrarCarta(anim) {
      const c = this.carta, cel = this.cells[this.cartaIdx]; this.carta = null; this.cartaIdx = null; if (!c) return;
      if (anim && cel) { const fx = parseFloat(c.style.left), fy = parseFloat(c.style.top); c.style.transform = `translate(${parseFloat(cel.style.left) - fx}px,${parseFloat(cel.style.top) - fy}px) scale(${cel.offsetWidth / c.offsetWidth},${cel.offsetHeight / c.offsetHeight})`; c.style.opacity = '0'; fx2(() => c.remove(), 750); }
      else c.remove();
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod;
      Object.entries(this.cells).forEach(([i, el]) => { el.classList.toggle('usada', m.usadas.includes(+i)); el.classList.toggle('abierta', m.abierta === +i); });
      if (m.fase === 'tablero') { if (this.carta) this.cerrarCarta(anim); }
      else {
        if (this.carta && this.cartaIdx !== m.abierta) this.cerrarCarta(false);
        if (!this.carta) this.abrirCarta(m.abierta, anim);
        const c = this.carta, rsp = c.querySelector('.resp'), trs = (CTX.episodio.contenido.items[m.abierta] || {}).respuesta || (CTX.publico ? '\u00a0' : ''); /* hueco con altura: la tarjeta no se mueve */ if (rsp.textContent !== trs) rsp.textContent = trs; // 3.16: llega con la fase «respuesta»
        rsp.classList.toggle('on', m.fase === 'respuesta');
        c.classList.toggle('ok', m.resultado === 'ok'); c.classList.toggle('mal', m.resultado === 'mal');
      }
      if (anim) ev.forEach(e => {
        if (['abrir', 'respuesta', 'cerrar'].includes(e.tipo)) tocar(e.tipo);
        if (e.tipo === 'acierto') { tocar('acierto'); confetti(); if (this.carta) sparkle(world, this.reg.x + 200, this.reg.y + 100, this.reg.w - 400, this.reg.h - 200, 16); }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
      });
      suspense(anim && m.fase === 'pregunta'); if (m.fase !== 'pregunta') suspense(false);
    }
  };
  const fx2 = (fn, ms) => setTimeout(fn, ms);

  /* ---------- Más o menos ---------- */
  RENDER.masomenos = {
    build(Z, reg, ctx, st) {
      this.Z = Z; this.reg = reg; this.idx = -1; this.prevM = null;
      const items = ctx.episodio.contenido.items || [];
      if (items.length < 2) { Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Hacen falta 2 elementos</span></div>'; this.vacio = true; return; }
      this.vacio = false;
      const div = curL === 'dividido', vs = div ? 110 : 150, cw = Math.min(div ? 360 : 600, (reg.w - vs - 60) / 2), ch = reg.h - (div ? 110 : 130), cx = reg.x + reg.w / 2;
      this.L = { cw, ch, xl: cx - vs / 2 - 30 - cw, xr: cx + vs / 2 + 30, y: reg.y, vs, cx };
      Z.innerHTML = `<div class="mm"><div class="vs ent" style="left:${cx - vs / 2}px;top:${reg.y + ch / 2 - vs / 2}px;width:${vs}px;height:${vs}px">${bigText('VS')}</div>
        <div class="bots ent" style="left:${this.L.xr}px;top:${reg.y + ch + 22}px;width:${cw}px"><div class="bot" data-v="mas">▲ ${esc(ctx.reglas.textoMas || 'MÁS')}</div><div class="bot" data-v="menos">▼ ${esc(ctx.reglas.textoMenos || 'MENOS')}</div></div>
        <div class="racha ent" style="left:${this.L.xl}px;top:${reg.y + ch + 30}px;width:${cw}px"></div></div>`;
      this.mm = Z.querySelector('.mm');
      if (div) { this.mm.querySelector('.vs .bw').style.fontSize = '46px'; $$('.bot', this.mm).forEach(b => { b.style.fontSize = '22px'; b.style.padding = '8px 16px'; b.style.borderWidth = '3px'; }); this.mm.querySelector('.bots').style.gap = '10px'; }
    },
    tarjeta(i, x, mostrar) {
      const it = CTX.episodio.contenido.items[i] || {}, img = recursoUrl(it.imagen), L = this.L, div = curL === 'dividido';
      const t = document.createElement('div'); t.className = 'tarj';
      Object.assign(t.style, { left: x + 'px', top: L.y + 'px', width: L.cw + 'px', height: L.ch + 'px' });
      t.innerHTML = `<div class="img${img ? '' : ' noimg'}" style="${img ? `background-image:url('${esc(img)}')` : ''}"></div><div class="txt" style="${div ? 'font-size:28px' : ''}">${esc(it.texto || '')}</div><div class="cif"></div>`;
      t.dataset.i = i; this.mm.appendChild(t); this.cifra(t, mostrar ? it.valor : null); return t;
    },
    cifra(t, v) {
      const it = CTX.episodio.contenido.items[t.dataset.i] || {}, c = t.querySelector('.cif'), dec = Number(CTX.reglas.decimales) || 0;
      const h = v === null ? bigText('?') : bigText(fmtNum(v, dec)) + (it.unidad ? `<span class="u">${esc(it.unidad)}</span>` : '');
      if (!ponHTML(c, h, h + '|' + curL)) return; // 3.17 (PL-037): sin cambios, ni se reescribe ni se mide
      const bw = c.querySelector('.bw'), u = c.querySelector('.u'), anch = () => bw.offsetWidth + (u ? u.offsetWidth + 12 : 0); let fs = curL === 'dividido' ? 64 : 88; bw.style.fontSize = fs + 'px'; while (bw.offsetWidth && anch() > this.L.cw - 50 && fs > 30) { fs -= 4; bw.style.fontSize = fs + 'px'; }
    },
    contar(t, hasta, alAcabar) {
      const d = 1600, t0 = performance.now(), dec = Number(CTX.reglas.decimales) || 0; let ult = -1;
      const paso = now => { const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3), v = hasta * e; this.cifra(t, Number(v.toFixed(dec)));
        const tick = Math.floor(k * 14); if (tick !== ult && k < 1) { ult = tick; tocar('contador', { k: tick % 6 }); }
        if (k < 1) requestAnimationFrame(paso); else alAcabar(); };
      requestAnimationFrame(paso);
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, items = CTX.episodio.contenido.items, L = this.L;
      if (m.idx !== this.idx) {
        if (anim && m.idx === this.idx + 1 && this.izq && this.der) {
          const viejo = this.izq; viejo.classList.add('sale'); fx2(() => viejo.remove(), 800);
          this.izq = this.der; this.izq.classList.remove('ok', 'mal'); const se0 = this.izq.querySelector('.sello'); if (se0) se0.remove(); this.izq.style.left = L.xl + 'px';
          this.der = this.tarjeta(m.idx, L.xr, false); this.der.classList.add('entra'); reflow(this.der); this.der.classList.remove('entra');
        } else {
          $$('.tarj', this.mm).forEach(t => t.remove());
          this.izq = this.tarjeta(m.idx - 1, L.xl, true); this.der = this.tarjeta(m.idx, L.xr, m.fase === 'revelado');
          if (anim) [this.izq, this.der].forEach((t, k) => { t.classList.add('entra'); reflow(t); fx2(() => t.classList.remove('entra'), k * 150); });
        }
        this.idx = m.idx;
      }
      const resultado = () => { this.der.classList.toggle('ok', m.ok === true); this.der.classList.toggle('mal', m.ok === false);
        let se = this.der.querySelector('.sello'); if (!se) { se = document.createElement('div'); se.className = 'sello'; this.der.appendChild(se); }
        se.textContent = m.ok ? '✓' : '✗'; se.classList.toggle('mal', !m.ok); };
      const revelaAhora = anim && ev.some(e => e.tipo === 'acierto' || e.tipo === 'fallo');
      if (m.fase === 'revelado' && revelaAhora) {
        suspense(false);
        this.contar(this.der, Number(items[m.idx].valor) || 0, () => { resultado(); this.cifra(this.der, items[m.idx].valor);
          if (m.ok) { tocar('acierto'); confetti(); sparkle(world, L.xr, L.y + L.ch - 160, L.cw, 140, 14); } else { tocar('fallo'); shake(); } });
      } else if (m.fase === 'revelado') { this.cifra(this.der, items[m.idx].valor); resultado(); }
      else { this.cifra(this.der, null); this.der.classList.remove('ok', 'mal'); const se = this.der.querySelector('.sello'); if (se) se.remove(); }
      $$('.bot', this.mm).forEach(b => { b.classList.toggle('on', m.apuesta === b.dataset.v); b.classList.toggle('off', !!m.apuesta && m.apuesta !== b.dataset.v); });
      this.mm.querySelector('.racha').innerHTML = m.racha || m.mejor ? `${TX('Racha')} <b>${m.racha}</b>${m.mejor > m.racha ? ` · ${TX('mejor')} ${m.mejor}` : ''}` : '';
      if (anim) ev.forEach(e => { if (e.tipo === 'apuesta') tocar('apuesta'); if (e.tipo === 'cambio') tocar('cambio'); });
      if (m.fase === 'esperando') suspense(anim && !!m.apuesta);
    }
  };

  /* ---------- Foto que se revela ---------- */
  RENDER.revelado = {
    build(Z, reg, ctx, st) {
      this.Z = Z; this.reg = reg; this.idx = -1;
      if (!(ctx.episodio.contenido.items || []).length) { Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Sin imágenes</span></div>'; this.vacio = true; return; }
      this.vacio = false;
      const conPista = ctx.reglas.mostrarPista !== false, fh = reg.h - (conPista ? 150 : 110), fw = Math.min(reg.w - 20, fh * 1.6), h2 = Math.min(fh, fw / 1.6);
      this.F = { w: fw, h: h2 };
      Z.innerHTML = `<div class="rv ent" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px"><div class="marco" style="width:${fw}px;height:${h2}px"></div><div class="hex resp"></div><div class="pista"></div></div>`;
      this.rv = Z.querySelector('.rv'); this.marco = Z.querySelector('.marco');
    },
    total() { const r = CTX.reglas; return r.modo === 'casillas' ? Math.max(1, (Number(r.filas) || 4) * (Number(r.columnas) || 5)) : Math.max(2, Number(r.pasos) || 8); },
    pintar(i) {
      const it = CTX.episodio.contenido.items[i] || {}, url = recursoUrl(it.imagen), r = CTX.reglas, modo = r.modo || 'casillas', F = this.F;
      this.modo = modo; this.idx = i; this.pasoPintado = -1;
      let h = url ? `<img src="${esc(url)}" ${modo === 'pixelado' ? 'style="opacity:0"' : ''}>` : '<div class="sin">?</div>'; // 3.17 (PL-025): marcador neutro, sin texto técnico en emisión
      if (modo === 'pixelado') h += '<canvas></canvas>';
      if (modo === 'casillas') {
        const fi = Math.max(1, Number(r.filas) || 4), co = Math.max(1, Number(r.columnas) || 5), tw = F.w / co, th = F.h / fi;
        for (let y = 0; y < fi; y++) for (let x = 0; x < co; x++) h += `<div class="tapa" data-k="${y * co + x}" style="left:${x * tw}px;top:${y * th}px;width:${tw}px;height:${th}px;transition-delay:0ms"><span style="font-size:${Math.min(tw, th) * .4}px">${y * co + x + 1}</span></div>`;
        const rnd = mulberry32(i * 17 + 3), ord = [...Array(fi * co).keys()]; for (let k = ord.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1));[ord[k], ord[j]] = [ord[j], ord[k]]; } this.orden = ord;
      }
      if (Number(r.puntosInicio) > 0) h += '<div class="vale"></div>';
      this.marco.innerHTML = h;
      this.img = this.marco.querySelector('img'); this.cv = this.marco.querySelector('canvas');
      if (this.cv) { this.cv.width = F.w; this.cv.height = F.h; if (this.img) this.img.onload = () => { this.pasoPintado = -1; this.dibujar(this.ultimo || 0, false); }; }
      const pz = this.rv.querySelector('.pista'); ponTexto(pz, r.mostrarPista !== false ? (it.pista || '') : ''); ponClase(pz, 'pista script');
      const rs = this.rv.querySelector('.resp'); rs.textContent = it.respuesta || (CTX.publico ? '\u00a0' : ''); rs.classList.remove('on');
    },
    dibujar(paso, resuelto) {
      this.ultimo = paso; const tot = this.total(), F = this.F;
      if (this.modo === 'desenfoque' && this.img) this.img.style.filter = resuelto ? 'none' : `blur(${(46 * Math.pow(1 - paso / tot, 1.4) + 2).toFixed(1)}px) saturate(${(.4 + .6 * paso / tot).toFixed(2)})`;
      if (this.modo === 'pixelado' && this.cv) {
        if (resuelto) { this.cv.style.transition = 'opacity .8s'; this.cv.style.opacity = '0'; if (this.img) { this.img.style.transition = 'opacity .8s'; this.img.style.opacity = '1'; } return; }
        this.cv.style.opacity = '1'; if (this.img) this.img.style.opacity = '0';
        const g = this.cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, F.w, F.h);
        if (!this.img || !this.img.complete || !this.img.naturalWidth) return;
        const bloques = Math.round(5 * Math.pow(36, paso / tot)), bw = Math.max(1, bloques), bh = Math.max(1, Math.round(bw * F.h / F.w));
        const tmp = document.createElement('canvas'); tmp.width = bw; tmp.height = bh; const tg = tmp.getContext('2d');
        const iw = this.img.naturalWidth, ih = this.img.naturalHeight, s = Math.max(F.w / iw, F.h / ih), sw = F.w / s, sh = F.h / s;
        tg.drawImage(this.img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, bw, bh);
        g.imageSmoothingEnabled = false; g.drawImage(tmp, 0, 0, bw, bh, 0, 0, F.w, F.h);
      }
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, r = CTX.reglas;
      if (m.idx !== this.idx) this.pintar(m.idx);
      const tot = this.total(), resuelto = m.resuelto;
      if (this.modo === 'casillas') {
        const abiertas = new Set(resuelto ? this.orden : this.orden.slice(0, m.paso)); let k = 0;
        $$('.tapa', this.marco).forEach(t => { const fuera = abiertas.has(+t.dataset.k), antes = t.classList.contains('fuera');
          t.style.transitionDelay = anim && fuera && !antes && resuelto ? (k++ * 45) + 'ms' : '0ms'; t.classList.toggle('fuera', fuera);
          if (anim && fuera && !antes && !resuelto) sparkle(this.marco, t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight, 5); });
      } else this.dibujar(m.paso, resuelto);
      const vale = this.marco.querySelector('.vale');
      if (vale) { vale.style.display = resuelto ? 'none' : ''; vale.innerHTML = bigText(String(Math.max(0, (Number(r.puntosInicio) || 0) - m.paso * (Number(r.restaPaso) || 0)))); }
      const rsp = this.rv.querySelector('.resp'), trs = (CTX.episodio.contenido.items[m.idx] || {}).respuesta || (CTX.publico ? '\u00a0' : ''); if (rsp.textContent !== trs) rsp.textContent = trs; // 3.16: llega al resolver (hasta entonces, un hueco con altura)
      rsp.classList.toggle('on', resuelto);
      if (anim) ev.forEach(e => {
        if (e.tipo === 'descubre') tocar('descubre', { k: m.paso % 6 });
        if (e.tipo === 'cambio') tocar('cambio');
        if (e.tipo === 'resuelto') { fx2(() => { tocar('resuelto'); confetti(); }, this.modo === 'casillas' ? 500 : 300); }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
      });
    }
  };

  /* ---------- Rosco ---------- */
  RENDER.rosco = {
    build(Z, reg, ctx, st) {
      const items = ctx.episodio.contenido.items || [], n = items.length; this.Z = Z; this.reg = reg; this.prev = null; clearInterval(this.reloj);
      if (!n) { Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Sin letras</span></div>'; this.vacio = true; return; }
      this.vacio = false; this.varios = !!(st && st.mod && st.mod.multi);
      if (this.varios) return this.buildVarios(Z, reg, ctx, st.mod);
      const div = curL === 'dividido', cam = !div && !!ctx.reglas.sobreCamara, col = ctx.reglas.colocacion || 'centro';
      let R = div ? Math.min(reg.w / 2 - 50, reg.h / 2 - 45) : reg.h / 2 - 34, cx = div ? reg.x + reg.w / 2 : reg.x + R + 50, cy = reg.y + reg.h / 2;
      // 3.18 «Sobre la cámara»: el rosco ocupa la pantalla (sin letrero) y deja el centro libre para la cara del concursante
      if (cam) { if (col === 'centro') { R = 385; cx = 960; cy = 450; } else { R = 420; cx = col === 'izquierda' ? 500 : 1420; cy = 520; } }
      const d = Math.min(cam ? 84 : 78, 2 * Math.PI * R / n * .82);
      let h = '<div class="ro">';
      items.forEach((it, i) => { const ang = -Math.PI / 2 + i * 2 * Math.PI / n, x = cx + R * Math.cos(ang), y = cy + R * Math.sin(ang);
        h += `<div class="disco ent" data-i="${i}" style="left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;font-size:${d * .55}px;--i:${i}">${esc((it.letra || '?').toUpperCase().slice(0, 2))}</div>`; });
      // sobre la cámara y en el centro, el marcador de aciertos va abajo a la izquierda (el centro es la cara)
      const cxC = cam && col === 'centro' ? 150 : cx, cyC = cam && col === 'centro' ? 870 : cy - 120;
      const wC = cam && col === 'centro' ? 270 : 200;
      h += `<div class="cuenta ent" style="left:${Math.max(20, cxC - wC / 2)}px;top:${cyC}px;width:${wC}px"><div class="n"></div><small>${TX('aciertos')}</small><div class="mini"></div></div>`;
      let dw = div ? R * 1.45 : reg.w - 2 * R - 150, dx = div ? cx - dw / 2 : cx + R + 70, dy = div ? cy - R * .12 : reg.y + 40, dh = div ? R * .78 : reg.h - 80;
      if (cam && col === 'centro') { dx = 330; dw = 1260; dy = 890; dh = 160; }          // franja de abajo, como un rótulo
      else if (cam) { dw = 820; dx = col === 'izquierda' ? 1010 : 90; dy = 330; dh = 420; } // al otro lado del rosco
      h += `<div class="def ent" style="left:${dx}px;top:${dy}px;width:${dw}px;height:${dh}px"><div class="tit"></div><div class="txt" style="${div ? 'font-size:22px' : ''}"></div><div class="resp"></div></div></div>`;
      Z.innerHTML = h; this.ro = Z.querySelector('.ro'); this.discos = $$('.disco', Z); this.def = Z.querySelector('.def');
      this.ro.classList.toggle('camara', cam); this.ro.classList.toggle('camara-centro', cam && col === 'centro');
      if (div) { this.ro.querySelector('.cuenta .n').style.cssText = 'width:84px;height:84px;border-width:3px'; const cu = this.ro.querySelector('.cuenta'); cu.style.top = (cy - R * .72) + 'px'; cu.querySelector('small').style.fontSize = '15px'; cu.querySelector('.mini').style.fontSize = '15px'; Object.assign(this.def.style, { padding: '14px 20px', gap: '8px', borderWidth: '3px' }); this.def.querySelector('.tit').style.fontSize = '20px'; this.def.querySelector('.resp').style.fontSize = '24px'; }
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      if (!!(st.mod && st.mod.multi) !== !!this.varios) this.build(this.Z, this.reg, CTX, st); // ha cambiado el número de roscos
      if (this.varios) return this.applyVarios(st, ev, anim);
      const m = st.mod, items = CTX.episodio.contenido.items, r = CTX.reglas;
      this.discos.forEach((dd, i) => { dd.classList.toggle('ok', m.e[i] === 1); dd.classList.toggle('mal', m.e[i] === 2); dd.classList.toggle('act', !m.terminado && m.actual === i); });
      const ok = m.e.filter(x => x === 1).length, mal = m.e.filter(x => x === 2).length, pend = m.e.filter(x => x === 0).length;
      const cn = this.ro.querySelector('.cuenta .n'); if (ponHTML(cn, bigText(String(ok)), ok + '|' + curL)) cn.querySelector('.bw').style.fontSize = curL === 'dividido' ? '50px' : '90px';
      ponTexto(this.ro.querySelector('.cuenta .mini'), `${mal} ${mal === 1 ? 'fallo' : 'fallos'} · ${pend} por jugar`); ponTexto(this.ro.querySelector('.cuenta small'), ok === 1 ? 'acierto' : 'aciertos');
      this.m = m; clearTimeout(this.t1); clearTimeout(this.t2);
      const pinta = (idx) => {
        const m = this.m, it = items[idx == null ? m.actual : idx] || {};
        if (m.terminado && idx == null) { ponHTML(this.def.querySelector('.tit'), ''); ponHTML(this.def.querySelector('.txt'), `<span class="script" style="font-size:1.6em;color:var(--oro)">${esc(r.textoFin || '¡Rosco completado!')}</span>`); }
        else { ponHTML(this.def.querySelector('.tit'), `${TX(it.tipo === 'contiene' ? 'Contiene la' : 'Empieza por')}<b>${esc((it.letra || '').toUpperCase())}</b>`); ponHTML(this.def.querySelector('.txt'), esc(it.definicion || '')); }
        this.def.querySelector('.resp').classList.remove('on'); this.def.classList.remove('cambia');
      };
      const cambio = anim && ev.some(e => e.tipo === 'cambio' || e.tipo === 'fin');
      if (cambio && ev.some(e => e.tipo === 'fallo') && r.respuestaFallo !== false) {
        pinta(m.ultimo.i); const resp = this.def.querySelector('.resp'); resp.textContent = (items[m.ultimo.i] || {}).respuesta || ''; resp.classList.add('on');
        this.t1 = setTimeout(() => { this.def.classList.add('cambia'); this.t2 = setTimeout(() => pinta(), 300); }, 2200);
      } else if (cambio) { this.def.classList.add('cambia'); this.t2 = setTimeout(() => pinta(), 300); }
      else pinta();
      if (anim) ev.forEach(e => {
        const dd = this.discos[e.i];
        if (e.tipo === 'acierto') { tocar('acierto'); if (dd) { dd.classList.remove('golpe'); reflow(dd); dd.classList.add('golpe'); sparkle(this.ro, dd.offsetLeft, dd.offsetTop, dd.offsetWidth, dd.offsetHeight, 6); } }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
        if (e.tipo === 'pasa') tocar('pasa');
        if (e.tipo === 'fin') later(() => { tocar('fin'); confetti(); }, 500);
      });
    },
    /* 3.19: varios roscos a la vez, uno por concursante. Uno al lado de otro (sobre la cámara, cada uno encima de su
     * concursante), con su placa (nombre, aciertos y tiempo) y una sola franja de definición abajo, la del rosco con turno. */
    buildVarios(Z, reg, ctx, m) {
      const items = ctx.episodio.contenido.items || [], R = m.multi.r, N = R.length, cam = curL !== 'dividido' && !!ctx.reglas.sobreCamara;
      const js = ctx.episodio.jugadores || [];
      const A = cam ? { x: 20, y: 20, w: 1880, h: 1040 } : reg; // zona que se reparte
      const defH = cam ? 150 : Math.max(110, Math.min(150, A.h * .18)), plH = 78, gap = 14;
      const colW = A.w / N, alto = A.h - defH - plH - 2 * gap;
      const Rr = Math.max(80, Math.min(colW / 2 - 34, alto / 2 - 30));
      let h = '<div class="ro rv' + (cam ? ' camara' : '') + '">';
      this.anillos = R.map((x, k) => {
        const cx = A.x + colW * (k + .5), cy = A.y + 30 + Rr + Math.max(0, (alto - 2 * Rr) / 2 - 20), /* centrado en el alto que sobra */ filas = x.e.map((v, i) => v === -1 ? -1 : i).filter(i => i >= 0), nn = filas.length || 1;
        const d = Math.min(cam ? 72 : 66, 2 * Math.PI * Rr / nn * .82), col = (js[k] && js[k].color) || (k % 2 ? 'var(--neon)' : 'var(--oro)');
        h += `<div class="anillo" data-k="${k}">`;
        filas.forEach((i, p) => { const ang = -Math.PI / 2 + p * 2 * Math.PI / nn, X = cx + Rr * Math.cos(ang), Y = cy + Rr * Math.sin(ang);
          h += `<div class="disco ent" data-k="${k}" data-i="${i}" style="left:${X - d / 2}px;top:${Y - d / 2}px;width:${d}px;height:${d}px;font-size:${d * .55}px;--i:${p}">${esc((items[i].letra || '?').toUpperCase().slice(0, 2))}</div>`; });
        const pw = Math.min(colW - 30, 420);
        h += `<div class="placa ent" style="left:${cx - pw / 2}px;top:${cy + Rr + 34}px;width:${pw}px;height:${plH}px;--color:${esc(col)}"><span class="nom">${esc((js[k] && js[k].nombre) || 'Rosco ' + (k + 1))}</span><span class="ac"><b></b><small>${TX('aciertos')}</small></span><span class="tm"></span></div></div>`;
        return { cx, cy };
      });
      const dw = Math.min(A.w - 40, 1500), dy = A.y + A.h - defH;
      h += `<div class="def ent" style="left:${A.x + (A.w - dw) / 2}px;top:${dy}px;width:${dw}px;height:${defH}px"><div class="tit"></div><div class="txt"></div><div class="resp"></div></div></div>`;
      Z.innerHTML = h; this.ro = Z.querySelector('.ro'); this.def = Z.querySelector('.def');
      this.discos = $$('.disco', Z); this.placas = $$('.placa', Z); this.anillosEl = $$('.anillo', Z);
      this.reloj = setInterval(() => this.relojes(), 250);
    },
    relojes() {
      if (!this.ro || !this.ro.isConnected) { clearInterval(this.reloj); return; }
      const st = this.st; if (!st || !st.mod || !st.mod.multi || !this.placas) return;
      const M = st.mod.multi, c = st.crono || {}, fmt = s => { const t = Math.ceil(Math.max(0, s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
      this.placas.forEach((pl, k) => { const x = M.r[k]; if (!x) return;
        const t = k === M.turno && !st.mod.terminado ? (c.corriendo ? (c.finEn - CON.ahora()) / 1000 : c.restante) : (x.t == null ? c.total : x.t);
        ponTexto(pl.querySelector('.tm'), fmt(t)); pl.classList.toggle('poco', k === M.turno && !!c.corriendo && t <= 10); });
    },
    applyVarios(st, ev, anim) {
      const m = st.mod, M = m.multi, items = CTX.episodio.contenido.items, r = CTX.reglas; this.st = st;
      // el rosco con turno se pinta con el espejo de arriba (va al día); los demás, con lo guardado
      const E = M.r.map((x, k) => k === M.turno ? m.e : x.e), act = M.r.map((x, k) => k === M.turno ? m.actual : x.actual);
      this.discos.forEach(dd => { const k = +dd.dataset.k, i = +dd.dataset.i, v = E[k][i];
        dd.classList.toggle('ok', v === 1); dd.classList.toggle('mal', v === 2); dd.classList.toggle('act', !m.terminado && k === M.turno && act[k] === i); });
      this.anillosEl.forEach((an, k) => { an.classList.toggle('turno', !m.terminado && k === M.turno); an.classList.toggle('acabado', !!M.r[k].terminado); an.classList.toggle('gana', !!m.terminado && (M.ganadores || []).includes(k)); });
      this.placas.forEach((pl, k) => ponTexto(pl.querySelector('.ac b'), String(E[k].filter(v => v === 1).length)));
      this.relojes();
      this.m = m; clearTimeout(this.t1); clearTimeout(this.t2);
      const nom = k => esc(((CTX.episodio.jugadores || [])[k] || {}).nombre || 'Rosco ' + (k + 1));
      const pinta = (idx, k) => {
        const m = this.m, M = m.multi; k = k == null ? M.turno : k; const it = items[idx == null ? m.actual : idx] || {};
        if (m.terminado && idx == null) {
          const g = (M.ganadores || []).map(nom); ponHTML(this.def.querySelector('.tit'), '');
          ponHTML(this.def.querySelector('.txt'), `<span class="script" style="font-size:1.4em;color:var(--oro)">${g.length === 1 ? `Gana ${g[0]}` : g.length ? `Empate: ${g.join(' y ')}` : esc(r.textoFin || '¡Rosco completado!')}</span>`);
        } else { ponHTML(this.def.querySelector('.tit'), `<i>${nom(k)}</i> ${TX(it.tipo === 'contiene' ? 'Contiene la' : 'Empieza por')}<b>${esc((it.letra || '').toUpperCase())}</b>`); ponHTML(this.def.querySelector('.txt'), esc(it.definicion || '')); }
        this.def.querySelector('.resp').classList.remove('on'); this.def.classList.remove('cambia');
      };
      const cambio = anim && ev.some(e => e.tipo === 'cambio' || e.tipo === 'fin' || e.tipo === 'turnoRosco');
      const fallo = ev.find(e => e.tipo === 'fallo');
      if (cambio && fallo && r.respuestaFallo !== false) {
        // la respuesta de la letra fallada, en el rosco que ha fallado, antes de pasar al siguiente
        pinta(fallo.i, fallo.k); const resp = this.def.querySelector('.resp'); resp.textContent = (items[fallo.i] || {}).respuesta || ''; resp.classList.add('on');
        this.t1 = setTimeout(() => { this.def.classList.add('cambia'); this.t2 = setTimeout(() => pinta(), 300); }, 2200);
      } else if (cambio) { this.def.classList.add('cambia'); this.t2 = setTimeout(() => pinta(), 300); }
      else pinta();
      if (anim) ev.forEach(e => {
        const dd = this.discos.find(x => +x.dataset.i === e.i && +x.dataset.k === e.k);
        if (e.tipo === 'acierto') { tocar('acierto'); if (dd) { dd.classList.remove('golpe'); reflow(dd); dd.classList.add('golpe'); sparkle(this.ro, dd.offsetLeft, dd.offsetTop, dd.offsetWidth, dd.offsetHeight, 6); } }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
        if (e.tipo === 'pasa') tocar('pasa');
        if (e.tipo === 'turnoRosco') tocar('turnoRosco');
        if (e.tipo === 'roscoCompleto') tocar('roscoCompleto');
        if (e.tipo === 'roscoSinTiempo') tocar('roscoSinTiempo');
        if (e.tipo === 'fin') later(() => { tocar('fin'); confetti(); }, 500);
      });
    }
  };

  /* ---------- Respuestas ocultas ---------- */
  const listaResp = it => String((it || {}).respuestas || '').split(/\r?\n|;/).map(l => l.trim()).filter(Boolean).slice(0, 8).map(l => { const m = /^(.*?)[\s:=\-–]+(\d+)\s*$/.exec(l); return m ? { texto: m[1].trim(), puntos: Number(m[2]) } : { texto: l, puntos: 0 }; });
  RENDER.respuestas = {
    build(Z, reg, ctx, st) { this.Z = Z; this.reg = reg; this.idx = -1; this.vacio = !(ctx.episodio.contenido.items || []).length; if (this.vacio) Z.innerHTML = '<div class="vacio"><span class="script" style="font-size:60px">Sin preguntas</span></div>'; },
    pintar(i) {
      const it = CTX.episodio.contenido.items[i] || {}, L = listaResp(it), reg = this.reg, div = curL === 'dividido';
      const filas = Math.max(2, Math.ceil(Math.max(L.length, 4) / 2)), hp = div ? 80 : 100, hTab = reg.h - hp - 110, fh = Math.min(div ? 96 : 128, (hTab - 44 - (filas - 1) * 14) / filas), fs = Math.round(fh * .42);
      let slots = ''; for (let k = 0; k < filas * 2; k++) { const a = L[k];
        slots += `<div class="hue${a ? '' : ' nada'}" data-k="${k}" style="height:${fh}px;font-size:${fs}px">${a ? `<div class="in"><div class="f"><span>${k + 1}</span></div><div class="b"><em>${esc(a.texto)}</em><b>${a.puntos || ''}</b></div></div>` : `<div class="in"><div class="f" style="opacity:.35"></div></div>`}</div>`; }
      this.Z.innerHTML = `<div class="rs ent" style="left:${reg.x + (div ? 0 : 60)}px;top:${reg.y}px;width:${reg.w - (div ? 0 : 120)}px"><div class="hex preg oculto" style="${div ? 'font-size:28px;min-height:80px;padding:12px 26px' : ''}">${esc(it.pregunta || '')}</div><div class="tab" style="grid-template-rows:repeat(${filas},${fh}px)">${slots}</div><div class="fila2" style="display:flex;gap:40px;align-items:center"><div class="xs"></div><div class="total"><span>Total</span><span class="tv"></span></div></div></div>`;
      this.el = this.Z.querySelector('.rs'); this.idx = i; this.L = L;
      $$('.b em', this.el).forEach(e => { let f = parseFloat(getComputedStyle(e).fontSize); while (e.scrollWidth > e.clientWidth && f > 14) { f -= 2; e.style.fontSize = f + 'px'; } });
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod; if (m.idx !== this.idx) this.pintar(m.idx);
      // 3.16: las respuestas llegan a la pantalla a medida que se revelan; se escriben en su hueco
      const Lv = listaResp(CTX.episodio.contenido.items[m.idx]); if (JSON.stringify(Lv) !== JSON.stringify(this.L)) { this.L = Lv;
        $$('.hue', this.el).forEach(h => { const a = Lv[+h.dataset.k], em = h.querySelector('.b em'), b = h.querySelector('.b b'); if (a && em) { em.textContent = a.texto; if (b) b.textContent = a.puntos || ''; } }); }
      this.el.querySelector('.preg').classList.toggle('oculto', m.fase === 'oculta');
      const todas = ev.find(e => e.tipo === 'todas');
      $$('.hue', this.el).forEach(h => { const k = +h.dataset.k, ver = m.reveladas.includes(k), antes = h.classList.contains('ver');
        if (ver && !antes && anim && todas) { const j = todas.nuevas.indexOf(k); later(() => { h.classList.add('ver'); tocar('todas', { k: j }); }, Math.max(0, j) * 260); }
        else h.classList.toggle('ver', ver); });
      const tot = m.reveladas.reduce((a, k) => a + ((this.L[k] || {}).puntos || 0), 0), r = CTX.reglas;
      this.el.querySelector('.tv').innerHTML = bigText(String(tot) + (r.textoPuntos ? ' ' + r.textoPuntos : ''));
      this.el.querySelector('.xs').innerHTML = '<i>✗</i>'.repeat(m.fallos);
      if (anim) ev.forEach(e => {
        if (e.tipo === 'pregunta' || e.tipo === 'cambio') tocar(e.tipo);
        if (e.tipo === 'revelada') { tocar('revelada'); const h = this.el.querySelector(`.hue[data-k="${e.i}"]`); if (h) later(() => sparkle(this.el, h.offsetLeft, h.offsetTop, h.offsetWidth, h.offsetHeight, 8), 350); }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); const x = document.createElement('div'); x.className = 'rs-x'; x.innerHTML = '<i>✗</i>'.repeat(e.n); world.appendChild(x); fx(() => x.remove(), 1700); }
      });
    }
  };

  /* ---------------- marcador y cronómetro ---------------- */
  let marcEl = null, cronoEl = null, cronoRaf = null, puntosMostrados = [];
  function construirMarcador() {
    const js = CTX.episodio.jugadores || []; if (!js.length) { marcEl = null; return; }
    marcEl = document.createElement('div'); marcEl.className = 'marcador';
    const com = String(((CTX.plantilla || {}).escena || {}).comodines || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
    marcEl.innerHTML = js.map((j, i) => `<div class="jug ent" style="--c:${esc(j.color || CTX.tema.colores.neon)};--i:${i}"><div class="n">${esc(j.nombre || TX('Jugador ' + (i + 1)))}</div><div class="pts">${bigText('0')}</div>${com.length ? `<div class="coms">${com.map(c => `<span data-c="${esc(c)}">${esc(c)}</span>`).join('')}</div>` : ''}<div class="apu"></div></div>`).join('');
    world.appendChild(marcEl); puntosMostrados = js.map(() => null);
  }
  function actualizarMarcador(st, anim) {
    if (!marcEl) return; marcEl.classList.toggle('oculto-x', !st.marcador.visible && !EDITAR);
    [...marcEl.children].forEach((el, i) => {
      el.classList.toggle('turno', st.marcador.turno === i);
      el.classList.toggle('pulsa', !!st.pulsador && st.pulsador.ganador === i);
      el.classList.toggle('fuera-d', !!st.desempate && st.desempate.activo && !st.desempate.jugadores.includes(i));
      const usados = ((st.marcador.comodines || [])[i]) || []; el.querySelectorAll('.coms span').forEach(c => c.classList.toggle('usado', usados.includes(c.dataset.c)));
      const ap = (st.marcador.apuestas || [])[i], apEl = el.querySelector('.apu'); apEl.textContent = ap !== null && ap !== undefined ? TX('Apuesta') + ' ' + ap : ''; apEl.classList.toggle('on', ap !== null && ap !== undefined);
      const v = st.marcador.puntos[i] || 0, a = puntosMostrados[i];
      const set = x => { el.querySelector('.pts').innerHTML = bigText(String(Math.round(x * 100) / 100)); };
      if (a === null || !anim) set(v);
      else if (a !== v) { el.classList.remove('sube'); reflow(el); el.classList.add('sube'); const t0 = performance.now(), d = 700; const step = now => { const t = Math.min(1, (now - t0) / d); set(a + (v - a) * (1 - Math.pow(1 - t, 3))); if (t < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
      puntosMostrados[i] = v;
    });
  }
  function construirCrono(L) {
    cronoEl = document.createElement('div'); cronoEl.className = 'crono ent';
    const s = L === 'dividido' ? 130 : 170; cronoEl.dataset.ancho = s; /* 3.17 (PL-036): el ancho se sabe aquí; no se mide en cada segundo */ Object.assign(cronoEl.style, L === 'dividido' ? { left: '1500px', top: '30px', width: s + 'px', height: s + 'px' } : { left: '1690px', top: '34px', width: s + 'px', height: s + 'px' });
    const c = CTX.tema.colores;
    cronoEl.innerHTML = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="${c.placa}" stroke="${c.neon}" stroke-width="2" style="filter:drop-shadow(0 0 6px ${c.neon})"/><circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="7"/><circle class="arc" cx="50" cy="50" r="40" fill="none" stroke="${c.oro}" stroke-width="7" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="251.3" stroke-dashoffset="0"/></svg><div class="dig"></div>`;
    world.appendChild(cronoEl);
  }
  function actualizarCrono(st) {
    if (!cronoEl) return; const c = st.crono; cronoEl.classList.toggle('oculto-x', !c.visible && !EDITAR);
    cancelAnimationFrame(cronoRaf);
    const pintar = () => {
      const rest = c.corriendo ? Math.max(0, (c.finEn - CON.ahora()) / 1000) : c.restante, tot = c.total || 1;
      const sec = Math.ceil(rest), txt = sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : String(sec);
      const dig = cronoEl.querySelector('.dig'); if (dig.dataset.t !== txt) { dig.innerHTML = bigText(txt); dig.dataset.t = txt; dig.querySelector('.bw').style.fontSize = (txt.length > 3 ? 40 : 54) * ((Number(cronoEl.dataset.ancho) || 170) / 170) + 'px'; }
      cronoEl.querySelector('.arc').setAttribute('stroke-dashoffset', (251.3 * (1 - rest / tot)).toFixed(1));
      cronoEl.querySelector('.arc').setAttribute('stroke', rest <= 10 ? CTX.tema.colores.fallo : CTX.tema.colores.oro);
      cronoEl.classList.toggle('alerta', c.corriendo && rest <= 10 && rest > 0);
      if (c.corriendo && rest > 0) cronoRaf = requestAnimationFrame(pintar);
    };
    pintar();
  }

  /* ---------------- ajustes de posición y escala (por plantilla y diseño) ---------------- */
  const NOMBRES_AJ = { letrero: 'Letrero', zona: 'Concurso', marcador: 'Marcador', crono: 'Cronómetro' };
  const ZS = { letrero: 3, zona: 2, marcador: 5, crono: 5 };
  const nombreAj = k => k.startsWith('pz:') ? ((piezasDef().find(p => 'pz:' + p.id === k) || {}).nombre || TX('Pieza')) : TX(NOMBRES_AJ[k]);
  function ajusteDe(k) { const a = (((CTX.plantilla || {}).escena || {}).ajustes || {})[curL] || {}; return Object.assign({ dx: 0, dy: 0, s: 1 }, a[k]); }
  function envolver(el, k, caja) {
    if (!el) return null;
    const w = document.createElement('div'); w.className = 'ajw'; w.dataset.k = k; w.style.zIndex = ZS[k] || 6;
    el.parentNode.insertBefore(w, el); w.appendChild(el);
    w._caja = caja || (() => { const sb = stage.getBoundingClientRect(), kk = sb.width / W, r = el.getBoundingClientRect(); return { x: (r.left - sb.left) / kk, y: (r.top - sb.top) / kk, w: r.width / kk, h: r.height / kk }; });
    w._aj = ajusteDe(k); pintarAjuste(w); return w;
  }
  function pintarAjuste(w) {
    const a = w._aj, c = w._c || (w._c = w._caja());
    w.style.transformOrigin = `${c.x + c.w / 2}px ${c.y + c.h / 2}px`;
    w.style.transform = a.dx || a.dy || a.s !== 1 ? `translate(${a.dx}px,${a.dy}px) scale(${a.s})` : '';
  }
  function asasEdicion() {
    if (!EDITAR) return;
    $$('.ajw', world).forEach(w => {
      const c = w._c; if (!c || !c.w) return;
      const h = document.createElement('div'); h.className = 'ajh';
      Object.assign(h.style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' });
      h.innerHTML = `<b>${esc(nombreAj(w.dataset.k))}</b><i class="esq"></i>`; w.appendChild(h); if (w.dataset.k === ajSel) h.classList.add('sel');
      h.onpointerdown = ev => {
        ev.preventDefault(); h.setPointerCapture(ev.pointerId); seleccionar(w.dataset.k); parent.postMessage({ t: 'sel', k: w.dataset.k }, '*');
        const k = stage.getBoundingClientRect().width / W, a0 = Object.assign({}, w._aj), x0 = ev.clientX, y0 = ev.clientY, esc = ev.target.classList.contains('esq');
        h.onpointermove = e => {
          const ddx = (e.clientX - x0) / k, ddy = (e.clientY - y0) / k;
          if (esc) w._aj.s = Math.max(.3, Math.min(2.5, +(a0.s * (1 + (ddx + ddy) / (c.w + c.h))).toFixed(3)));
          else { let nx = a0.dx + ddx / 1, ny = a0.dy + ddy; if (!e.shiftKey) { nx = Math.round(nx / 10) * 10; ny = Math.round(ny / 10) * 10; } w._aj.dx = nx; w._aj.dy = ny; }
          pintarAjuste(w);
        };
        h.onpointerup = () => { h.onpointermove = null; parent.postMessage({ t: 'ajuste', diseno: curL, k: w.dataset.k, v: w._aj }, '*'); informarPiezas(); };
      };
    });
    world.classList.add('editando'); informarPiezas();
  }
  // Editor visual de piezas: la app manda órdenes y la salida le cuenta dónde está cada pieza
  let ajSel = '';
  function seleccionar(k) { ajSel = k; $$('.ajh', world).forEach(h => h.classList.toggle('sel', h.parentNode.dataset.k === k)); }
  function informarPiezas() { if (!EDITAR) return; const piezas = {}; $$('.ajw', world).forEach(w => { piezas[w.dataset.k] = { caja: w._c, aj: w._aj }; }); parent.postMessage({ t: 'piezas', diseno: curL, piezas }, '*'); }
  addEventListener('message', e => {
    const m = e.data; if (!EDITAR || !m || typeof m !== 'object') return;
    const w = m.k && $$('.ajw', world).find(x => x.dataset.k === m.k);
    if (m.t === 'selec') seleccionar(m.k);
    else if (m.t === 'ajusteSet' && w) { w._aj = Object.assign({ dx: 0, dy: 0, s: 1 }, m.v); pintarAjuste(w); informarPiezas(); }
    else if (m.t === 'alinear' && w && w._c) {
      const c = w._c, a = w._aj, hh = c.h * a.s, ww = c.w * a.s, cx = c.x + c.w / 2, cy = c.y + c.h / 2, M = 40;
      if (m.modo === 'h') a.dx = Math.round(W / 2 - cx); if (m.modo === 'v') a.dy = Math.round(H / 2 - cy);
      if (m.modo === 'arriba') a.dy = Math.round(M + hh / 2 - cy); if (m.modo === 'abajo') a.dy = Math.round(H - M - hh / 2 - cy);
      if (m.modo === 'izq') a.dx = Math.round(M + ww / 2 - cx); if (m.modo === 'der') a.dx = Math.round(W - M - ww / 2 - cx);
      pintarAjuste(w); parent.postMessage({ t: 'ajuste', diseno: curL, k: w.dataset.k, v: a }, '*'); informarPiezas();
    }
    else if (m.t === 'piezas?') informarPiezas();
  });

  /* ---------------- pulsadores, votación y desempate ---------------- */
  let pulsaEl = null, votEl = null, votSig = '';
  function construirExtras() {
    pulsaEl = document.createElement('div'); pulsaEl.className = 'pulsa-banner'; world.appendChild(pulsaEl);
    votEl = document.createElement('div'); votEl.className = 'votacion'; world.appendChild(votEl); votSig = '';
  }
  function mostrarPulsa(j) {
    const jg = (CTX.episodio.jugadores || [])[j]; if (!jg || !pulsaEl) return;
    pulsaEl.style.setProperty('--c', jg.color || CTX.tema.colores.neon);
    pulsaEl.innerHTML = `<small>${esc(TX('Pulsa'))}</small>${bigText(jg.nombre || '')}`;
    // Tiempos de reacción del resto (si han pulsado en el mismo instante)
    const O = ((ST && ST.pulsador && ST.pulsador.orden) || []).filter(o => o.ms != null && o.j !== j).slice(0, 3);
    if (O.length) pulsaEl.insertAdjacentHTML('beforeend', `<div class="pulsa-ms">${O.map(o => `<span>${esc(((CTX.episodio.jugadores || [])[o.j] || {}).nombre || '')} +${(o.ms / 1000).toFixed(3)} s</span>`).join('')}</div>`);
    pulsaEl.classList.remove('on'); reflow(pulsaEl); pulsaEl.classList.add('on');
    clearTimeout(mostrarPulsa.t); mostrarPulsa.t = setTimeout(() => pulsaEl.classList.remove('on'), 2600);
    sparkle(world, 560, 380, 800, 260, 14); shake();
  }
  function bannerTexto(txt) { if (!pulsaEl) return; pulsaEl.style.setProperty('--c', CTX.tema.colores.oro); pulsaEl.innerHTML = bigText(txt); pulsaEl.classList.remove('on'); reflow(pulsaEl); pulsaEl.classList.add('on'); clearTimeout(mostrarPulsa.t); mostrarPulsa.t = setTimeout(() => pulsaEl.classList.remove('on'), 2600); }
  function actualizarVotacion(st) {
    const V = st.votacion; if (!votEl || !V) return;
    const ver = V.visible && V.opciones && V.opciones.length >= 2;
    votEl.classList.toggle('on', !!ver); votEl.classList.toggle('lateral', !!(CTX.plantilla && CTX.plantilla.modulo === 'escalera')); if (!ver) return; // 3.17 (PL-024): en la Escalera, sobre la columna de premios
    const sig = V.id + '|' + V.opciones.join('|') + '|' + V.abierta + '|' + curL;
    if (sig !== votSig) {
      votSig = sig; const url = (CTX.enlaces || {}).votar || '';
      votEl.innerHTML = `<div class="vp">${esc(V.pregunta || TX('Vota'))}</div><div class="vb">${V.opciones.map((o, i) => `<div class="vo" data-i="${i}"><div class="vt"><span>${esc(o)}</span><b></b></div><div class="vbar"><i></i></div></div>`).join('')}</div>` +
        (V.abierta && url ? `<div class="vq"><img src="/api/qr?texto=${encodeURIComponent(url)}"><div><b>${esc(TX('Vota desde el móvil'))}</b><span>${esc(url.replace(/^https?:\/\//, ''))}</span></div></div>` : `<div class="vcerr">${esc(V.abierta ? '' : TX('Votación cerrada'))}</div>`);
    }
    const tot = Math.max(1, V.total), max = Math.max(...V.votos);
    votEl.querySelectorAll('.vo').forEach(o => { const i = +o.dataset.i, n = V.votos[i] || 0, pct = Math.round(100 * n / tot); o.querySelector('b').textContent = V.total ? pct + '%' : ''; o.querySelector('i').style.width = (V.total ? pct : 0) + '%'; o.classList.toggle('max', !V.abierta && V.total > 0 && n === max); });
  }

  /* ---------- ¿Quién soy? (pistas) ---------- */
  RENDER.pistas = {
    build(Z, reg, ctx) {
      this.Z = Z; this.reg = reg; this.idx = -1; this.vacio = !(ctx.episodio.contenido.items || []).length;
      if (this.vacio) { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${TX('Sin pistas')}</span></div>`; return; }
      const div = curL === 'dividido', w = div ? reg.w : Math.min(1500, reg.w - 80), x = reg.x + (reg.w - w) / 2;
      Z.innerHTML = `<div class="pi ent" style="left:${x}px;top:${reg.y}px;width:${w}px;height:${reg.h}px"><div class="pi-cab"><span class="pi-cat"></span><span class="pi-val"></span></div><div class="pi-l"></div><div class="pi-resp"><div class="pi-img"></div><b></b></div></div>`;
      this.el = Z.querySelector('.pi'); if (div) this.el.classList.add('div');
    },
    lista(it) { return ['pista1', 'pista2', 'pista3', 'pista4', 'pista5'].map(k => String((it || {})[k] || '').trim()).filter(Boolean); },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, it = CTX.episodio.contenido.items[m.idx] || {}, r = CTX.reglas, L = this.lista(it), el = this.el;
      if (m.idx !== this.idx || $$('.pi-p', el).length !== L.length) { this.idx = m.idx; el.querySelector('.pi-l').innerHTML = L.map((t, k) => `<div class="pi-p" data-k="${k}"><i>${k + 1}</i><span>${esc(t)}</span></div>`).join(''); }
      $$('.pi-p span', el).forEach((sp, k) => { if (L[k] != null && sp.textContent !== L[k]) sp.textContent = L[k]; }); // 3.16: cada pista llega al darla
      el.querySelector('.pi-cat').textContent = r.mostrarCategoria !== false && it.categoria ? it.categoria : '';
      const val = Math.max(0, (Number(r.puntosInicio) || 0) - (Math.max(1, m.vistas) - 1) * (Number(r.restaPista) || 0));
      el.querySelector('.pi-val').innerHTML = Number(r.puntosInicio) ? bigText(String(val)) + `<small>${TX('puntos')}</small>` : '';
      $$('.pi-p', el).forEach(p => p.classList.toggle('on', +p.dataset.k < m.vistas || m.fase !== 'jugando'));
      const res = m.fase !== 'jugando', R = el.querySelector('.pi-resp'), img = recursoUrl(it.imagen);
      R.classList.toggle('on', res); R.classList.toggle('ok', m.fase === 'acertado'); el.classList.toggle('res', res);
      R.querySelector('b').textContent = it.respuesta || ''; R.querySelector('.pi-img').style.cssText = img ? `background-image:url('${img}')` : 'display:none';
      if (anim) ev.forEach(e => {
        if (e.tipo === 'pista') { tocar('pista'); const p = el.querySelector(`.pi-p[data-k="${e.n - 1}"]`); if (p) { p.classList.add('nueva'); later(() => p.classList.remove('nueva'), 900); } }
        if (e.tipo === 'acierto') { tocar('acierto'); confetti(); }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
        if (e.tipo === 'revelar') tocar('revelar');
        if (e.tipo === 'cambio') tocar('cambio');
      });
    }
  };

  /* ---------- Acierta la cifra ---------- */
  RENDER.cifra = {
    build(Z, reg, ctx) {
      this.Z = Z; this.reg = reg; this.idx = -1; this.vacio = !(ctx.episodio.contenido.items || []).length;
      if (this.vacio) { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${TX('Sin elementos')}</span></div>`; return; }
      const div = curL === 'dividido', w = Math.min(1560, reg.w - (div ? 0 : 60)), x = reg.x + (reg.w - w) / 2;
      Z.innerHTML = `<div class="cf ent${div ? ' div' : ''}" style="left:${x}px;top:${reg.y}px;width:${w}px;height:${reg.h}px"><div class="cf-obj"><div class="cf-img"></div><div class="cf-t"><b></b><small></small></div><div class="cf-v"></div></div><div class="cf-js"></div></div>`;
      this.el = Z.querySelector('.cf');
    },
    num(v) { return fmtNum(v, Number(CTX.reglas.decimales) || 0); },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, it = CTX.episodio.contenido.items[m.idx] || {}, el = this.el, js = CTX.episodio.jugadores || [], img = recursoUrl(it.imagen);
      if (m.idx !== this.idx) {
        this.idx = m.idx; el.querySelector('.cf-t b').textContent = it.texto || ''; el.querySelector('.cf-t small').textContent = it.pista || '';
        const I = el.querySelector('.cf-img'); I.style.backgroundImage = img ? `url('${img}')` : ''; I.classList.toggle('noimg', !img);
        el.querySelector('.cf-js').innerHTML = js.map((j, k) => `<div class="cf-j" data-j="${k}" style="border-color:${esc(j.color || CTX.tema.colores.neon)}"><span class="n" style="background:${esc(j.color || CTX.tema.colores.neon)}">${esc(j.nombre || '')}</span><span class="a"></span><span class="d"></span></div>`).join('');
      }
      const V = el.querySelector('.cf-v'), u = it.unidad ? `<span class="u">${esc(it.unidad)}</span>` : '';
      const pintaValor = v => { V.innerHTML = bigText(v === null ? '?' : this.num(v)) + (v === null ? '' : u); };
      const rev = ev.find(e => e.tipo === 'revelar');
      if (m.fase === 'revelado' && anim && rev) {
        tocar('revelar'); const d = 1800, t0 = performance.now(), hasta = Number(it.valor) || 0; let ult = -1;
        const paso = now => { const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3); pintaValor(Number((hasta * e).toFixed(Number(CTX.reglas.decimales) || 0))); const tk = Math.floor(k * 16); if (tk !== ult && k < 1) { ult = tk; tocar('contador', { k: tk % 6 }); } if (k < 1) requestAnimationFrame(paso); else this.resultado(m, it, true, ev); };
        requestAnimationFrame(paso);
      } else { pintaValor(m.fase === 'revelado' ? Number(it.valor) || 0 : null); this.resultado(m, it, false, ev); }
      $$('.cf-j', el).forEach(c => { const j = +c.dataset.j, a = m.apuestas[j]; c.querySelector('.a').innerHTML = a === undefined ? '<i>—</i>' : bigText(this.num(a)); c.classList.toggle('dicho', a !== undefined); });
      if (anim) ev.forEach(e => { if (e.tipo === 'apuesta') { tocar('apuesta'); const c = el.querySelector(`.cf-j[data-j="${e.j}"]`); if (c) { c.classList.remove('golpe'); reflow(c); c.classList.add('golpe'); } } if (e.tipo === 'cambio') tocar('cambio'); });
    },
    resultado(m, it, anim, ev) {
      const el = this.el, rev = m.fase === 'revelado', val = Number(it.valor) || 0;
      $$('.cf-j', el).forEach(c => { const j = +c.dataset.j, a = m.apuestas[j], gana = rev && m.ganadores.includes(j), pasa = rev && a !== undefined && CTX.reglas.modo !== 'cercano' && a > val;
        c.classList.toggle('gana', gana); c.classList.toggle('pasa', pasa);
        c.querySelector('.d').textContent = rev && a !== undefined ? (pasa ? TX('Se pasa') : a === val ? TX('¡Exacto!') : (a > val ? '+' : '−') + this.num(Math.abs(a - val))) : ''; });
      if (anim) { if (m.ganadores.length) { tocar(ev.some(e => e.tipo === 'exacto') ? 'exacto' : 'ganador'); confetti(); } else { tocar('nadie'); shake(); } }
    }
  };

  /* ---------- Verdadero o falso ---------- */
  RENDER.vf = {
    build(Z, reg, ctx) {
      this.Z = Z; const items = ctx.episodio.contenido.items || []; this.vacio = !items.length; this.idx = -1;
      if (this.vacio) { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${TX('Sin afirmaciones')}</span></div>`; return; }
      const div = curL === 'dividido', w = Math.min(1500, reg.w - (div ? 0 : 80)), x = reg.x + (reg.w - w) / 2, r = ctx.reglas;
      Z.innerHTML = `<div class="vf ent${div ? ' div' : ''}" style="left:${x}px;top:${reg.y}px;width:${w}px;height:${reg.h}px">
        <div class="vf-pr"><span class="vf-n"></span><div class="vf-ok"></div></div><div class="vf-af hex"><span></span></div>
        <div class="vf-bs"><div class="vf-b" data-v="v">✓ ${esc(r.textoV || 'VERDADERO')}</div><div class="vf-b" data-v="f">✗ ${esc(r.textoF || 'FALSO')}</div></div>
        <div class="vf-ex"></div><div class="vf-dots">${items.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div></div>`;
      this.el = Z.querySelector('.vf');
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, items = CTX.episodio.contenido.items, el = this.el, r = CTX.reglas;
      const pinta = () => {
        const it = items[m.idx] || {};
        el.querySelector('.vf-af span').textContent = m.fin ? (r.textoFin || '¡Ronda terminada!') : it.afirmacion || '';
        el.querySelector('.vf-af').classList.toggle('fin', !!m.fin);
        el.querySelector('.vf-n').textContent = m.fin ? '' : `${m.idx + 1} / ${items.length}`;
        $$('.vf-b', el).forEach(b => b.classList.remove('ok', 'mal', 'elegida'));
        const U = m.ultima && m.ultima.i === m.idx ? m.ultima : null;
        if (U) { const b = el.querySelector(`.vf-b[data-v="${U.resp}"]`); b.classList.add('elegida', U.ok ? 'ok' : 'mal'); }
        el.querySelector('.vf-ex').textContent = U && it.explicacion ? it.explicacion : '';
      };
      $$('.vf-dots i', el).forEach(d => { const i = +d.dataset.i; ponClase(d, ['', 'ok', 'mal', ''][m.res[i] || 0] + (i === m.idx && !m.fin ? ' act' : '')); });
      const ok = m.res.filter(x => x === 1).length; el.querySelector('.vf-ok').innerHTML = bigText(String(ok)) + `<small>${TX(ok === 1 ? 'acierto' : 'aciertos')}</small>`;
      const resp = anim && ev.find(e => e.tipo === 'acierto' || e.tipo === 'fallo');
      clearTimeout(this.t);
      if (resp && ev.some(e => e.tipo === 'cambio' || e.tipo === 'fin')) {
        const U = m.ultima, it = items[U.i] || {}, b = el.querySelector(`.vf-b[data-v="${U.resp}"]`);
        el.querySelector('.vf-af span').textContent = it.afirmacion || ''; el.querySelector('.vf-n').textContent = `${U.i + 1} / ${items.length}`;
        $$('.vf-b', el).forEach(x => x.classList.remove('ok', 'mal', 'elegida')); b.classList.add('elegida', U.ok ? 'ok' : 'mal'); el.querySelector('.vf-ex').textContent = it.explicacion || '';
        this.t = later(() => { el.querySelector('.vf-af').classList.add('cambia'); later(() => { pinta(); el.querySelector('.vf-af').classList.remove('cambia'); }, 260); }, it.explicacion ? 1900 : 1100);
      } else pinta();
      if (anim) ev.forEach(e => {
        if (e.tipo === 'acierto') { tocar('acierto'); const b = el.querySelector('.vf-b.elegida'); if (b) sparkle(el, b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight, 8); }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
        if (e.tipo === 'pasa') tocar('pasa');
        if (e.tipo === 'fin') later(() => { tocar('fin'); confetti(); }, 1200);
      });
    }
  };

  /* ---------- Parejas (memoria) ---------- */
  RENDER.parejas = {
    build(Z, reg, ctx, st) {
      this.Z = Z; const n = Math.min(12, (ctx.episodio.contenido.items || []).length); this.vacio = !n;
      if (this.vacio) { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${TX('Sin parejas')}</span></div>`; return; }
      const tot = 2 * n, cols = tot <= 16 ? 4 : tot <= 20 ? 5 : 6, filas = Math.ceil(tot / cols), gap = 18;
      const cw = Math.min(260, (reg.w - (cols - 1) * gap) / cols), ch = Math.min(cw * 0.78, (reg.h - 60 - (filas - 1) * gap) / filas), W = cols * cw + (cols - 1) * gap, x0 = reg.x + (reg.w - W) / 2;
      this.L = { cols, cw, ch, gap, x0, y0: reg.y };
      let h = '<div class="pj">';
      for (let p = 0; p < tot; p++) { const c = p % cols, f = Math.floor(p / cols);
        h += `<div class="pj-c ent" data-p="${p}" style="left:${x0 + c * (cw + gap)}px;top:${reg.y + f * (ch + gap)}px;width:${cw}px;height:${ch}px;--i:${p}"><div class="pj-in"><div class="pj-b"><b>${p + 1}</b></div><div class="pj-f"></div></div></div>`; }
      h += `<div class="pj-info" style="left:${reg.x}px;top:${reg.y + filas * (ch + gap) + 4}px;width:${reg.w}px"></div></div>`;
      Z.innerHTML = h; this.el = Z.querySelector('.pj'); this.orden = null;
    },
    cara(k) {
      const it = CTX.episodio.contenido.items[Math.floor(k / 2)] || {}, b = k % 2 === 1, txt = b ? (String(it.b || '').trim() || it.a) : it.a, img = !b && recursoUrl(it.imagen);
      return img ? `<div class="pj-im" style="background-image:url('${img}')"></div><span class="pj-cap">${esc(txt || '')}</span>` : `<span>${esc(txt || '')}</span>`;
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, el = this.el;
      // 3.16: en la vista pública las cartas cerradas llegan como −1; la cara que ya se vio se queda dibujada
      if (JSON.stringify(m.orden) !== this.orden) { this.orden = JSON.stringify(m.orden); $$('.pj-c', el).forEach(c => { const k = m.orden[+c.dataset.p]; if (k == null || k < 0 || c.dataset.k === String(k)) return; c.dataset.k = k; c.querySelector('.pj-f').innerHTML = this.cara(k); const sp = c.querySelector('.pj-f > span'); if (sp) { let f = Math.min(44, this.L.ch * .3); sp.style.fontSize = f + 'px'; } }); }
      $$('.pj-c', el).forEach(c => { const p = +c.dataset.p, it = Math.floor(m.orden[p] / 2), hecha = m.hechas.includes(it);
        c.classList.toggle('vuelta', hecha || m.abiertas.includes(p) || !!m.fin); c.classList.toggle('hecha', hecha); c.classList.remove('mal'); });
      const n = m.orden.length / 2; el.querySelector('.pj-info').innerHTML = m.fin ? `<span class="script" style="font-size:54px;color:var(--oro)">${esc(CTX.reglas.textoFin || '¡Todas las parejas!')}</span>` : `${m.hechas.length} / ${n} ${TX('parejas')} · ${m.intentos} ${TX('intentos')}`;
      if (anim) ev.forEach(e => {
        if (e.tipo === 'voltea') tocar('voltea');
        if (e.tipo === 'pareja') { later(() => { tocar('pareja'); e.p.forEach(p => { const c = el.querySelector(`.pj-c[data-p="${p}"]`); if (c) sparkle(el, c.offsetLeft, c.offsetTop, c.offsetWidth, c.offsetHeight, 6); }); }, 450); }
        if (e.tipo === 'noPareja') later(() => { tocar('noPareja'); e.p.forEach(p => { const c = el.querySelector(`.pj-c[data-p="${p}"]`); if (c) c.classList.add('mal'); }); }, 500);
        if (e.tipo === 'tapa') tocar('tapa');
        if (e.tipo === 'fin') later(() => { tocar('fin'); confetti(); }, 800);
      });
    }
  };


  /* ---------- Ordena ---------- */
  RENDER.ordena = {
    build(Z, reg, ctx) {
      this.Z = Z; this.reg = reg; this.r = -1; this.vacio = !(ctx.episodio.contenido.items || []).length;
      if (this.vacio) { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${TX('Sin tarjetas')}</span></div>`; return; }
      Z.innerHTML = '<div class="od"></div>'; this.el = Z.querySelector('.od');
    },
    rondas() { const items = CTX.episodio.contenido.items || [], g = [], pos = {}; items.forEach((it, i) => { const k = String(it.ronda || '').trim(); if (!(k in pos)) { pos[k] = g.length; g.push([]); } if (g[pos[k]].length < 8) g[pos[k]].push(i); }); return g; },
    construir(m) {
      const items = CTX.episodio.contenido.items, g = this.rondas()[m.r] || [], n = g.length, reg = this.reg, gap = 22;
      const cw = Math.min(300, (reg.w - (n - 1) * gap) / n), ch = Math.min(cw * 1.02, (reg.h - 150) / 2), W0 = n * cw + (n - 1) * gap, x0 = reg.x + (reg.w - W0) / 2;
      const yB = reg.y + 70, yH = yB + ch + 60;
      this.L = { cw, ch, gap, x0, yB, yH };
      const carta = (i, k) => { const it = items[i] || {}, img = recursoUrl(it.imagen); return `<div class="od-c ent" data-i="${i}" style="--i:${k};width:${cw}px;height:${ch}px">${img ? `<div class="od-im" style="background-image:url('${esc(img)}')"></div>` : ''}<div class="od-t${img ? '' : ' grande'}">${esc(it.texto || '')}</div><div class="od-d"></div></div>`; };
      let h = `<div class="od-en" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px">${esc(CTX.reglas.enunciado || '')}${this.rondas().length > 1 ? ` <small>${TX('Ronda')} ${m.r + 1}/${this.rondas().length}</small>` : ''}</div>`;
      for (let p = 0; p < n; p++) h += `<div class="od-h ent" style="--i:${p};left:${x0 + p * (cw + gap)}px;top:${yH}px;width:${cw}px;height:${ch}px"><b>${p + 1}</b></div>`;
      h += (m.baraja[m.r] || []).map((i, k) => carta(i, k)).join('');
      this.el.innerHTML = h; this.r = m.r;
      this.posBaraja = {}; (m.baraja[m.r] || []).forEach((i, k) => { this.posBaraja[i] = k; });
    },
    colocarCartas(m, anim) {
      const L = this.L; $$('.od-c', this.el).forEach(c => {
        const i = +c.dataset.i, sol = m.fase === 'solucion', g = this.rondas()[m.r] || [];
        let p = sol ? (m.sol || g).indexOf(i) : m.prop.indexOf(i), x, y; // m.sol: la solución, en la vista pública (3.16)
        if (p >= 0) { x = L.x0 + p * (L.cw + L.gap); y = L.yH; } else { const k = this.posBaraja[i]; x = L.x0 + k * (L.cw + L.gap); y = L.yB; }
        c.style.left = x + 'px'; c.style.top = y + 'px'; c.classList.toggle('puesta', p >= 0);
        const res = m.fase === 'comprobado' ? m.res[m.prop.indexOf(i)] : sol ? 1 : 0;
        c.classList.toggle('ok', res === 1); c.classList.toggle('mal', res === 2);
        c.querySelector('.od-d').textContent = (m.fase !== 'ordenando') ? ((CTX.episodio.contenido.items[i] || {}).dato || '') : '';
        c.classList.toggle('dato', m.fase !== 'ordenando');
      });
      $$('.od-h', this.el).forEach((h, p) => h.classList.toggle('llena', m.fase === 'solucion' || p < m.prop.length));
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod; if (m.r !== this.r || !this.el.firstChild) this.construir(m);
      const comp = anim && ev.some(e => e.tipo === 'compruebaOk' || e.tipo === 'compruebaMal');
      if (comp) {
        // Se comprueba hueco a hueco, de izquierda a derecha
        const prev = Object.assign({}, m, { fase: 'ordenando' }); this.colocarCartas(prev, false);
        m.prop.forEach((i, p) => later(() => { const c = this.el.querySelector(`.od-c[data-i="${i}"]`); if (!c) return; c.classList.add('dato', m.res[p] === 1 ? 'ok' : 'mal'); c.querySelector('.od-d').textContent = (CTX.episodio.contenido.items[i] || {}).dato || ''; tocar(m.res[p] === 1 ? 'compruebaOk' : 'compruebaMal', { k: p }); if (m.res[p] === 1) chispasEn(c, 5); }, 500 + p * 650));
        if (ev.some(e => e.tipo === 'perfecto')) later(() => { tocar('perfecto'); confetti(); bannerTexto(CTX.reglas.textoPerfecto || '¡Orden perfecto!'); }, 700 + m.prop.length * 650);
        else later(() => shake(), 600 + m.prop.length * 650);
        return;
      }
      this.colocarCartas(m, anim);
      if (anim) ev.forEach(e => { if (['coloca', 'quita', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'solucion') { tocar('solucion'); } });
    }
  };

  /* ---------- Escalera de premios ---------- */
  RENDER.escalera = {
    build(Z, reg, ctx) {
      this.Z = Z; this.reg = reg; this.nivel = -1; const items = ctx.episodio.contenido.items || []; this.vacio = !items.length;
      if (this.vacio) { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${TX('Sin preguntas')}</span></div>`; return; }
      const r = ctx.reglas, P = String(r.premios || '').split(/[,;\n]/).map(x => Number(String(x).replace(/[^\d.-]/g, ''))).filter(x => isFinite(x) && String(x) !== '');
      const n = Math.min(items.length, P.length || items.length), seg = String(r.seguros || '').split(/[,;\s]+/).map(Number);
      this.P = P; this.n = n; const div = curL === 'dividido', lw = div ? 300 : 360, qx = reg.x, qw = reg.w - lw - 40;
      const fmt = v => (r.prefijo || '') + fmtNum(v, 0) + (r.sufijo || '');
      this.fmt = fmt;
      const eh = Math.min(64, (reg.h - 70) / n);
      Z.innerHTML = `<div class="es">
        <div class="es-esc ent" style="left:${reg.x + reg.w - lw}px;top:${reg.y}px;width:${lw}px;height:${reg.h}px">
          <div class="es-com">${['c50', 'publico', 'llamada'].filter(k => r[{ c50: 'c50', publico: 'cPublico', llamada: 'cLlamada' }[k]] !== false).map(k => `<i data-c="${k}">${{ c50: '50%', publico: '👥', llamada: '☎' }[k]}</i>`).join('')}</div>
          ${Array.from({ length: n }, (_, k) => n - 1 - k).map(k => `<div class="es-n${seg.includes(k + 1) ? ' seg' : ''}" data-n="${k}" style="height:${eh}px"><span>${k + 1}</span><b>${esc(fmt(P[k] ?? 0))}</b></div>`).join('')}
        </div>
        <div class="pq es-q" style="left:${qx}px;top:${reg.y}px;width:${qw}px;height:${reg.h}px;justify-content:center"></div>
        <div class="es-fin"></div></div>`;
      this.el = Z.querySelector('.es'); this.q = Z.querySelector('.es-q');
    },
    pintarPregunta(i) {
      const q = CTX.episodio.contenido.items[i] || {}, dividido = curL === 'dividido', opts = ['a', 'b', 'c', 'd'].filter(k => (q[k] || '').trim());
      this.q.innerHTML = `<div class="num">${esc(TX('Por'))} ${esc(this.fmt(this.P[i] ?? 0))}</div><div class="hex preg oculto" style="font-size:${dividido ? 32 : 42}px">${esc(q.pregunta || '')}</div><div class="opts">` +
        opts.map(k => `<div class="hex opt oculto" data-k="${k}" style="font-size:${dividido ? 24 : 32}px"><b>${k.toUpperCase()}</b><span>${esc(q[k])}</span></div>`).join('') + '</div>';
      this.nivel = i;
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, q = CTX.episodio.contenido.items[m.nivel] || {};
      if (m.nivel !== this.nivel) this.pintarPregunta(m.nivel);
      const vis = m.fase !== 'oculta';
      $$('.preg', this.q).forEach(e => e.classList.toggle('oculto', !vis));
      $$('.opt', this.q).forEach((o, j) => {
        const k = o.dataset.k; if (vis && o.classList.contains('oculto') && anim) later(() => o.classList.remove('oculto'), 300 + j * 180); else o.classList.toggle('oculto', !vis);
        o.classList.toggle('quitada', m.quitadas.includes(k)); o.classList.toggle('elegida', m.elegida === k && m.fase === 'elegida');
        o.classList.toggle('ok', ['acertada', 'fallada'].includes(m.fase) && k === q.correcta); o.classList.toggle('mal', m.fase === 'fallada' && k === m.elegida);
      });
      $$('.es-n', this.el).forEach(e => { const k = +e.dataset.n; e.classList.toggle('act', k === m.nivel && !m.fin); e.classList.toggle('hecho', k < m.nivel || (k === m.nivel && m.fase === 'acertada')); });
      $$('.es-com i', this.el).forEach(i => i.classList.toggle('usado', m.usados.includes(i.dataset.c)));
      const F = this.el.querySelector('.es-fin');
      F.classList.toggle('on', !!m.fin);
      if (m.fin) F.innerHTML = `<div><small>${esc(TX(m.fin === 'gana' ? '¡Escalera completa!' : m.fin === 'planta' ? 'Se planta con' : 'Se lleva'))}</small>${bigText(this.fmt(m.ganado))}</div>`;
      if (anim) ev.forEach(e => {
        if (['pregunta', 'elegida', 'cambio', 'planta'].includes(e.tipo)) tocar(e.tipo);
        if (e.tipo === 'comodin') { tocar('comodin'); chispasEn(this.el.querySelector(`.es-com i[data-c="${e.k}"]`), 8); }
        if (e.tipo === 'correcta') { tocar('correcta'); chispasEn(this.q.querySelector(`.opt[data-k="${e.k}"]`), 10); }
        if (e.tipo === 'sube') later(() => tocar('sube'), 700);
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
        if (e.tipo === 'gana') later(() => { tocar('gana'); confetti(); }, 900);
      });
      suspense(anim && m.fase === 'elegida'); if (m.fase !== 'elegida') suspense(false);
    }
  };

  /* ---------- Ahorcado ---------- */
  RENDER.ahorcado = {
    // Trazos del dibujo (se ven en orden según los fallos)
    TRAZOS: ['M20 190 H120', 'M50 190 V20', 'M50 20 H130', 'M130 20 V45', 'circle', 'M130 85 V135', 'M130 98 L108 120 M130 98 L152 120', 'M130 135 L110 168 M130 135 L150 168', 'M50 55 L85 20', 'M20 190 L50 160', 'M80 190 L50 160', 'M100 30 L120 30'],
    build(Z, reg, ctx) {
      this.Z = Z; this.reg = reg; this.idx = -1; this.vacio = !(ctx.episodio.contenido.items || []).length;
      if (this.vacio) { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${TX('Sin palabras')}</span></div>`; return; }
      const max = Math.max(1, Math.min(12, Number(ctx.reglas.fallos) || 7)), dw = Math.min(520, reg.h * .95), c = CTX.tema.colores;
      // Con menos de 12 fallos se reparten los trazos importantes (horca, cabeza, cuerpo, brazos, piernas)
      const orden = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], prior = [4, 5, 6, 7, 3, 2, 1, 0, 8, 9, 10, 11].slice(0, max).sort((a, b) => a - b);
      this.usar = prior;
      const svg = this.usar.map((t, k) => this.TRAZOS[t] === 'circle' ? `<circle class="tz" data-k="${k}" cx="130" cy="65" r="20" pathLength="1"/>` : `<path class="tz" data-k="${k}" d="${this.TRAZOS[t]}" pathLength="1"/>`).join('');
      Z.innerHTML = `<div class="ah">
        <svg class="ah-d ent" viewBox="0 0 170 200" style="left:${reg.x}px;top:${reg.y + (reg.h - dw) / 2}px;width:${dw * .85}px;height:${dw}px;--n:${c.neon}">${svg}</svg>
        <div class="ah-z" style="left:${reg.x + dw * .85 + 40}px;top:${reg.y}px;width:${reg.w - dw * .85 - 40}px;height:${reg.h}px">
          <div class="ah-cat"></div><div class="ah-p"></div><div class="ah-pi"></div><div class="ah-us"></div><div class="ah-f"></div></div></div>`;
      this.el = Z.querySelector('.ah'); void orden;
    },
    pintarPalabra(i) {
      const it = CTX.episodio.contenido.items[i] || {}, txt = String(it.palabra || ''), z = this.el.querySelector('.ah-z');
      const pal = txt.split(/\s+/).filter(Boolean), largo = Math.max(...pal.map(p => p.length), 1), anchoZ = z.offsetWidth || 1000;
      const t = Math.max(44, Math.min(96, (anchoZ - 40) / Math.min(largo + 0.5, 14) - 10));
      this.el.querySelector('.ah-p').innerHTML = pal.map(p => `<span class="ah-w">${[...p].map(ch => ch === OC || /[\p{L}\p{N}]/u.test(ch) ? `<i data-l="${ch === OC ? '' : esc(normL(ch))}" style="width:${t}px;height:${t * 1.25}px;font-size:${t * .78}px"><b>${esc(ch.toUpperCase())}</b></i>` : `<em style="font-size:${t * .78}px">${esc(ch)}</em>`).join('')}</span>`).join('');
      this.el.querySelector('.ah-cat').textContent = it.categoria || '';
      this.el.querySelector('.ah-pi').textContent = CTX.reglas.mostrarPista !== false ? (it.pista || '') : '';
      this.idx = i;
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod; if (m.idx !== this.idx) this.pintarPalabra(m.idx);
      sincronizarLetras($$('.ah-p i', this.el), [...String((CTX.episodio.contenido.items[m.idx] || {}).palabra || '')].filter(ch => ch === OC || /[\p{L}\p{N}]/u.test(ch)), (x, ch) => {
        const l = ch === OC ? '' : normL(ch); if (x.dataset.l !== l) { x.dataset.l = l; x.querySelector('b').textContent = ch.toUpperCase(); } });
      const fin = m.fase !== 'jugando';
      $$('.ah-p i', this.el).forEach((x, k) => { const on = fin || m.usadas.includes(x.dataset.l); if (on && !x.classList.contains('on') && anim) later(() => x.classList.add('on'), (k % 8) * 70); else x.classList.toggle('on', on); x.classList.toggle('perdida', m.fase === 'perdido' && !m.usadas.includes(x.dataset.l)); });
      $$('.tz', this.el).forEach(t => t.classList.toggle('on', +t.dataset.k < m.fallos));
      this.el.querySelector('.ah-d').classList.toggle('perdido', m.fase === 'perdido');
      const mal = m.usadas.filter(l => !$$(`.ah-p i[data-l="${l}"]`, this.el).length);
      this.el.querySelector('.ah-us').innerHTML = mal.map(l => `<s>${esc(l)}</s>`).join('');
      const F = this.el.querySelector('.ah-f'); F.innerHTML = m.fase === 'resuelto' ? `<span class="script" style="font-size:64px">${esc(TX('¡Resuelto!'))}</span>` : m.fase === 'perdido' ? `<span class="script" style="font-size:56px;--neon:${esc(CTX.tema.colores.fallo)}">${esc(TX('¡Se acabó!'))}</span>` : '';
      if (anim) ev.forEach(e => {
        if (e.tipo === 'acierto') { tocar('acierto'); later(() => $$(`.ah-p i[data-l="${e.l}"]`, this.el).forEach(x => chispasEn(x, 3)), 200); }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); }
        if (e.tipo === 'resuelto') { tocar('resuelto'); confetti(); }
        if (e.tipo === 'perdido') later(() => tocar('perdido'), 400);
        if (e.tipo === 'cambio') tocar('cambio');
      });
    }
  };

  /* ---------- Duelo cara a cara ---------- */
  RENDER.duelo = {
    build(Z, reg, ctx) {
      this.Z = Z; this.reg = reg; this.vacio = !(ctx.episodio.contenido.items || []).length || (ctx.episodio.jugadores || []).length < 2;
      if (this.vacio) { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${TX('Hacen falta dos jugadores y preguntas')}</span></div>`; return; }
      const div = curL === 'dividido', cw = div ? 330 : 420;
      Z.innerHTML = `<div class="du">${[0, 1].map(k => `<div class="du-r ent" data-k="${k}" style="--i:${k};left:${k ? reg.x + reg.w - cw : reg.x}px;top:${reg.y + 20}px;width:${cw}px;height:${reg.h - 40}px"><div class="du-n"></div><div class="du-t"></div><div class="du-bar"><i></i></div></div>`).join('')}
        <div class="du-q" style="left:${reg.x + cw + 40}px;top:${reg.y}px;width:${reg.w - 2 * cw - 80}px;height:${reg.h}px"><div class="du-img"></div><div class="hex du-p"><span></span></div><div class="du-res"></div></div></div>`;
      this.el = Z.querySelector('.du'); this.idx = -1; this.ult = '';
    },
    apply(st, ev, anim) {
      if (this.vacio) return;
      const m = st.mod, js = CTX.episodio.jugadores, items = CTX.episodio.contenido.items, tot = Math.max(5, Number(CTX.reglas.segundos) || 45);
      $$('.du-r', this.el).forEach(r => { const k = +r.dataset.k, j = js[m.js[k]] || {}; r.style.setProperty('--c', j.color || CTX.tema.colores.neon); r.querySelector('.du-n').textContent = j.nombre || ''; r.classList.toggle('act', k === m.turno && m.perdedor < 0); r.classList.toggle('pierde', m.perdedor === k); r.classList.toggle('gana', m.perdedor >= 0 && m.perdedor !== k); });
      const P = this.el.querySelector('.du-p'), it = items[m.idx] || {}, img = recursoUrl(it.imagen);
      const pintaQ = () => { P.querySelector('span').textContent = m.perdedor >= 0 ? `${TX('¡Gana')} ${(js[m.js[1 - m.perdedor]] || {}).nombre || ''}!` : (m.empezado ? it.pregunta || '' : TX('¿Preparados?')); const I = this.el.querySelector('.du-img'); I.style.backgroundImage = img && m.empezado && m.perdedor < 0 ? `url('${img}')` : ''; I.classList.toggle('on', !!(img && m.empezado && m.perdedor < 0)); };
      const U = m.ultima, R = this.el.querySelector('.du-res');
      const resp = anim && U && ev.some(e => e.tipo === 'acierto' || e.tipo === 'pasa');
      if (resp && CTX.reglas.mostrarRespuesta !== false) { R.innerHTML = `<b class="${U.ok ? 'ok' : 'mal'}">${U.ok ? '✓' : '→'} ${esc((items[U.i] || {}).respuesta || '')}</b>`; R.classList.remove('on'); reflow(R); R.classList.add('on'); }
      if (m.idx !== this.idx || ev.some(e => e.tipo === 'pierde' || e.tipo === 'empieza')) { this.idx = m.idx; P.classList.add('cambia'); later(() => { pintaQ(); P.classList.remove('cambia'); }, anim ? 160 : 0); } else pintaQ();
      cancelAnimationFrame(this.raf);
      const pinta = () => {
        $$('.du-r', this.el).forEach(r => { const k = +r.dataset.k, rest = m.corriendo && k === m.turno ? Math.max(0, (m.finEn - CON.ahora()) / 1000) : m.t[k];
          const txt = rest >= 10 ? String(Math.ceil(rest)) : rest > 0 ? rest.toFixed(1) : '0'; const T = r.querySelector('.du-t'); if (T.dataset.t !== txt) { T.innerHTML = bigText(txt); T.dataset.t = txt; }
          r.querySelector('.du-bar i').style.width = (100 * Math.min(1, rest / tot)) + '%'; r.classList.toggle('alerta', m.corriendo && k === m.turno && rest <= 5 && rest > 0); });
        if (m.corriendo) this.raf = requestAnimationFrame(pinta);
      };
      pinta();
      if (anim) ev.forEach(e => {
        if (['empieza', 'pasa', 'pausa', 'cambio'].includes(e.tipo)) tocar(e.tipo);
        if (e.tipo === 'acierto') { tocar('acierto'); chispasEn(this.el.querySelector(`.du-r[data-k="${e.j}"] .du-t`), 8); }
        if (e.tipo === 'ultimos') { for (let k = 0; k < 5; k++) later(() => { if (st.mod.corriendo) tocar('ultimos', { k }); }, k * 1000); }
        if (e.tipo === 'pierde') { tocar('pierde'); shake(); later(confetti, 600); }
      });
    }
  };

  /* ---------------- clasificación animada ---------------- */
  // Filas colocadas por puesto; al cambiar los puntos se recolocan deslizando (como en las galas de TV)
  let clasEl = null, clasSig = '';
  function filasClasificacion(st) {
    const js = CTX.episodio.jugadores || [], pts = st.marcador.puntos || [];
    let filas = js.map((j, i) => ({ k: 'j' + i, nombre: j.nombre || TX('Jugador ' + (i + 1)), color: j.color || CTX.tema.colores.neon, puntos: Number(pts[i]) || 0, sigue: true }));
    if (st.clasificacion.modo === 'programa' && CTX.programa) {
      filas = CTX.programa.jugadores.map((j, i) => { const vivo = filas.find(f => f.nombre === j.nombre); return { k: 'p' + i, nombre: j.nombre, color: j.color || CTX.tema.colores.neon, puntos: vivo ? Math.max(vivo.puntos, Number(j.puntos) || 0) : Number(j.puntos) || 0, sigue: j.sigue }; });
    }
    return filas.sort((a, b) => b.puntos - a.puntos || (b.sigue - a.sigue));
  }
  function actualizarClasificacion(st, anim) {
    if (!clasEl) return; const C = st.clasificacion || {}; const ver = !!C.visible && (CTX.episodio.jugadores || []).length > 0;
    clasEl.classList.toggle('on', ver); if (!ver) { clasSig = ''; return; }
    const filas = filasClasificacion(st), alto = Math.min(110, Math.floor(700 / Math.max(1, filas.length))), max = Math.max(1, ...filas.map(f => f.puntos));
    const sig = C.modo + '|' + filas.map(f => f.k).sort().join(',');
    if (sig !== clasSig) {
      clasSig = sig;
      clasEl.innerHTML = `<div class="cl-t">${bigText(TX(C.modo === 'programa' ? 'Clasificación del programa' : 'Clasificación'))}</div><div class="cl-l" style="height:${filas.length * alto}px"></div>`;
      const lista = clasEl.querySelector('.cl-l');
      filas.slice().reverse().forEach((f, k) => { // de último a primero, como en las galas
        const el = document.createElement('div'); el.className = 'cl-f'; el.dataset.k = f.k; el.style.height = (alto - 12) + 'px'; el.style.setProperty('--c', f.color); el.style.animationDelay = (anim ? k * 0.22 : 0) + 's';
        el.innerHTML = `<b class="cl-p"></b><span class="cl-n">${esc(f.nombre)}</span><span class="cl-b"><i></i></span><span class="cl-v"></span>`;
        lista.appendChild(el);
      });
      if (anim) { tocar('presentar'); fx(() => { sparkle(world, 560, 160, 800, 140, 14); }, filas.length * 220 + 300); }
    }
    filas.forEach((f, pos) => {
      const el = clasEl.querySelector(`[data-k="${f.k}"]`); if (!el) return;
      el.style.top = (pos * alto) + 'px'; el.classList.toggle('lider', pos === 0 && f.puntos > 0); el.classList.toggle('fuera', !f.sigue);
      el.querySelector('.cl-p').textContent = pos + 1; el.querySelector('.cl-b i').style.width = Math.max(2, 100 * f.puntos / max) + '%';
      const v = el.querySelector('.cl-v'); if (v.dataset.v !== String(f.puntos)) { v.dataset.v = f.puntos; v.innerHTML = bigText(String(Math.round(f.puntos * 100) / 100)); }
    });
  }

  /* ---------------- cuenta atrás para responder tras pulsar ---------------- */
  let respEl = null, respRaf = 0;
  function actualizarRespuesta(st) {
    const P = st.pulsador || {}; cancelAnimationFrame(respRaf);
    if (!(P.limite > 0 && P.ganador >= 0)) { if (respEl) respEl.classList.remove('on'); return; }
    if (!respEl) { respEl = document.createElement('div'); respEl.className = 'resp-cd'; world.appendChild(respEl); }
    const jg = (CTX.episodio.jugadores || [])[P.ganador] || {}, tot = Math.max(1, Number(((CTX.plantilla || {}).escena || {}).tiempoRespuesta) || 5);
    respEl.style.setProperty('--c', jg.color || CTX.tema.colores.neon); respEl.classList.add('on');
    let ult = -1;
    const pinta = () => { const r = Math.max(0, (P.limite - CON.ahora()) / 1000), s = Math.ceil(r);
      if (s !== ult) { ult = s; respEl.innerHTML = `<span>${esc(jg.nombre || '')}</span>${bigText(String(s))}<i style="width:${100 * r / tot}%"></i>`; if (s <= 3 && s > 0) tocar('tiempoAviso'); }
      const i = respEl.querySelector('i'); if (i) i.style.width = (100 * r / tot) + '%';
      if (r > 0) respRaf = requestAnimationFrame(pinta); else respEl.classList.remove('on'); };
    pinta();
  }

  /* ---------------- torneo: cuadro de eliminatorias y podio ---------------- */
  let cuadroEl = null, podioEl = null, cuadroSig = '', podioSig = '';
  function actualizarTorneo(st, anim) {
    if (!cuadroEl) return; const T = st.torneo || {}, PR = CTX.programa;
    const verC = !!T.cuadro && PR && PR.tipo === 'eliminatorias' && PR.cuadro;
    cuadroEl.classList.toggle('on', !!verC);
    if (verC) {
      const sig = JSON.stringify([PR.cuadro, PR.actual]);
      if (sig !== cuadroSig) {
        const R = PR.cuadro, nR = R.length, js = PR.jugadores, alto = 760, ancho = 1760, cw = Math.min(360, (ancho - (nR - 1) * 60) / nR);
        const nom = i => i >= 0 ? esc((js[i] || {}).nombre || '') : i === -1 ? '—' : '?', col = i => i >= 0 ? esc((js[i] || {}).color || CTX.tema.colores.neon) : 'transparent';
        const tituloR = k => { const q = nR - k; return TX(q === 1 ? 'Final' : q === 2 ? 'Semifinales' : q === 3 ? 'Cuartos' : q === 4 ? 'Octavos' : 'Ronda ' + (k + 1)); };
        let h = `<div class="cu-t">${bigText(TX('Cuadro del torneo'))}</div><div class="cu" style="width:${ancho}px;height:${alto}px">`;
        R.forEach((ronda, k) => {
          const x = k * (cw + (ancho - nR * cw) / Math.max(1, nR - 1)), hueco = alto / ronda.length;
          h += `<div class="cu-r" style="left:${x}px;width:${cw}px">${tituloR(k)}</div>`;
          ronda.forEach((M, m) => {
            const y = hueco * m + hueco / 2 - 58, act = PR.actual && PR.actual.r === k && PR.actual.m === m;
            const fila = (i, lado) => `<div class="cu-j${M.g >= 0 && M.g === i ? ' gana' : M.g >= 0 && i >= 0 ? ' fuera' : ''}" style="--c:${col(i)}"><i></i><span>${nom(i)}</span>${M.puntos && i >= 0 ? `<b>${M.puntos[lado]}</b>` : ''}</div>`;
            if (M.a === -1 && M.b === -1) return;
            h += `<div class="cu-m${act ? ' act' : ''} ent" style="--i:${k * 4 + m};left:${x}px;top:${y}px;width:${cw}px">${fila(M.a, 0)}${fila(M.b, 1)}</div>`;
            if (k < nR - 1) { const yn = (alto / R[k + 1].length) * Math.floor(m / 2) + alto / R[k + 1].length / 2, x2 = x + cw, xm = x2 + ((ancho - nR * cw) / Math.max(1, nR - 1)) / 2; h += `<svg class="cu-l" style="left:${x2}px;top:0;width:${xm - x2 + 2}px;height:${alto}px"><path d="M0 ${y + 58} H${xm - x2} V${yn}"/></svg>`; }
          });
        });
        if (PR.campeon >= 0) h += `<div class="cu-c" style="left:${ancho - cw}px;top:${alto / 2 + 80}px;width:${cw}px"><span>🏆 ${esc(TX('Campeón'))}</span>${bigText(nom(PR.campeon))}</div>`;
        cuadroEl.innerHTML = h + '</div>';
        if (anim && !cuadroSig) tocar('presentar');
        cuadroSig = sig;
      }
    } else cuadroSig = '';
    // Podio: campeón y finalistas (eliminatorias) o los tres primeros (programa o ronda)
    const verP = !!T.podio; podioEl.classList.toggle('on', verP);
    if (verP) {
      let tres = [];
      if (PR && PR.tipo === 'eliminatorias' && PR.cuadro) { const F = PR.cuadro[PR.cuadro.length - 1][0], S = PR.cuadro[PR.cuadro.length - 2] || []; const g = F.g, seg = F.g >= 0 ? (F.a === g ? F.b : F.a) : -1, ter = S.map(M => M.g >= 0 ? (M.a === M.g ? M.b : M.a) : -1).filter(i => i >= 0)[0]; tres = [g, seg, ter === undefined ? -1 : ter].map(i => i >= 0 ? PR.jugadores[i] : null); }
      else { const L = PR ? PR.jugadores.map(j => ({ nombre: j.nombre, color: j.color, puntos: j.puntos })) : (CTX.episodio.jugadores || []).map((j, i) => ({ nombre: j.nombre, color: j.color, puntos: st.marcador.puntos[i] || 0 })); if (PR) { const vivos = CTX.episodio.jugadores || []; L.forEach(f => { const k = vivos.findIndex(v => v.nombre === f.nombre); if (k >= 0) f.puntos = Math.max(f.puntos, st.marcador.puntos[k] || 0); }); } tres = L.sort((a, b) => b.puntos - a.puntos).slice(0, 3); }
      const sig = JSON.stringify(tres);
      if (sig !== podioSig) {
        podioSig = sig; const orden = [1, 0, 2], altPos = { 1: 420, 2: 300, 3: 220 };
        // 3.17 (PL-023): con puntos, el puesto es 1 + cuántos tienen más; un empate comparte puesto y altura
        const porPuntos = !(PR && PR.tipo === 'eliminatorias'), pos = k => !porPuntos || !tres[k] || tres[k].puntos === undefined ? k + 1 : 1 + tres.filter(x => x && x.puntos > tres[k].puntos).length;
        podioEl.innerHTML = `<div class="po">${orden.map(k => { const j = tres[k], ps = pos(k); return j ? `<div class="po-c${ps !== k + 1 ? ' empate' : ''}" style="--c:${esc(j.color || CTX.tema.colores.neon)};--d:${(2 - k) * 0.7}s"><div class="po-n">${esc(j.nombre || '')}${j.puntos !== undefined ? `<small>${esc(String(j.puntos))}</small>` : ''}</div><div class="po-b" style="height:${altPos[ps] || 220}px">${bigText(String(ps))}</div></div>` : '<div class="po-c vacio"></div>'; }).join('')}</div>`;
        if (anim) { fx(() => tocar('presentar'), 100); fx(() => { snd.tocar('synth:fanfarria'); confetti(); }, 2300); }
      }
    } else podioSig = '';
  }

  /* ---------------- piezas propias (texto, imagen, QR, reloj, chat) ---------------- */
  // Las cámaras valen en todas las ediciones; el resto de piezas propias son Pro
  const piezasDef = () => { const L = (CTX && ((CTX.plantilla || {}).escena || {}).piezas) || []; return CTX && CTX.licencia && CTX.licencia.piezas ? L : L.filter(p => p.tipo === 'camara'); };
  let camStreams = [], camTimers = [];
  // Estilo de una cámara: forma (máscara, como las de OBS o StreamYard), marco, grosor, placa del nombre y cómo se resalta al pulsar
  const FORMAS = { rect: 'inset(0)', redondeada: 'inset(0 round 26px)', pastilla: 'inset(0 round 999px)', circulo: 'circle(closest-side)', hexagono: 'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)', rombo: 'polygon(50% 0,100% 50%,50% 100%,0 50%)', inclinada: 'polygon(7% 0,100% 0,93% 100%,0 100%)' };
  function estiloCam(pz) {
    const forma = FORMAS[pz.forma] ? pz.forma : 'redondeada', marco = pz.marco === false ? 'ninguno' : pz.marco === true || !pz.marco ? 'neon' : pz.marco;
    const placa = pz.placa === false ? 'ninguna' : pz.placa === true || !pz.placa ? 'barra' : pz.placa, g = marco === 'ninguno' || marco === 'esquinas' ? 0 : Math.max(1, Number(pz.grosor) || 6);
    const w = Number(pz.ancho) || 480, h = Number(pz.alto) || Math.round(w * 9 / 16);
    const clipv = forma === 'redondeada' ? `inset(0 round ${Math.max(4, 26 - g)}px)` : FORMAS[forma];
    return { forma, marco: marco === 'esquinas' && !['rect', 'redondeada'].includes(forma) ? 'solido' : marco, placa, resalte: pz.resalte || 'piloto', g, w, h, clip: FORMAS[forma], clipv };
  }
  function pararCamaras() { camStreams.forEach(s => s.getTracks().forEach(t => t.stop())); camStreams = []; camTimers.forEach(clearInterval); camTimers = []; }
  // Fuente de una cámara: «hueco» (transparente: la imagen la pone vMix u OBS debajo), «dispositivo» (webcam o capturadora de este ordenador) o «url» (vídeo, MJPEG o foto que se refresca)
  async function iniciarCamara(pz, caja) {
    const f = pz.fuente || 'hueco';
    if (f === 'url' && pz.url) {
      const u = String(pz.url).trim();
      if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(u)) caja.innerHTML = `<video src="${esc(u)}" autoplay muted loop playsinline></video>`;
      else { caja.innerHTML = `<img src="${esc(u)}" alt="">`; const seg = Number(pz.refresco) || 0; if (seg > 0) { const im = caja.querySelector('img'); camTimers.push(setInterval(() => { im.src = u + (u.includes('?') ? '&' : '?') + '_t=' + Date.now(); }, seg * 1000)); } }
    } else if (f === 'dispositivo') {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { caja.innerHTML = `<div class="cam-aviso">${esc(TX('Este navegador no deja usar cámaras'))}</div>`; return; }
      try {
        let st = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        const want = String(pz.dispositivo || '').trim().toLowerCase();
        if (want) { const dev = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'videoinput' && d.label.toLowerCase().includes(want));
          if (dev && st.getVideoTracks()[0].getSettings().deviceId !== dev.deviceId) { st.getTracks().forEach(t => t.stop()); st = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: dev.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); } }
        camStreams.push(st); const v = document.createElement('video'); v.autoplay = v.muted = v.playsInline = true; v.srcObject = st; caja.innerHTML = ''; caja.appendChild(v);
      } catch (e) { caja.innerHTML = `<div class="cam-aviso">${esc(TX('No se pudo abrir la cámara'))}: ${esc(e.message || e.name)}</div>`; }
    } else { caja.classList.add('hueco'); if (EDITAR || PREVIEW || DEMO) caja.innerHTML = `<div class="cam-aviso hueco-m">${esc(TX('Hueco para la cámara'))}<small>${esc(TX('La imagen la pone vMix u OBS debajo (salida «capa»)'))}</small></div>`; }
  }
  let piezaEls = {}, chatLista = [], relojT = null;
  function textoPieza(t, st) {
    const js = CTX.episodio.jugadores || [], pts = (st && st.marcador.puntos) || [], mx = pts.length ? Math.max(...pts) : 0, i = mx > 0 && pts.filter(x => x === mx).length === 1 ? pts.indexOf(mx) : -1; // líder solo si va solo en cabeza
    return String(t || '').replace(/\{(\w+)\}/g, (m, k) => ({ episodio: CTX.episodio.nombre, proyecto: CTX.proyecto.nombre, lider: i >= 0 && js[i] ? js[i].nombre : '', puntos_lider: i >= 0 ? pts[i] : '', votos: st ? st.votacion.total : 0,
      hora: new Date().toTimeString().slice(0, 5), web: ((CTX.enlaces || {}).votar || '').replace(/^https?:\/\//, '') }[k] ?? m));
  }
  function construirPiezas() {
    piezaEls = {}; clearInterval(relojT); pararCamaras();
    piezasDef().forEach(pz => {
      const el = document.createElement('div'); el.className = 'pieza pz-' + (pz.tipo || 'texto'); el.dataset.id = pz.id;
      Object.assign(el.style, { left: (Number(pz.x) || 0) + 'px', top: (Number(pz.y) || 0) + 'px', fontSize: (Number(pz.tam) || 48) + 'px' });
      el.style.setProperty('--c', pz.color || CTX.tema.colores.texto); el.style.setProperty('--f', pz.fondo || 'transparent');
      if (pz.ancho) el.style.width = Number(pz.ancho) + 'px';
      if (pz.tipo === 'imagen') el.innerHTML = recursoUrl(pz.imagen) ? `<img src="${recursoUrl(pz.imagen)}" style="width:${Number(pz.ancho) || 400}px">` : `<div class="pz-vacia">${esc(TX('Imagen'))}</div>`;
      else if (pz.tipo === 'qr') { const url = pz.texto || (CTX.enlaces || {}).votar || ''; el.innerHTML = `<img src="/api/qr?texto=${encodeURIComponent(url)}" style="width:${Number(pz.ancho) || 220}px;background:#fff;padding:10px;border-radius:14px">${pz.pie ? `<div class="pz-pie">${esc(textoPieza(pz.pie))}</div>` : ''}`; }
      else if (pz.tipo === 'chat') el.innerHTML = '<div class="pz-chat"></div>';
      else if (pz.tipo === 'camara') {
        const E = estiloCam(pz);
        el.innerHTML = `<div class="cam f-${E.forma} m-${E.marco} t-${E.placa} r-${E.resalte}${pz.espejo ? ' espejo' : ''}${(pz.fuente || 'hueco') === 'hueco' ? ' hueco' : ''}" style="width:${E.w}px;height:${E.h}px;--g:${E.g}px;--clip:${E.clip};--clipv:${E.clipv}">
          <div class="cam-fr"><div class="cam-sh"></div></div><div class="cam-v"></div>${E.marco === 'esquinas' ? '<i class="cq a"></i><i class="cq b"></i><i class="cq c"></i><i class="cq d"></i>' : ''}
          ${E.placa === 'ninguna' ? '' : `<div class="cam-p"><b></b>${E.placa === 'podio' ? '<span class="pts"></span>' : '<span></span>'}</div>`}${E.resalte === 'ninguno' ? '' : `<i class="cam-on">${esc(TX('EN DIRECTO'))}</i>`}</div>`;
        iniciarCamara(pz, el.querySelector('.cam-v'));
      }
      else el.innerHTML = '<span class="pz-t"></span>';
      world.appendChild(el); piezaEls[pz.id] = el; envolver(el, 'pz:' + pz.id);
    });
    if (piezasDef().some(p => p.tipo === 'reloj' || /\{hora\}/.test(p.texto || ''))) relojT = setInterval(() => ST && actualizarPiezas(ST), 1000);
    pintarChat();
  }
  function actualizarPiezas(st) {
    piezasDef().forEach(pz => {
      const el = piezaEls[pz.id]; if (!el) return;
      const vis = st.piezas && pz.id in st.piezas ? !!st.piezas[pz.id] : pz.visible !== false;
      el.classList.toggle('oculto-x', !vis && !EDITAR);
      if (pz.tipo === 'camara') {
        const js = CTX.episodio.jugadores || [], j = pz.jugador === 'turno' ? st.marcador.turno : pz.jugador === '' || pz.jugador === undefined ? -1 : Number(pz.jugador), jg = js[j];
        const cam = el.querySelector('.cam'); if (!cam) return;
        if (jg) cam.style.setProperty('--cc', jg.color || CTX.tema.colores.neon); else cam.style.removeProperty('--cc');
        const pl = cam.querySelector('.cam-p'); if (pl) { pl.querySelector('b').textContent = jg ? jg.nombre || '' : (pz.nombre || ''); pl.querySelector('span').textContent = jg && (st.marcador.visible !== false || cam.classList.contains('t-podio')) && (st.marcador.puntos || []).length ? st.marcador.puntos[j] : ''; pl.style.display = jg || pz.nombre ? '' : 'none'; }
        cam.classList.toggle('activa', !!jg && (st.pulsador.ganador === j || (pz.jugador !== 'turno' && st.marcador.turno === j && js.length > 1)));
        cam.classList.toggle('apagada', !!jg && pz.soloTurno === true && st.marcador.turno !== j && st.pulsador.ganador !== j);
        return;
      }
      const t = el.querySelector('.pz-t'); if (t) { const txt = pz.tipo === 'reloj' ? new Date().toTimeString().slice(0, pz.segundos ? 8 : 5) : textoPieza(pz.texto, st); if (t.dataset.t !== txt) { t.dataset.t = txt; t.textContent = txt; } }
    });
  }
  function pintarChat() {
    const n = Math.max(1, Math.min(12, 6));
    $$('.pz-chat', world).forEach(c => { c.innerHTML = chatLista.slice(-n).map(m => `<div class="pz-m${m.voto >= 0 ? ' voto' : ''}${m.acierta ? ' acierta' : ''}"><b style="color:${esc(m.color || CTX.tema.colores.oro)}">${esc(m.nombre)}</b> ${esc(m.texto)}</div>`).join(''); });
  }

  /* ---------------- el chat juega: acierto del chat, ranking del chat y avisos de Twitch ---------------- */
  let rankEl = null, rankSig = '', ganaEl = null, alertaEl = null;
  const ALERTAS = { canje: 'Canje de la tienda', seguidor: 'Nuevo seguidor', recompensa: 'Puntos de canal', bits: 'Bits', sub: 'Nueva suscripción', regalo: 'Suscripciones regaladas', raid: 'Raid', texto: '' };
  function lanzarCartel(el, html, color, ms) {
    el.style.setProperty('--c', color || CTX.tema.colores.oro); el.innerHTML = html;
    el.classList.remove('on'); reflow(el); el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), ms);
  }
  function actualizarChatJuego(st, ev, anim) {
    const C = st.chat || {};
    if (rankEl) {
      const ver = !!C.ranking; rankEl.classList.toggle('on', ver);
      if (!ver) rankSig = '';
      else {
        const top = (C.top || []).slice(0, 10), sig = JSON.stringify(top);
        if (sig !== rankSig) {
          const nuevo = !rankSig; rankSig = sig; const alto = Math.min(78, Math.floor(760 / Math.max(1, top.length))), max = Math.max(1, ...top.map(x => x.p));
          rankEl.innerHTML = `<div class="cl-t">${bigText(TX('Ranking del chat'))}</div>` + (top.length ? `<div class="cl-l" style="height:${top.length * alto}px">${top.map((x, i) => `<div class="cl-f rk${i === 0 && x.p > 0 ? ' lider' : ''}" style="top:${i * alto}px;height:${alto - 10}px;--c:${esc(x.c || CTX.tema.colores.neon)};animation-delay:${nuevo && anim ? (top.length - i) * 0.12 : 0}s"><b class="cl-p">${i + 1}</b><span class="cl-n">${esc(x.n)}</span><span class="cl-b"><i style="width:${Math.max(2, 100 * x.p / max)}%"></i></span><span class="cl-v">${bigText(String(x.p))}</span></div>`).join('')}</div>` : `<div class="rk-vacio">${esc(TX('Escribe la respuesta en el chat para entrar en el ranking'))}</div>`);
          if (nuevo && anim) tocar('presentar');
        }
      }
    }
    actualizarComunidad(C, ev, anim);
    if (!anim) return;
    ev.forEach(e => {
      if (e.tipo === 'chatAcierta' && ganaEl && C.gana && !C.gana.sinCartel) { // en «Cuanto más rara» el nombre ya sale en la ficha
        lanzarCartel(ganaEl, `<small>${esc(TX('¡Acierto del chat!'))}</small><b>${esc(C.gana.n)}</b>${C.gana.r ? `<span>${esc(C.gana.r)}</span>` : ''}${C.gana.p ? `<em>+${C.gana.p}</em>` : ''}`, C.gana.c, 5200);
        snd.tocar('synth:fanfarria', null, recursoUrl); confetti();
      }
      if (e.tipo === 'alerta' && alertaEl && C.alerta) {
        const A = C.alerta, titulo = A.tipo === 'canje' ? `${TX('Canje de la tienda')} · ${A.cantidad}` : A.tipo === 'bits' ? `${A.cantidad} bits` : A.tipo === 'raid' ? `${TX('Raid')} · ${A.cantidad}` : A.tipo === 'regalo' ? `${A.cantidad} ${TX('subs regaladas')}` : TX(ALERTAS[A.tipo] || '');
        lanzarCartel(alertaEl, `<i class="tw-ico tw-${esc(A.tipo)}"></i><div>${titulo ? `<small>${esc(titulo)}</small>` : ''}<b>${esc(A.quien || '')}</b>${A.texto ? `<span>${esc(A.texto)}</span>` : ''}</div>`, '', 6000);
        snd.tocar(A.tipo === 'raid' || A.tipo === 'regalo' ? 'synth:fanfarria' : 'synth:ding', null, recursoUrl);
        if (A.tipo === 'raid' || A.tipo === 'regalo') confetti();
      }
    });
  }

  /* ---------------- comunidad: meta, apuesta, «Último en pie» y sorteo ---------------- */
  let metaEl = null, apEl = null, svEl = null, soEl = null, soSig = '';
  const fmtM = n => Number(n || 0).toLocaleString(window.IDIOMA === 'en' ? 'en' : 'es');
  function actualizarComunidad(C, ev, anim) {
    const tiene = t => anim && ev.some(e => e.tipo === t);
    // Meta con barra
    const M = C.meta;
    if (metaEl) {
      metaEl.classList.toggle('on', !!(M && M.visible));
      if (M && M.visible) {
        const pct = Math.min(100, 100 * M.actual / Math.max(1, M.objetivo));
        if (!metaEl.firstChild) metaEl.innerHTML = '<div class="mt-t"></div><div class="mt-b"><i></i></div><div class="mt-n"></div>';
        metaEl.querySelector('.mt-t').textContent = M.titulo || ''; metaEl.querySelector('.mt-b i').style.width = pct + '%';
        metaEl.querySelector('.mt-n').textContent = `${fmtM(M.actual)} / ${fmtM(M.objetivo)}`; metaEl.classList.toggle('lograda', M.actual >= M.objetivo);
        if (tiene('metaSube')) { metaEl.classList.remove('pulso'); reflow(metaEl); metaEl.classList.add('pulso'); }
        if (tiene('metaLograda')) { confetti(); snd.tocar('synth:fanfarria', null, recursoUrl); }
      }
    }
    // Apuesta con monedas
    const A = C.apuesta;
    if (apEl) {
      apEl.classList.toggle('on', !!(A && A.visible));
      if (A && A.visible) {
        const tot = Math.max(1, A.bote);
        apEl.innerHTML = `<div class="ap-t">${esc(A.titulo)}</div>${A.opciones.map((o, i) => `<div class="ap-o${A.ganadora === i ? ' gana' : A.ganadora >= 0 ? ' pierde' : ''}"><span class="ap-k">${i + 1}</span><span class="ap-n">${esc(o.t)}</span><span class="ap-v">${fmtM(o.total)}</span><span class="ap-b"><i style="width:${100 * o.total / tot}%"></i></span></div>`).join('')}
          <div class="ap-p">${A.abierta ? `${esc(TX('Apuesta'))}: <b>${esc(A.pre || '!')}apostar 50 1</b>` : A.ganadora >= 0 ? esc(TX('Resuelta')) : esc(TX('Apuestas cerradas'))} · ${esc(TX('Bote'))} ${fmtM(A.bote)} ${esc(A.moneda || '')}</div>`;
        if (tiene('apuestaResuelta')) { confetti(); snd.tocar('synth:fanfarria', null, recursoUrl); }
      }
    }
    // «Último en pie»
    const V = C.superv;
    if (svEl) {
      const ver = !!(V && V.fase && V.fase !== 'off'); svEl.classList.toggle('on', ver);
      if (ver) {
        const cab = V.fase === 'inscripcion' ? `<b>${fmtM(V.vivos)}</b><span>${esc(TX('apuntados'))} · ${esc(TX('escribe'))} ${esc(V.pre || '!')}jugar</span>`
          : V.fase === 'fin' ? `<b>👑</b><span>${esc(V.ganador || TX('Fin'))}</span>`
          : `<b>${fmtM(V.vivos)}</b><span>${esc(TX('de'))} ${fmtM(V.total)} ${esc(TX('siguen'))} · ${esc(TX('ronda'))} ${V.ronda + 1}${V.respondido ? ` · ${fmtM(V.respondido)} ${esc(TX('han respondido'))}` : ''}</span>`;
        svEl.innerHTML = `<div class="sv-t">${esc(TX('Último en pie'))}</div><div class="sv-c">${cab}</div>${V.nombres && V.nombres.length && V.fase !== 'fin' ? `<div class="sv-l">${V.nombres.map(n => `<i>${esc(n)}</i>`).join('')}</div>` : ''}`;
        if (tiene('supervCaen')) { shake(); svEl.classList.remove('pulso'); reflow(svEl); svEl.classList.add('pulso'); bannerTexto(`${TX('Caen')} ${V.caidos}`); }
        if (tiene('supervGanan') && V.ganador) { lanzarCartel(ganaEl, `<small>${esc(TX('Último en pie'))}</small><b>${esc(V.ganador)}</b>`, '', 7000); confetti(); snd.tocar('synth:fanfarria', null, recursoUrl); }
        if (tiene('supervEmpieza')) tocar('presentar');
      }
    }
    // Sorteo a pantalla completa con ruleta
    const So = C.sorteo;
    if (soEl) {
      const ver = !!(So && So.visible); soEl.classList.toggle('on', ver);
      if (!ver) soSig = '';
      else {
        const sig = (So.ganador ? 'g' + So.t : 'a') + So.titulo;
        if (sig !== soSig) {
          soSig = sig;
          soEl.innerHTML = `<div class="cl-t">${bigText(So.titulo || TX('Sorteo'))}</div>` + (So.ganador
            ? `<div class="so-ru"><div class="so-pista">${So.ruleta.map(n => `<div>${esc(n)}</div>`).join('')}</div></div><div class="so-gana"></div>`
            : `<div class="so-in"><span>${esc(TX('Escribe'))}</span><b>${esc(So.pre || '!')}participar</b>${So.coste ? `<span>${fmtM(So.coste)} ${esc(TX('monedas'))}</span>` : ''}</div><div class="so-n"><b></b> ${esc(TX('participantes'))}</div>`);
          if (So.ganador && anim) {
            const p = soEl.querySelector('.so-pista'); p.style.transition = 'none'; p.style.transform = 'translateY(0)'; reflow(p);
            p.style.transition = 'transform 5.4s cubic-bezier(.12,.75,.12,1)'; p.style.transform = `translateY(${-(So.ruleta.length - 1) * 120}px)`;
            if (So.ganador.c) soEl.style.setProperty('--gana', So.ganador.c); else soEl.style.removeProperty('--gana');
            fx(() => { soEl.querySelector('.so-gana').textContent = TX('¡Enhorabuena!'); soEl.classList.add('hay'); confetti(); snd.tocar('synth:fanfarria', null, recursoUrl); }, 5600);
            soEl.classList.remove('hay');
          } else if (So.ganador) { const p = soEl.querySelector('.so-pista'); p.style.transform = `translateY(${-(So.ruleta.length - 1) * 120}px)`; soEl.querySelector('.so-gana').textContent = TX('¡Enhorabuena!'); soEl.classList.add('hay'); }
          else soEl.classList.remove('hay');
          if (tiene('sorteoAbierto')) tocar('presentar');
        }
        const nn = soEl.querySelector('.so-n b'); if (nn) nn.textContent = fmtM(So.n);
      }
    }
  }

  /* ---------------- construcción y aplicación ---------------- */
  let zonaEl = null;
  /* ---------------- transiciones (3.14): ver transicion-runtime.js ---------------- */
  const TRANS_ED = Q.get('transicion') === '1'; // vista previa del editor de transiciones
  const TR = PLT.crear({
    stage, snd, recursoUrl, ahora: () => { try { return CON.ahora(); } catch (e) { return Date.now(); } }, // CON se crea más abajo
    // Vista previa del editor: los cortes del mezclador se enseñan (no se mandan) y se avisa al editor
    alMezclador: Q.get('transicion') === '1' ? e => { avisoMezclador(e); try { parent.postMessage({ tipo: 'mezclador', evento: e }, location.origin); } catch (er) { /* la vista previa aún no está lista */ } } : null,
    buscar(obj, sel) {
      if (obj === 'mundo') return world; if (obj === 'zona') return zonaEl; if (obj === 'marcador') return marcEl; if (obj === 'crono') return cronoEl;
      if (obj === 'letrero') return world.querySelector('.marquee');
      if (obj === 'selector' && sel) { try { return stage.querySelector(sel); } catch (e) { console.warn('Selector no válido: ' + sel); return null; } }
      return null;
    }
  });
  let trClave = '', TDEF = null, trMs = 0;
  function avisoMezclador(e) {
    const d = document.createElement('div'); d.className = 'tr-aviso';
    d.textContent = `${e.plataforma === 'obs' ? 'OBS' : 'vMix'} · ${e.funcion}${e.input ? ' · ' + e.input : ''}`;
    stage.appendChild(d); setTimeout(() => d.remove(), 1400);
  }
  // Delega en el motor de transiciones cuando cambia estado.transicion (otra transición, o la misma que acaba o se cancela)
  function sincronizarTransicion(st) {
    if (TRANS_ED) return; // en el editor manda el editor, no el estado
    const T = st && st.transicion, k = T ? `${T.n}:${T.inicio}:${T.estado}` : '';
    if (k === trClave) return;
    const misma = T && trClave.startsWith(`${T.n}:${T.inicio}:`), previa = Number(trClave.split(':')[0]) || 0; trClave = k;
    try {
      if (!T) return TR.limpiar();
      if (T.estado === 'cancelada' && misma) return TR.abortar(T); // la estaba reproduciendo: su política alAbortar, ya
      if (misma && T.estado === 'terminada') return; // la de esta pantalla ya acabó (o está acabando) sola con su reloj
      const def = ((CTX && CTX.transiciones) || []).find(x => x.id === T.id);
      if (!def) { console.warn('Transición desconocida: ' + T.id); return TR.cancelar(); }
      // 3.17 (PL-030): encima de la que esta pantalla tenía puesta → primero su alAbortar, y se conserva lo que deje
      const encadenada = T.anterior && T.anterior.n === previa;
      if (encadenada && T.anterior.estado === 'cancelada' && TR.activa) TR.abortar(T.anterior);
      TR.reproducir(def, T, { animar: !st.sinAnimar, conservar: encadenada });
    } catch (e) { console.warn('Transición descartada', e); try { TR.cancelar(); } catch (e2) { /* no es crítico: si falla, se sigue sin ello */ } }
  }
  function construir() {
    TR.limpiar(); trClave = ''; ajusteSig = '';
    timers.forEach(clearTimeout); timers = []; suspense(false);
    world.className = 'world'; world.innerHTML = '';
    document.body.classList.remove('huecos'); document.documentElement.classList.remove('huecos');
    if (!CTX || !CTX.tema) return;
    world.classList.toggle('sin-bombillas', !efecto('bombillas'));
    world.classList.toggle('perf', !!CTX.tema.rendimiento || PREVIEW);
    world.classList.toggle('zona-segura', !!CTX.tema.zonaSegura); // 3.17 (PL-045)
    world.classList.toggle('fondo-quieto', !!CTX.tema.fondoQuieto); // 3.17 (PL-011)
    world.classList.toggle('sobre-camara', sobreCamara());
    // 3.19: con varios roscos cada uno lleva su tiempo en su placa; el cronómetro común sobraría (y taparía un rosco)
    world.classList.toggle('rosco-varios', !!(CTX && CTX.plantilla && CTX.plantilla.modulo === 'rosco' && CTX.reglas && Number(CTX.reglas.roscos) > 1)); // 3.18: sin letrero ni decorado, para ponerlo encima de la cámara
    world.classList.toggle('previa', PREVIEW); // la copia pequeña del panel de control: sin adornos que se mueven solos
    if (!CTX.plantilla || !ST) { construirFondo([]); marcaAgua(); world.insertAdjacentHTML('beforeend', `<div class="vacio"><span class="script" style="font-size:64px">${esc(CTX.proyecto ? CTX.proyecto.nombre : 'PlatóLive')}</span><small>${DEMO ? 'Esta plantilla no se puede previsualizar' : 'Ningún episodio en directo. Abre la app y carga un episodio.'}</small></div>`); return; }
    const L = curL;
    const rects = L === 'dividido' ? ventanas() : [];
    const holes = rects.filter(r => !(r.foto && recursoUrl(r.foto)));
    if (holes.length && !CAPA) { document.body.classList.add('huecos'); document.documentElement.classList.add('huecos'); }
    construirFondo(holes);
    const mq = construirLetrero(L);
    if (rects.length) construirVentanas(rects); else winEls = {};
    zonaEl = document.createElement('div'); zonaEl.className = 'zona'; zonaEl.style.position = 'absolute'; zonaEl.style.inset = '0'; world.appendChild(zonaEl);
    R = RENDER[CTX.plantilla.modulo] || null;
    if (R) R.build(zonaEl, region(L), CTX, ST);
    construirMarcador(); construirCrono(L);
    const rg = region(L);
    envolver(mq, 'letrero'); envolver(zonaEl, 'zona', () => rg); envolver(marcEl, 'marcador'); envolver(cronoEl, 'crono');
    construirPiezas();
    asasEdicion();
    const fp = document.createElement('div'); fp.className = 'fpaviso'; world.appendChild(fp);
    construirExtras();
    clasEl = document.createElement('div'); clasEl.className = 'clasificacion'; world.appendChild(clasEl); clasSig = '';
    cuadroEl = document.createElement('div'); cuadroEl.className = 'clasificacion torneo-cuadro'; world.appendChild(cuadroEl); cuadroSig = '';
    podioEl = document.createElement('div'); podioEl.className = 'clasificacion torneo-podio'; world.appendChild(podioEl); podioSig = '';
    rankEl = document.createElement('div'); rankEl.className = 'clasificacion ranking-chat'; world.appendChild(rankEl); rankSig = '';
    ganaEl = document.createElement('div'); ganaEl.className = 'chat-gana'; world.appendChild(ganaEl);
    alertaEl = document.createElement('div'); alertaEl.className = 'tw-alerta'; world.appendChild(alertaEl);
    metaEl = document.createElement('div'); metaEl.className = 'meta-bar'; world.appendChild(metaEl);
    apEl = document.createElement('div'); apEl.className = 'ap-panel'; world.appendChild(apEl);
    svEl = document.createElement('div'); svEl.className = 'sv-panel'; world.appendChild(svEl);
    soEl = document.createElement('div'); soEl.className = 'clasificacion sorteo'; world.appendChild(soEl); soSig = '';
    marcaAgua();
    primero = true;
    if (TRANS_ED && TDEF) TR.verEn(TDEF, trMs); // el editor sigue viendo la transición aunque cambie el concurso de fondo
  }
  // Edición Gratis: marca de agua discreta en la salida
  function marcaAgua() { if (CTX && CTX.licencia && CTX.licencia.marca) world.insertAdjacentHTML('beforeend', '<div class="marca-agua">PlatóLive <b>Free</b></div>'); }
  function presentar() {
    timers.forEach(clearTimeout); timers = [];
    world.classList.remove('entr'); reflow(world); world.classList.add('entr');
    tocar('presentar');
    fx(() => { const mq = world.querySelector('.marquee'); if (mq) sparkle(world, 560, 60, 800, 140, 12); shake(); }, 1000);
    fx(() => world.classList.remove('entr'), 3800);
  }
  function aplicar(st, ev) {
    if (!CTX || !CTX.plantilla) { ST = st; construir(); return; }
    if (!st) return; // sin estado no hay nada que dibujar encima de lo que ya hay
    if (pend) { pend = st; return; }
    const L = st.diseno === 'dividido' ? 'dividido' : 'completo';
    const marcVis = !!(st.marcador && st.marcador.visible), marcAntes = !!(ST && ST.marcador && ST.marcador.visible);
    if (L !== curL || (!primero && marcVis !== marcAntes)) {
      curL = L;
      if (primero) { ST = st; construir(); }
      else { const gen = ++genCambio; pend = st; world.classList.add('fuera'); tocar('escena', { baja: true });
        fx(() => { if (gen !== genCambio || !pend) return; const nx = pend; pend = null; ST = nx; const lp = lastP; construir(); aplicar(nx, []); lastP = lp; world.classList.add('entr'); fx(() => world.classList.remove('entr'), 2600); }, 380);
        return; }
    }
    const anim = !primero; primero = false; ST = st;
    world.classList.toggle('esc-portada', st.escena === 'portada'); world.classList.toggle('esc-vacia', st.escena === 'vacia');
    // 3.17 (PL-056): modo seguro, al instante (sin fundido): solo el fondo; nada suena
    if (!!st.seguro !== stage.classList.contains('seguro')) { stage.classList.toggle('seguro', !!st.seguro); try { aplicarAudio(st); } catch (e) { /* sin audio */ } }
    if (anim && ev.some(e => e.tipo === 'escena')) tocar('escena');
    if (R) R.apply(st, ev || [], anim);
    actualizarMarcador(st, anim); actualizarCrono(st); actualizarRotulos(st); actualizarVotacion(st); actualizarClasificacion(st, anim); actualizarTorneo(st, anim); actualizarChatJuego(st, ev || [], anim); actualizarRespuesta(st); actualizarPiezas(st); aplicarAudio(st);
    if (anim) ev.forEach(e => {
      if (e.tipo === 'sfx') snd.tocar(e.nombre, null, recursoUrl);
      if (e.tipo === 'puntos') tocar('puntos');
      if (e.tipo === 'tiempoAviso') tocar('tiempoAviso');
      if (e.tipo === 'tiempoFin') { tocar('tiempoFin'); shake(); }
      if (e.tipo === 'rotuloEntra') tocar('rotuloEntra'); if (e.tipo === 'rotuloSale') tocar('rotuloSale');
      if (e.tipo === 'pulsado') { tocar('pulsado'); mostrarPulsa(e.j); }
      if (e.tipo === 'adelantado') tocar('adelantado');
      if (e.tipo === 'respuestaTiempo') { tocar('respuestaTiempo'); shake(); }
      if (e.tipo === 'cuadroEntra' || e.tipo === 'podioEntra') tocar(e.tipo);
      if (e.tipo === 'pulsadorArmado') tocar('pulsadorArmado');
      if (e.tipo === 'desempate') { tocar('desempate'); bannerTexto(TX('¡Desempate!')); }
      if (['apuesta', 'apuestaGanada', 'apuestaPerdida', 'comodin', 'votacionAbierta', 'votacionCerrada', 'turno', 'desempateFin'].includes(e.tipo)) tocar(e.tipo);
      if (e.tipo === 'apuestaGanada') { confetti(); } if (e.tipo === 'apuestaPerdida') shake();
      if (e.tipo === 'clasificacionEntra') fx(confetti, (filasClasificacion(st).length * 220) + 400);
      if (e.tipo === 'piezaEntra' || e.tipo === 'piezaSale') tocar(e.tipo === 'piezaEntra' ? 'rotuloEntra' : 'rotuloSale');
    });
    if (lastP === null) lastP = st.p; else if (st.p > lastP) { lastP = st.p; presentar(); }
    sincronizarTransicion(st);
    programarAjuste();
  }

  /* 3.17 (PL-040) · Ajuste automático de textos. Un texto que se sale de la pantalla (o de la caja que lo recorta)
     baja de letra poco a poco hasta un mínimo legible en tele (32 px); si aun así no cabe, se corta con «…».
     Solo se mira cuando cambia el texto en pantalla, y con medidas de maquetación (offset*), que no engañan durante
     las animaciones de entrada. Nunca agranda nada: lo que ya cabía no se toca. */
  const MIN_TEXTO = 32;
  let ajusteSig = '', tAjuste = 0;
  function programarAjuste() { if (!tAjuste) tAjuste = requestAnimationFrame(() => { tAjuste = 0; try { ajustarTextos(); } catch (e) { console.warn('Ajuste de textos', e); } }); }
  function cajaEnStage(e) { let x = 0, y = 0, n = e; while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } return n === stage ? { x, y, w: e.offsetWidth, h: e.offsetHeight } : null; }
  function limiteDe(e) { // la caja que lo recorta (overflow oculto) o la pantalla
    for (let p = e.parentElement, k = 0; p && p !== stage && k < 8; p = p.parentElement, k++) { const s = getComputedStyle(p); if (/hidden|clip/.test(s.overflow + s.overflowX + s.overflowY)) { const b = cajaEnStage(p); if (b) return b; } }
    return { x: 0, y: 0, w: W, h: H };
  }
  function seSale(e) {
    const b = cajaEnStage(e); if (!b || !b.w || !b.h) return false; const L = limiteDe(e);
    return b.x < L.x - 1 || b.y < L.y - 1 || b.x + b.w > L.x + L.w + 1 || b.y + b.h > L.y + L.h + 1 || (e.scrollWidth > e.clientWidth + 2 && /hidden|clip/.test(getComputedStyle(e).overflowX));
  }
  function ajustarTextos() {
    const sig = world.textContent; if (sig === ajusteSig) return; ajusteSig = sig;
    const hojas = [...world.querySelectorAll('*')].filter(e => !e.closest('.tr-capa, .conf, .bulb, svg, .bg') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
    for (const e of hojas) {
      if (e.dataset.ajTexto !== undefined && e.dataset.ajTexto !== e.textContent) { e.style.fontSize = e.dataset.ajFs || ''; e.classList.remove('aj-corte'); delete e.dataset.ajTexto; } // cambió el texto: se vuelve a mirar desde su tamaño
      if (e.offsetParent === null || !seSale(e)) continue;
      { const b = cajaEnStage(e), L = limiteDe(e); if (!b || b.x < L.x - 1 || b.y < L.y - 1 || b.y >= L.y + L.h) continue; } // fuera por su sitio, no por su tamaño: lo arregla la maquetación, no la letra
      if (e.dataset.ajTexto === undefined) { e.dataset.ajFs = e.style.fontSize || ''; e.dataset.ajTexto = e.textContent; }
      let fs = parseFloat(getComputedStyle(e).fontSize) || MIN_TEXTO;
      for (let k = 0; k < 14 && fs > MIN_TEXTO && seSale(e); k++) { fs = Math.max(MIN_TEXTO, Math.floor(fs * 0.9)); e.style.fontSize = fs + 'px'; }
      if (seSale(e)) { const b = cajaEnStage(e), L = limiteDe(e), lh = parseFloat(getComputedStyle(e).lineHeight) || fs * 1.2; e.style.setProperty('--lineas', Math.max(1, Math.floor((L.y + L.h - b.y) / lh))); e.classList.add('aj-corte'); }
    }
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { ajusteSig = ''; programarAjuste(); });

  /* 3.17 (PL-063) · Si el programa se ha actualizado con esta pantalla abierta (vMix no recarga sus entradas), al
     volver a conectar llega otra versión: la pantalla se recarga sola para no seguir con el código viejo. Nunca a
     mitad de una transición: espera a que acabe. */
  let VERSION_PAGINA = null;
  function versionNueva(ctx) {
    const v = ctx && ctx.version; if (!v) return false;
    if (VERSION_PAGINA === null) { VERSION_PAGINA = v; return false; }
    if (v === VERSION_PAGINA || DEMO || EDITAR) return false;
    console.warn(`PlatóLive se ha actualizado (${VERSION_PAGINA} → ${v}): recargo esta pantalla`);
    const recargar = () => { if (TR.activa) return setTimeout(recargar, 300); location.reload(); }; recargar(); return true;
  }

  /* ---------------- conexión ---------------- */
  const params = DEMO ? { rol: 'demo', demo: DEMO, episodio: Q.get('episodio') || '', sesion: Q.get('sesion') || '' } : { rol: PREVIEW ? 'preview' : 'salida', salida: NOMBRE_SALIDA };
  const CON = EC.conectar(params, async m => {
    if (m.t === 'completo') {
      if (versionNueva(m.ctx)) return;
      CTX = m.ctx; if (!CTX) return;
      await aplicarTema(CTX.tema || {});
      snd.volumen(CTX.tema.volumen != null ? CTX.tema.volumen : .8);
      // precarga de sonidos importados
      const s = Object.assign({}, (CTX.modulo || {}).sonidos, (CTX.plantilla || {}).sonidos);
      Object.values(s).forEach(v => { if (v && v.startsWith('rec:')) { const u = recursoUrl(v.slice(4)); if (u) snd.precargar(u); } });
      cancelarCambio(); curL = m.estado && m.estado.diseno === 'dividido' ? 'dividido' : 'completo'; ST = m.estado; lastP = null;
      try { construir(); if (m.estado) aplicar(m.estado, []); } catch (e) { console.error('Error al construir la salida', e); }
      CON.enviar({ t: 'info', info: { ancho: innerWidth, alto: innerHeight, salida: NOMBRE_SALIDA, version: VERSION_PAGINA } });
    } else if (m.t === 'chat') {
      if (CTX && CTX.chat && CTX.chat.pantalla === false) return;
      chatLista.push(m.m); if (chatLista.length > 30) chatLista.shift(); pintarChat();
    } else if (m.t === 'estado') {
      // 3.16: con el filtro de respuestas, las filas que se acaban de revelar llegan con el estado
      if (m.items && CTX && CTX.episodio) CTX.episodio.contenido = Object.assign({}, CTX.episodio.contenido, { items: m.items });
      if (m.eventos && m.eventos.some(e => e.tipo === '_deshacer' || e.tipo === '_rehacer')) { cancelarCambio(); ST = m.estado; curL = ST.diseno === 'dividido' ? 'dividido' : 'completo'; lastP = null; construir(); aplicar(ST, []); return; }
      try { aplicar(m.estado, m.eventos || []); }
      catch (e) { console.error('Error al dibujar, se reconstruye la salida', e); try { cancelarCambio(); ST = m.estado; curL = ST.diseno === 'dividido' ? 'dividido' : 'completo'; construir(); primero = true; aplicar(ST, []); } catch (e2) { console.error(e2); } }
    }
  }, ok => { conDiv.style.display = ok || PREVIEW || DEMO || !DIAGNOSTICO ? 'none' : 'block'; if (!ok) console.warn('Sin conexión con el programa: la salida mantiene su última imagen'); });
  // 3.17 (PL-055): en emisión no se pinta el aviso de conexión (sale en vMix); el operador lo ve en el Directo
  // («Salidas 0»). Quien monta el plató puede verlo abriendo la salida con ?diagnostico=1.
  window.__salida = { aplicar: (s, e) => aplicar(s, e) };
  // 3.15: cada 5 s la salida dice al programa a cuántos fotogramas por segundo va y si el navegador le deja sonar
  // (el operador lo ve en el Directo). Va dentro del mensaje «info» que ya existía.
  if (!PREVIEW && !DEMO) {
    let nfr = 0, t0 = performance.now(); const contar = () => { nfr++; requestAnimationFrame(contar); }; requestAnimationFrame(contar);
    setInterval(() => { const t = performance.now(), fps = Math.round(nfr * 1000 / Math.max(1, t - t0)); nfr = 0; t0 = t;
      CON.enviar({ t: 'info', info: { ancho: innerWidth, alto: innerHeight, salida: NOMBRE_SALIDA, fps, audio: snd.estadoAudio ? snd.estadoAudio() : '', version: VERSION_PAGINA } }); }, 5000);
  }
  // Editor de transiciones: la página de la app manda {tipo:'def'|'seek'|'play'|'pausa'} y esta salida contesta {tipo:'frameActual'|'fin'}
  if (TRANS_ED) {
    const decir = m => { try { parent.postMessage(m, location.origin); } catch (e) { /* la vista previa aún no está lista */ } };
    addEventListener('message', ev => {
      if (ev.origin !== location.origin || !ev.data || typeof ev.data.tipo !== 'string') return;
      const m = ev.data;
      try {
        if (m.tipo === 'def' || m.tipo === 'preview') { TDEF = m.def; trMs = Number(m.tiempoMs) || 0; TR.verEn(TDEF, trMs); }
        else if (m.tipo === 'pausaFondo') { try { document.getAnimations().filter(x => (typeof CSSAnimation !== 'undefined' && x instanceof CSSAnimation) || (typeof CSSTransition !== 'undefined' && x instanceof CSSTransition)).forEach(x => m.v ? x.pause() : x.play()); } catch (e) { /* sin getAnimations */ } } // 3.17 (PL-034)
        else if (m.tipo === 'seek' && TDEF) { trMs = Number(m.tiempoMs) || 0; TR.verEn(TDEF, trMs); }
        else if (m.tipo === 'play' && TDEF) { snd.desbloquear(); TR.probar(TDEF, Number(m.desde) || 0, t => { trMs = t; decir({ tipo: 'frameActual', tiempoMs: t }); }, () => { trMs = TDEF.duracionTotal; decir({ tipo: 'fin', tiempoMs: trMs }); if (TDEF.alAcabar !== 'mantener') TR.verEn(TDEF, trMs); }); }
        else if (m.tipo === 'pausa') { trMs = TR.pausar(); decir({ tipo: 'frameActual', tiempoMs: trMs }); }
      } catch (e) { console.warn('Vista previa de la transición', e); }
    });
    decir({ tipo: 'listo' });
  }
  // Lo que necesitan los renderizadores que viven en otros archivos (salida34.js)
  window.PLS = { RENDER, W, H, stage, world, snd, CON, esc, bigText, later, fx, reflow, $$, recursoUrl, tocar, sparkle, chispasEn, confetti, shake, suspense, TX, fmtNum, bannerTexto, normL, mulberry32,
    get CTX() { return CTX; }, get curL() { return curL; }, get ST() { return ST; } };
  // En el navegador interno de vMix el audio arranca solo; en un navegador normal hace falta un clic
  addEventListener('pointerdown', () => snd.desbloquear());
})();
