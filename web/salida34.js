/* PlatóLive 3.4: pantalla de los 25 concursos nuevos. Usa las herramientas de salida.js (window.PLS). */
(function () {
  'use strict';
  const P = window.PLS; if (!P) return;
  const { RENDER, W, $$, esc, bigText, later, reflow, recursoUrl, tocar, chispasEn, confetti, shake, suspense, TX, fmtNum, bannerTexto, normL, mulberry32 } = P;
  const C = () => P.CTX, items = () => (C().episodio.contenido.items || []), R = () => C().reglas || {}, js = () => C().episodio.jugadores || [];
  const num = (v, d = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : d; };
  const lineas = t => String(t || '').split(/\r?\n|;/).map(x => x.trim()).filter(Boolean);
  const vacio = (Z, txt) => { Z.innerHTML = `<div class="vacio"><span class="script" style="font-size:60px">${esc(TX(txt))}</span></div>`; };
  const caja = (reg, ancho, cls, extra = '') => { const w = Math.min(ancho, reg.w), x = reg.x + (reg.w - w) / 2; return `<div class="${cls}" style="left:${x}px;top:${reg.y}px;width:${w}px;height:${reg.h}px;${extra}">`; };
  const jColor = j => (js()[j] || {}).color || C().tema.colores.neon, jNombre = j => (js()[j] || {}).nombre || '';
  const pinta = (el, sel, html) => { const e = el.querySelector(sel); if (e && e.dataset.h !== html) { e.innerHTML = html; e.dataset.h = html; } return e; };
  // QR para votar desde el móvil (los concursos con votación del público)
  const qrVotar = on => on ? `<div class="qv"><img src="/api/qr?texto=${encodeURIComponent(((C().enlaces || {}).votar) || location.origin + '/votar')}"><span>${esc(TX('Vota desde el móvil'))}</span></div>` : '';
  const sonar = (ev, anim, lista) => { if (anim) ev.forEach(e => { if (lista.includes(e.tipo)) tocar(e.tipo); }); };

  /* 1. Cadena de palabras */
  RENDER.cadena = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin palabras'); Z.innerHTML = caja(reg, 1500, 'cd') + '<div class="cd-top"><span class="cd-n"></span><span class="cd-r"></span></div><div class="cd-l"></div><div class="hex cd-q"><span></span></div><div class="cd-ch"></div></div>'; this.el = Z.querySelector('.cd'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, prev = items()[m.idx - 1], el = this.el;
      const letra = String(prev ? prev.respuesta : it.respuesta || '').trim(); const L = it.empieza != null ? normL(String(it.empieza)) : prev ? normL(letra.slice(-1)) : normL(String(it.respuesta || '').trim().slice(0, 1)); // empieza: vista pública (3.16)
      pinta(el, '.cd-l', m.fin ? '' : `<small>${esc(TX('Empieza por'))}</small>${bigText(L || '?')}`);
      el.querySelector('.cd-q span').textContent = m.fin ? TX('¡Cadena terminada!') : it.pregunta || '';
      pinta(el, '.cd-n', `${Math.min(m.idx + 1, items().length)} / ${items().length}`); pinta(el, '.cd-r', `${esc(TX('Racha'))} <b>${m.racha}</b> · ${esc(TX('mejor'))} ${m.mejor}`);
      pinta(el, '.cd-ch', items().map((x, i) => m.res[i] ? `<i class="r${m.res[i]}">${esc(m.res[i] === 1 ? x.respuesta : m.res[i] === 2 ? '✗' : '→')}</i>` : '').filter(Boolean).slice(-8).join('<em>›</em>'));
      if (anim) ev.forEach(e => { if (['acierto', 'fallo', 'pasa', 'racha'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'acierto') chispasEn(el.querySelector('.cd-ch i:last-of-type'), 6); if (e.tipo === 'fallo') shake(); if (e.tipo === 'racha') bannerTexto(`${e.n} ${TX('seguidas')}`); if (e.tipo === 'fin') { tocar('fin'); confetti(); } });
    }
  };

  /* 2. Palabra que falta */
  const { partesHueco, colocarBarcos } = window.PLC; // web/compartido.js: lo mismo que usa el servidor
  RENDER.hueco = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin frases'); Z.innerHTML = caja(reg, 1560, 'hu', 'display:flex;flex-direction:column;justify-content:center;gap:30px') + '<div class="hu-cat"></div><div class="hex hu-f"></div></div>'; this.el = Z.querySelector('.hu'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, p = partesHueco(it.frase), el = this.el, ver = m.fase !== 'jugando';
      let k = 0; const hueco = [...p.palabra].map(ch => { if (ch !== '\u2022' && !/[\p{L}\p{N}]/u.test(ch)) return `<em>${esc(ch)}</em>`; const on = ver || k++ < m.letras; return `<i class="${on ? 'on' : ''}"><b>${esc(ch.toUpperCase())}</b></i>`; }).join('');
      pinta(el, '.hu-cat', esc(it.categoria || '')); pinta(el, '.hu-f', `<span>${esc(p.antes)}</span><span class="hu-h ${m.fase}">${hueco}</span><span>${esc(p.despues)}</span>`);
      if (anim) ev.forEach(e => { if (['pista', 'acierto', 'fallo', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'acierto') { chispasEn(el.querySelector('.hu-h'), 12); confetti(); } if (e.tipo === 'fallo') shake(); });
    }
  };

  /* 3. Categorías encadenadas */
  RENDER.categorias = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin categorías'); Z.innerHTML = caja(reg, 1600, 'ct') + '<div class="hex ct-c"><span></span></div><div class="ct-js"></div><div class="ct-d"></div></div>'; this.el = Z.querySelector('.ct'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, el = this.el, n = js().length, vivos = m.vivos.length === n ? m.vivos : Array(n).fill(true);
      el.querySelector('.ct-c span').textContent = it.categoria || '';
      pinta(el, '.ct-js', js().map((j, i) => `<div class="ct-j ${vivos[i] ? '' : 'fuera'} ${i === m.t && m.ganador < 0 ? 'act' : ''} ${i === m.ganador ? 'gana' : ''}" style="--c:${esc(j.color || '#888')}">${esc(j.nombre || '')}</div>`).join(''));
      pinta(el, '.ct-d', m.dichas.slice(-14).map(d => d.t ? `<i style="--c:${esc(jColor(d.j))}">${esc(d.t)}</i>` : '').join(''));
      if (anim) ev.forEach(e => { if (['vale', 'fuera', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'fuera') shake(); if (e.tipo === 'gana') { tocar('gana'); confetti(); bannerTexto(`¡${jNombre(e.j)}!`); } });
    }
  };

  /* 4. El intruso */
  RENDER.intruso = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin rondas'); Z.innerHTML = caja(reg, 1500, 'pq in', 'justify-content:center') + '<div class="num"></div><div class="in-g"></div><div class="in-ex"></div></div>'; this.el = Z.querySelector('.in'); this.idx = -1; },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, q = items()[m.idx] || {}, el = this.el, intr = q.intruso || 'a';
      if (m.idx !== this.idx) { this.idx = m.idx; el.querySelector('.num').textContent = R().enunciado || TX('¿Cuál sobra?'); el.querySelector('.in-g').innerHTML = ['a', 'b', 'c', 'd'].filter(k => String(q[k] || '').trim()).map(k => `<div class="hex opt in-o oculto" data-k="${k}"><b>${k.toUpperCase()}</b><span>${esc(q[k])}</span></div>`).join(''); }
      $$('.in-o', el).forEach((o, i) => { const k = o.dataset.k, vis = m.fase !== 'oculta'; if (vis && o.classList.contains('oculto') && anim) later(() => o.classList.remove('oculto'), i * 160); else o.classList.toggle('oculto', !vis);
        o.classList.toggle('elegida', m.elegida === k && m.fase === 'elegida'); o.classList.toggle('mal', m.fase === 'resuelta' && k === intr); o.classList.toggle('ok', m.fase === 'resuelta' && k !== intr); o.classList.toggle('fuera', m.fase === 'resuelta' && k === intr); });
      el.querySelector('.in-ex').textContent = m.fase === 'resuelta' ? (q.explicacion || '') : '';
      if (anim) ev.forEach(e => { if (['muestra', 'elegida', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'correcta') { tocar('correcta'); chispasEn(el.querySelector(`.in-o[data-k="${e.k}"]`), 12); } if (e.tipo === 'fallo') { tocar('fallo'); shake(); } });
      suspense(anim && m.fase === 'elegida'); if (m.fase !== 'elegida') suspense(false);
    }
  };

  /* 5. Lista oculta */
  RENDER.lista = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin listas'); Z.innerHTML = caja(reg, 1560, 'ls') + '<div class="hex ls-q"><span></span></div><div class="ls-g"></div></div>'; this.el = Z.querySelector('.ls'); this.idx = -1; this.reg = reg; },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, L = lineas(it.respuestas).slice(0, 12), el = this.el;
      if (m.idx !== this.idx) { this.idx = m.idx; el.querySelector('.ls-q span').textContent = it.pregunta || ''; const filas = Math.ceil(L.length / 2), h = Math.min(86, (this.reg.h - 190) / Math.max(1, filas) - 12);
        el.querySelector('.ls-g').innerHTML = L.map((t, i) => `<div class="ls-i" data-i="${i}" style="height:${h}px;order:${(i % filas) * 2 + Math.floor(i / filas)}"><b>${i + 1}</b><span>${esc(t)}</span></div>`).join(''); el.querySelector('.ls-g').style.gridTemplateRows = `repeat(${filas}, auto)`; }
      $$('.ls-i', el).forEach(x => { const sp = x.querySelector('span'), t = L[+x.dataset.i]; if (sp && t != null && sp.textContent !== t) sp.textContent = t; }); // 3.16: llegan al destaparse
      $$('.ls-i', el).forEach(x => { const i = +x.dataset.i, on = m.rev.includes(i); x.classList.toggle('on', on); x.classList.toggle('falta', m.fin && !on); });
      if (anim) ev.forEach(e => { if (['destapa', 'rendirse', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'destapa') chispasEn(el.querySelector(`.ls-i[data-i="${e.i}"]`), 6); if (e.tipo === 'completa') { tocar('completa'); confetti(); } });
    }
  };

  /* 6. Conexiones */
  const GRUPO_COL = new Proxy(['#f5c542', '#4fc36b', '#4f8ff7', '#b264f0'], { get: (o, k) => /^\d+$/.test(String(k)) && o[k] ? (window.__varDecorado ? window.__varDecorado('--grupo-' + (Number(k) + 1), o[k]) : o[k]) : o[k] }); // 3.17 (PL-046)
  RENDER.conexiones = {
    build(Z, reg, ctx) { this.v = (ctx.episodio.contenido.items || []).length < 4; if (this.v) return vacio(Z, 'Hacen falta 4 grupos de 4 palabras'); Z.innerHTML = caja(reg, 1400, 'cx') + '<div class="cx-g"></div><div class="cx-f"></div></div>'; this.el = Z.querySelector('.cx'); this.reg = reg; },
    palabras(it) { return String((it || {}).palabras || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean).slice(0, 4); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, base = m.b * 4, el = this.el, IT = items(), word = w => this.palabras(IT[base + Math.floor(w / 4)])[w % 4] || '';
      const fh = Math.min(120, (this.reg.h - 90) / 4 - 14);
      // 3.16: la vista pública trae las palabras ya en el orden del tablero (m.palabras) y solo los grupos resueltos (m.grupos)
      const G = m.grupos || m.hechos.map(g => ({ g, nombre: (IT[base + g] || {}).grupo || '', palabras: this.palabras(IT[base + g]) }));
      const W = m.palabras || m.orden.filter(w => !m.hechos.includes(Math.floor(w / 4))).map(w => ({ t: word(w), sel: m.sel.includes(w), mal: !!(m.ult && !m.ult.ok && m.ult.sel.includes(w)) }));
      const hechos = G.map(x => `<div class="cx-b" style="--g:${GRUPO_COL[x.g % 4]};height:${fh}px"><b>${esc(x.nombre)}</b><span>${x.palabras.map(esc).join(' · ')}</span></div>`).join('');
      const resto = W.map(x => `<div class="cx-w ${x.sel ? 'sel' : ''} ${x.mal && ev.some(e => e.tipo === 'fallo' || e.tipo === 'casi') ? 'mal' : ''}" style="height:${fh}px"><span>${esc(x.t)}</span></div>`).join('');
      el.querySelector('.cx-g').innerHTML = hechos + resto;
      pinta(el, '.cx-f', m.fin ? `<span class="script" style="font-size:46px">${esc(TX(m.hechos.length === 4 && m.fallos < Math.max(1, num(R().fallos, 4)) ? '¡Panel resuelto!' : 'Se acabaron los intentos'))}</span>` : `${esc(TX('Fallos'))}: ${'<i></i>'.repeat(Math.max(0, num(R().fallos, 4) - m.fallos))}${'<i class="x"></i>'.repeat(m.fallos)}`);
      if (anim) ev.forEach(e => { if (['marca', 'grupo', 'fallo', 'casi', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'grupo') chispasEn($$('.cx-b', el)[m.hechos.length - 1], 12); if (e.tipo === 'fallo' || e.tipo === 'casi') shake(); if (e.tipo === 'casi') bannerTexto(TX('¡A una!')); if (e.tipo === 'fin') { tocar('fin'); if (m.hechos.length === 4) confetti(); } });
    }
  };

  /* 7. Pregunta con apuesta */
  RENDER.apuesta = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin preguntas'); Z.innerHTML = caja(reg, 1500, 'ap', 'display:flex;flex-direction:column;justify-content:center;gap:26px') + '<div class="ap-cat"></div><div class="hex ap-q"><span></span></div><div class="ap-r"></div><div class="ap-js"></div></div>'; this.el = Z.querySelector('.ap'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, el = this.el, A = (st.marcador || {}).apuestas || [];
      pinta(el, '.ap-cat', `<small>${esc(TX('Categoría'))}</small>${bigText(it.categoria || '')}`);
      el.querySelector('.ap-q').classList.toggle('oculto', m.fase === 'categoria'); el.querySelector('.ap-q span').textContent = it.pregunta || '';
      pinta(el, '.ap-r', m.fase === 'respuesta' ? `<span class="script" style="font-size:56px">${esc(it.respuesta || '')}</span>` : '');
      pinta(el, '.ap-js', js().map((j, i) => `<div class="ap-j" style="--c:${esc(j.color || '#888')}"><span>${esc(j.nombre || '')}</span><b>${A[i] === null || A[i] === undefined ? '—' : (m.fase === 'categoria' ? '✓' : esc(String(A[i])))}</b></div>`).join(''));
      sonar(ev, anim, ['categoria', 'pregunta', 'respuesta', 'cambio']); if (anim && ev.some(e => e.tipo === 'respuesta')) confetti();
      suspense(anim && m.fase === 'pregunta'); if (m.fase !== 'pregunta') suspense(false);
    }
  };

  /* 8. Caras mezcladas */
  RENDER.mezcla = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin caras'); const h = Math.min(reg.h, 760), w = h * 0.78;
      Z.innerHTML = `<div class="mz" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px"><div class="mz-cara" style="width:${w}px;height:${h}px">${[0, 1, 2].map(k => `<div class="mz-p" data-k="${k}"></div>`).join('')}</div><div class="mz-ns">${[0, 1, 2].map(k => `<div class="mz-n" data-k="${k}"><i>${k + 1}</i><span></span></div>`).join('')}</div></div>`; this.el = Z.querySelector('.mz'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, el = this.el;
      $$('.mz-p', el).forEach(p => { const k = +p.dataset.k, u = recursoUrl(it['imagen' + (k + 1)]); p.style.backgroundImage = u ? `url('${u}')` : ''; p.classList.toggle('sin', !u); p.classList.toggle('ok', m.ok[k]); });
      el.querySelector('.mz-cara').classList.toggle('separada', !!m.separada);
      $$('.mz-n', el).forEach(n => { const k = +n.dataset.k; n.classList.toggle('on', m.ok[k]); n.querySelector('span').textContent = m.ok[k] ? it['nombre' + (k + 1)] || '' : '?'; });
      if (anim) ev.forEach(e => { if (['acierto', 'separa', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'acierto') chispasEn(el.querySelector(`.mz-n[data-k="${e.k}"]`), 8); if (e.tipo === 'completo') { tocar('completo'); confetti(); } });
    }
  };

  /* 9, 11, 13. Imagen por pasos: zoom, silueta y logo borroso */
  const imagenPorPasos = modo => ({
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin imágenes'); const s = Math.min(reg.h - 110, 760), w = modo === 'zoom' ? Math.min(reg.w, s * 16 / 9) : s;
      Z.innerHTML = `<div class="ip ${modo}" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px"><div class="ip-m" style="width:${w}px;height:${s}px"><div class="ip-i"></div><div class="ip-no">?</div></div><div class="ip-t"><span class="ip-p"></span><span class="ip-r"></span></div></div>`; this.el = Z.querySelector('.ip'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, r = R(), tot = Math.max(1, num(r.pasos, 6)), k = m.resuelto ? 1 : m.paso / tot, el = this.el, I = el.querySelector('.ip-i'), u = recursoUrl(it.imagen);
      I.style.backgroundImage = u ? `url('${u}')` : ''; el.querySelector('.ip-no').style.display = u ? 'none' : '';
      if (modo === 'zoom') { const z = 1 + (Math.max(1, num(r.zoom, 8)) - 1) * (1 - k); I.style.transformOrigin = `${num(it.x, 50)}% ${num(it.y, 50)}%`; I.style.transform = `scale(${z})`; }
      if (modo === 'silueta') { I.style.filter = m.resuelto ? 'none' : `brightness(${k * 0.9}) contrast(${1 + (1 - k) * 2})`; I.classList.toggle('sombra', !m.resuelto && k === 0); }
      if (modo === 'logo') { const b = (1 - k) * 42; I.style.filter = `blur(${b}px)${r.grises !== false && !m.resuelto ? ' grayscale(1)' : ''}`; }
      pinta(el, '.ip-p', r.mostrarPista !== false && it.pista ? esc(it.pista) : '');
      pinta(el, '.ip-r', m.resuelto ? `<span class="script" style="font-size:64px">${esc(it.respuesta || '')}</span>` : `${'<i class="on"></i>'.repeat(m.paso)}${'<i></i>'.repeat(Math.max(0, tot - m.paso))}`);
      if (anim) ev.forEach(e => { if (['paso', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'resuelto') { tocar('resuelto'); confetti(); } if (e.tipo === 'fallo') { tocar('fallo'); shake(); } });
    }
  });
  RENDER.zoom = imagenPorPasos('zoom'); RENDER.silueta = imagenPorPasos('silueta'); RENDER.logo = imagenPorPasos('logo');

  /* 10. Las diferencias */
  const zonasDe = it => String((it || {}).zonas || '').split(';').map(z => z.split(',').map(x => num(x))).filter(z => z.length >= 2).slice(0, 12);
  RENDER.diferencias = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin fotos'); const w = (reg.w - 40) / 2, h = Math.min(reg.h - 80, w * 0.75);
      Z.innerHTML = `<div class="df" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px"><div class="df-f">${['A', 'B'].map(k => `<div class="df-i" data-k="${k}" style="width:${w}px;height:${h}px"><div class="df-z"></div></div>`).join('')}</div><div class="df-c"></div></div>`; this.el = Z.querySelector('.df'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, Zs = zonasDe(it), el = this.el;
      $$('.df-i', el).forEach(d => { const u = recursoUrl(it['imagen' + d.dataset.k]); d.style.backgroundImage = u ? `url('${u}')` : ''; d.classList.toggle('sin', !u);
        d.querySelector('.df-z').innerHTML = Zs.map(([x, y], k) => (m.enc.includes(k) || m.todas) ? `<i class="${m.enc.includes(k) ? '' : 'falta'}" style="left:${x}%;top:${y}%"></i>` : '').join(''); });
      pinta(el, '.df-c', `${bigText(String(m.enc.length))}<small>/ ${Zs.length} ${esc(TX('diferencias'))}</small>`);
      if (anim) ev.forEach(e => { if (['encuentra', 'muestra', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'todas') { tocar('todas'); confetti(); } });
    }
  };

  /* 12. Mapa */
  RENDER.mapa = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin lugares'); const h = reg.h - 90, w = Math.min(reg.w, h * 1.35);
      Z.innerHTML = `<div class="mp" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px"><div class="mp-t"></div><div class="mp-m" style="width:${w}px;height:${h}px"><div class="mp-p"></div></div></div>`; this.el = Z.querySelector('.mp'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, el = this.el, M = el.querySelector('.mp-m'), u = recursoUrl(it.mapa || R().mapa), km = num(R().escalaKm);
      M.style.backgroundImage = u ? `url('${u}')` : ''; M.classList.toggle('sin', !u);
      pinta(el, '.mp-t', `<small>${esc(TX('¿Dónde está…?'))}</small> <b>${esc(it.lugar || '')}</b>`);
      const marcas = Object.entries(m.marcas).map(([j, [x, y]]) => { const d = Math.hypot(x - num(it.x), y - num(it.y)), gana = m.fase === 'revelado' && m.ganadores.includes(Number(j));
        return `<i class="mp-j ${gana ? 'gana' : ''}" style="left:${x}%;top:${y}%;--c:${esc(jColor(+j))}"><span>${esc(jNombre(+j))}${m.fase === 'revelado' && km ? ` · ${Math.round(d / 100 * km)} km` : ''}</span></i>${m.fase === 'revelado' ? `<svg class="mp-l"><line x1="${x}%" y1="${y}%" x2="${num(it.x)}%" y2="${num(it.y)}%" stroke="${esc(jColor(+j))}"/></svg>` : ''}`; }).join('');
      M.querySelector('.mp-p').innerHTML = marcas + (m.fase === 'revelado' ? `<i class="mp-ok" style="left:${num(it.x)}%;top:${num(it.y)}%"><span>${esc(it.lugar || '')}</span></i>` : '');
      if (anim) ev.forEach(e => { if (['marca', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'revela') { tocar('revela'); later(() => { tocar('ganador'); confetti(); }, 900); } });
      suspense(anim && m.fase === 'marcando' && Object.keys(m.marcas).length === js().length && js().length > 0); if (m.fase !== 'marcando') suspense(false);
    }
  };

  /* 14–16. Audio: voz, intro musical y sonido misterioso. Suena en esta salida (la de vMix u OBS). */
  const SILENCIO = /[?&](mute=1|preview=1|editar=1)/.test(location.search);
  let AC = null, sonando = null; const bufs = {};
  const ac = () => { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } if (AC && AC.state === 'suspended') AC.resume(); return AC; };
  async function buffer(url) { if (bufs[url]) return bufs[url]; const a = ac(); if (!a) return null; bufs[url] = fetch(url).then(r => r.arrayBuffer()).then(b => new Promise((ok, ko) => a.decodeAudioData(b, ok, ko))).catch(() => null); return bufs[url]; }
  function pararAudio(f = .25) { const s = sonando; sonando = null; if (!s) return; try { const t = AC.currentTime; s.g.gain.cancelScheduledValues(t); s.g.gain.setValueAtTime(s.g.gain.value, t); s.g.gain.linearRampToValueAtTime(0, t + f); s.src.stop(t + f + .05); } catch (e) { /* el sonido ya había parado */ } }
  async function tocarAudio(url, { desde = 0, dur = 0, velocidad = 1, filtro = null } = {}) {
    if (SILENCIO || !url) return; pararAudio(.08); const b = await buffer(url), a = ac(); if (!b || !a) return;
    const src = a.createBufferSource(), g = a.createGain(); src.buffer = b; src.playbackRate.value = velocidad; let nodo = src;
    if (filtro) { const f = a.createBiquadFilter(); f.type = filtro.tipo; f.frequency.value = filtro.f; f.Q.value = filtro.q || 1; nodo.connect(f); nodo = f; }
    const vol = (C().tema.volumen != null ? C().tema.volumen : .8) * ((P.ST && P.ST.audio && P.ST.audio.general) ?? 1); g.gain.value = vol; nodo.connect(g).connect(a.destination);
    const t = a.currentTime; src.start(t, Math.max(0, desde), dur > 0 ? dur * velocidad : undefined);
    if (dur > 0) { g.gain.setValueAtTime(vol, t + Math.max(0, dur - .12)); g.gain.linearRampToValueAtTime(0, t + dur); }
    sonando = { src, g };
  }
  const audioQuiz = tipo => ({
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin audios'); this.rep = null;
      Z.innerHTML = caja(reg, 1400, 'au', 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px') + `<div class="au-o"><div class="au-f"></div>${Array.from({ length: 28 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div><div class="au-p"></div><div class="au-r"></div></div>`; this.el = Z.querySelector('.au'); },
    plan(m, it) {
      const r = R(), tot = this.pasos(r), k = tot > 1 ? m.paso / (tot - 1) : 1;
      if (tipo === 'intro') { const D = String(r.duraciones || '1,2,4,8').split(/[,;\s]+/).map(Number).filter(x => x > 0); return { desde: num(it.inicio), dur: m.resuelto ? num(r.segResolver, 15) : D[Math.min(m.paso, D.length - 1)] || 2 }; }
      if (tipo === 'voz' && !m.resuelto) { const e = r.efecto || 'rapida'; if (e === 'rapida') return { velocidad: 1.9 - .9 * k }; if (e === 'grave') return { velocidad: .55 + .45 * k }; return { filtro: { tipo: 'bandpass', f: 1200, q: 6 - 5.5 * k } }; }
      return {};
    },
    pasos(r) { return Math.max(1, String(r.duraciones || '').split(/[,;\s]+/).filter(Boolean).length || num(r.pasos, 4)); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, el = this.el, tot = this.pasos(R()), img = recursoUrl(it.imagen);
      const F = el.querySelector('.au-f'); F.style.backgroundImage = m.resuelto && img ? `url('${img}')` : ''; F.classList.toggle('on', !!(m.resuelto && img));
      pinta(el, '.au-p', m.resuelto ? '' : `${'<i class="on"></i>'.repeat(m.paso + 1)}${'<i></i>'.repeat(Math.max(0, tot - m.paso - 1))}`);
      pinta(el, '.au-r', m.resuelto ? `<span class="script" style="font-size:64px">${esc(it.respuesta || '')}</span>` : `<span class="au-q">${esc(TX(tipo === 'intro' ? '¿Qué canción es?' : tipo === 'voz' ? '¿De quién es esta voz?' : '¿Qué suena?'))}</span>`);
      if (this.rep === null) this.rep = m.reproduccion; // al cargar no suena nada
      if (anim && m.reproduccion !== this.rep) { this.rep = m.reproduccion; if (m.parado) pararAudio(); else { const u = recursoUrl(it.audio); el.classList.add('suena'); clearTimeout(this.t); this.t = setTimeout(() => el.classList.remove('suena'), ((this.plan(m, it).dur || 6) * 1000)); tocarAudio(u, this.plan(m, it)); } }
      if (anim) ev.forEach(e => { if (e.tipo === 'resuelto') { tocar('resuelto'); confetti(); } if (e.tipo === 'fallo') { tocar('fallo'); shake(); } if (e.tipo === 'cambio') { pararAudio(); tocar('cambio'); } });
    }
  });
  RENDER.voz = audioQuiz('voz'); RENDER.intro = audioQuiz('intro'); RENDER.sonido = audioQuiz('sonido');

  /* 17. Cajas */
  RENDER.cajas = {
    build(Z, reg, ctx) { const V = (ctx.episodio.contenido.items || []).map(x => num(x.valor)).slice(0, 24); this.v = V.length < 2; if (this.v) return vacio(Z, 'Pon al menos dos cajas'); this.V = V;
      const orden = V.map((v, i) => i).sort((a, b) => V[a] - V[b]), mitad = Math.ceil(orden.length / 2), r = ctx.reglas, fmt = v => (r.prefijo || '') + fmtNum(v, v % 1 ? 2 : 0) + (r.sufijo || ''); this.fmt = fmt;
      const col = L => `<div class="cj-v">${L.map(i => `<div data-v="${i}">${esc(fmt(V[i]))}</div>`).join('')}</div>`;
      const cols = V.length <= 12 ? 4 : 6;
      Z.innerHTML = `<div class="cj" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px">${col(orden.slice(0, mitad))}<div class="cj-g" style="grid-template-columns:repeat(${cols},1fr)">${V.map((v, i) => `<div class="cj-c" data-i="${i}"><b>${i + 1}</b><span></span></div>`).join('')}</div>${col(orden.slice(mitad))}<div class="cj-o"></div></div>`;
      this.el = Z.querySelector('.cj'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, el = this.el, V = this.V;
      $$('.cj-c', el).forEach(c => { const i = +c.dataset.i, ab = m.abiertas.includes(i); c.classList.toggle('abierta', ab); c.classList.toggle('propia', i === m.propia); c.querySelector('span').textContent = ab ? this.fmt(V[m.reparto[i]]) : ''; });
      const fuera = new Set(m.abiertas.map(i => m.reparto[i])); $$('.cj-v div', el).forEach(d => d.classList.toggle('fuera', fuera.has(+d.dataset.v) && !(m.fin && m.abiertas.includes(m.propia) && m.reparto[m.propia] === +d.dataset.v)));
      const O = el.querySelector('.cj-o'), txt = m.oferta !== null ? `<small>${esc(TX('La banca ofrece'))}</small>${bigText(this.fmt(m.oferta))}` : m.trato !== null ? `<small>${esc(TX('¡Trato!'))}</small>${bigText(this.fmt(m.trato))}` : (m.fin && m.abiertas.includes(m.propia)) ? `<small>${esc(TX('En su caja había'))}</small>${bigText(this.fmt(V[m.reparto[m.propia]]))}` : '';
      O.classList.toggle('on', !!txt); if (txt) O.innerHTML = txt;
      if (anim) ev.forEach(e => { if (['elige', 'llama', 'noTrato', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'abre') { tocar('abre'); chispasEn(el.querySelector(`.cj-c[data-i="${e.i}"]`), 5); const alto = e.v >= Math.max(...V) * 0.5; if (alto) shake(); } if (e.tipo === 'trato' || e.tipo === 'final') { tocar(e.tipo); confetti(); } });
      suspense(anim && m.oferta !== null); if (m.oferta === null) suspense(false);
    }
  };

  /* 18. Bomba */
  RENDER.bomba = {
    build(Z, reg, ctx) { Z.innerHTML = caja(reg, 1600, 'bo') + '<div class="bo-b"><div class="bo-m"><i></i></div><div class="bo-c">💣</div><div class="bo-n"></div></div><div class="hex bo-q"><span></span></div><div class="bo-js"></div></div>'; this.el = Z.querySelector('.bo'); },
    apply(st, ev, anim) {
      const m = st.mod, it = items()[m.idx] || {}, el = this.el; el.classList.toggle('corre', m.corriendo); el.classList.toggle('boom', m.explotado >= 0);
      pinta(el, '.bo-n', m.explotado >= 0 ? `¡${esc(TX('Le explota a'))} ${esc(jNombre(m.explotado))}!` : `${esc(TX('La tiene'))} <b style="color:${esc(jColor(m.portador))}">${esc(jNombre(m.portador))}</b>`);
      el.querySelector('.bo-q span').textContent = m.explotado >= 0 ? '💥' : (m.corriendo || m.restante > 0 ? it.pregunta || '' : TX('¿Preparados?'));
      pinta(el, '.bo-js', js().map((j, i) => `<div class="bo-j ${i === m.portador ? 'tiene' : ''} ${i === m.explotado ? 'boom' : ''}" style="--c:${esc(j.color || '#888')}">${esc(j.nombre || '')}</div>`).join(''));
      clearInterval(this.tic); if (m.corriendo && anim !== false) { let k = 0; this.tic = setInterval(() => { if (!P.ST || !P.ST.mod.corriendo) return clearInterval(this.tic); tocar('tiempoAviso', { k: k++ % 4 }); }, 1000); }
      if (anim) ev.forEach(e => { if (['enciende', 'pasa', 'fallo', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'explota') { tocar('explota'); shake(); later(shake, 200); later(confetti, 300); } });
    }
  };

  /* 19. Tres en raya */
  RENDER.tresenraya = {
    build(Z, reg, ctx) { const n = (ctx.episodio.contenido.items || []).length; this.v = n < 9 || (ctx.episodio.jugadores || []).length < 2; if (this.v) return vacio(Z, 'Hacen falta 9 preguntas y dos jugadores');
      const s = Math.min(reg.h, 760), cs = s / 3;
      Z.innerHTML = `<div class="tr" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px"><div class="tr-js"></div><div class="tr-t" style="width:${s}px;height:${s}px">${Array.from({ length: 9 }, (_, i) => `<div class="tr-c" data-i="${i}" style="width:${cs - 14}px;height:${cs - 14}px"><small></small><b></b></div>`).join('')}<svg class="tr-l" viewBox="0 0 3 3"><line/></svg></div><div class="hex tr-q"><span></span></div></div>`; this.el = Z.querySelector('.tr'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, el = this.el, IT = items(), sim = ['✕', '◯'];
      $$('.tr-c', el).forEach(c => { const i = +c.dataset.i, v = m.c[i]; c.querySelector('small').textContent = v < 0 ? (IT[i] || {}).tema || '' : ''; c.querySelector('b').textContent = v >= 0 ? sim[v] : ''; c.style.setProperty('--c', v >= 0 ? jColor(v) : 'transparent'); c.classList.toggle('abierta', i === m.abierta); c.classList.toggle('puesta', v >= 0); });
      pinta(el, '.tr-js', [0, 1].map(k => `<div class="tr-j ${k === m.t && m.ganador < 0 ? 'act' : ''} ${k === m.ganador ? 'gana' : ''}" style="--c:${esc(jColor(k))}"><b>${sim[k]}</b>${esc(jNombre(k))}</div>`).join(''));
      const Q = el.querySelector('.tr-q'); Q.classList.toggle('on', m.abierta >= 0); if (m.abierta >= 0) Q.querySelector('span').textContent = (IT[m.abierta] || {}).pregunta || '';
      const L = el.querySelector('.tr-l line'); if (m.linea) { const p = i => [i % 3 + .5, Math.floor(i / 3) + .5]; const [a, b] = [p(m.linea[0]), p(m.linea[2])]; Object.entries({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] }).forEach(([k, v]) => L.setAttribute(k, v)); L.style.stroke = jColor(m.ganador); el.querySelector('.tr-l').classList.add('on'); } else el.querySelector('.tr-l').classList.remove('on');
      if (anim) ev.forEach(e => { if (['abre', 'ficha', 'fallo'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'ficha') chispasEn(el.querySelector(`.tr-c[data-i="${e.i}"]`), 6); if (e.tipo === 'fallo') shake(); if (e.tipo === 'raya') { tocar('raya'); confetti(); } if (e.tipo === 'empate') { tocar('empate'); bannerTexto(TX('¡Tablas!')); } });
    }
  };

  /* 20. Hundir la flota (los barcos se colocan con web/compartido.js, igual que en el servidor) */
  RENDER.flota = {
    build(Z, reg, ctx, st) { const T = st && st.mod && st.mod.tablero, { L, B } = T ? { L: T.L, B: [] } : colocarBarcos(ctx.reglas); this.L = L; this.B = B; /* T: vista pública (3.16), sin la semilla */ const s = Math.min(reg.h, 780), cs = s / L;
      Z.innerHTML = `<div class="fl" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px"><div class="fl-t" style="width:${s}px;height:${s}px;grid-template-columns:repeat(${L},1fr)">${Array.from({ length: L * L }, (_, c) => `<div class="fl-c" data-c="${c}"><span>${String.fromCharCode(65 + Math.floor(c / L))}${c % L + 1}</span></div>`).join('')}</div><div class="fl-z"><div class="fl-b"></div><div class="hex fl-q"><span></span></div><div class="fl-d"></div></div></div>`; this.el = Z.querySelector('.fl'); },
    apply(st, ev, anim) {
      const m = st.mod, el = this.el, it = items()[m.idx] || {}, T = m.tablero;
      // Con la vista pública solo se sabe el tamaño de cada barco, si está hundido y, al final, dónde estaba
      const B = T ? T.barcos.map(b => b.celdas || Array.from({ length: b.largo }, () => -1)) : this.B, hund = b => T ? T.barcos[B.indexOf(b)].hundido : b.every(c => m.tiros[c] === 'h');
      $$('.fl-c', el).forEach(d => { const c = +d.dataset.c, t = m.tiros[c], barco = B.some(b => b.includes(c)), n = 'fl-c' + (t === 'a' ? ' agua' : t === 't' ? ' tocado' : t === 'h' ? ' hundido' : m.fin && barco ? ' barco' : ''); if (d.className !== n) d.className = n; }); // 3.17 (PL-037): solo si cambia
      // 3.17 (PL-026): la leyenda dice qué es y cuántos quedan; los hundidos, tachados
      const quedan = B.filter(b => !hund(b)).length;
      pinta(el, '.fl-b', `<span class="fl-bt">${esc(TX('Barcos'))} <small>${quedan}/${B.length}</small></span>` + B.map(b => `<div class="${hund(b) ? 'hundido' : ''}">${'<i></i>'.repeat(b.length)}</div>`).join(''));
      el.querySelector('.fl-q span').textContent = m.fin ? TX('¡Flota hundida!') : it.pregunta || '';
      pinta(el, '.fl-d', m.disparos > 0 && !m.fin ? `🎯 ${m.disparos} ${esc(TX(m.disparos === 1 ? 'disparo' : 'disparos'))}` : '');
      if (anim) ev.forEach(e => { if (['disparo', 'agua', 'fallo', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'tocado') { tocar('tocado'); shake(); chispasEn(el.querySelector(`.fl-c[data-c="${e.c}"]`), 6); } if (e.tipo === 'hundido') { tocar('hundido'); bannerTexto(TX('¡Hundido!')); } if (e.tipo === 'fin') { tocar('fin'); confetti(); } });
    }
  };

  /* 21. Escalera de riesgo */
  RENDER.riesgo = {
    build(Z, reg, ctx) { const E = String(ctx.reglas.escalones || '').split(/[,;\s]+/).map(Number).filter(x => isFinite(x) && x > 0); this.E = E; const h = Math.min(70, (reg.h - 20) / Math.max(1, E.length) - 6);
      Z.innerHTML = `<div class="rg" style="left:${reg.x}px;top:${reg.y}px;width:${reg.w}px;height:${reg.h}px"><div class="rg-e">${E.slice().reverse().map((v, k) => `<div data-n="${E.length - k}" style="height:${h}px">${esc(fmtNum(v))}</div>`).join('')}</div><div class="rg-z"><div class="rg-bote"></div><div class="hex rg-q"><span></span></div><div class="rg-u"></div></div></div>`; this.el = Z.querySelector('.rg'); },
    apply(st, ev, anim) {
      const m = st.mod, el = this.el, it = items()[m.idx] || {}, bote = this.E[m.nivel - 1] || 0, j = (st.marcador || {}).turno;
      $$('.rg-e div', el).forEach(d => { const n = +d.dataset.n; d.classList.toggle('hecho', n <= m.nivel); d.classList.toggle('sig', n === m.nivel + 1); });
      pinta(el, '.rg-bote', `<small>${esc(TX('Bote'))}${j >= 0 && js()[j] ? ' · ' + esc(jNombre(j)) : ''}</small>${bigText(fmtNum(bote))}`);
      el.querySelector('.rg-q span').textContent = it.pregunta || '';
      pinta(el, '.rg-u', m.ultimo ? (m.ultimo.tipo === 'planta' ? `✓ ${esc(TX('Se guarda'))} ${fmtNum(m.ultimo.v)}` : `✗ ${esc(TX('Pierde'))} ${fmtNum(m.ultimo.v)}`) : '');
      if (anim) ev.forEach(e => { if (['sube', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'sube') chispasEn(el.querySelector(`.rg-e div[data-n="${e.nivel}"]`), 6); if (e.tipo === 'planta' || e.tipo === 'tope') { tocar(e.tipo); confetti(); } if (e.tipo === 'pierde') { tocar('pierde'); shake(); } });
      suspense(anim && m.nivel >= 3); if (m.nivel < 3) suspense(false);
    }
  };

  /* 22. Dados */
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const dado = (v, k) => `<div class="dd-d" style="--k:${k}">${Array.from({ length: 9 }, (_, i) => `<i class="${(PIPS[v] || []).includes(i) ? 'on' : ''}"></i>`).join('')}</div>`;
  RENDER.dados = {
    build(Z, reg) { Z.innerHTML = caja(reg, 1500, 'dd', 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px') + '<div class="dd-ds"></div><div class="dd-v"></div><div class="hex dd-q"><span></span></div><div class="dd-r"></div></div>'; this.el = Z.querySelector('.dd'); this.n = -1; },
    apply(st, ev, anim) {
      const m = st.mod, el = this.el, it = items()[m.idx] || {}, r = R(), caras = {}; String(r.caras || '').split(/[,;\n]/).forEach(p => { const x = /^\s*([1-6])\s*[=:]\s*(.+)$/.exec(p); if (x) caras[x[1]] = x[2].trim(); });
      const D = el.querySelector('.dd-ds'), tiro = anim && ev.some(e => e.tipo === 'tirada');
      const final = () => { D.innerHTML = (m.tirada.length ? m.tirada : [6, 6].slice(0, Math.max(1, Math.min(3, num(r.dados, 2))))).map(dado).join(''); D.classList.remove('rueda'); pinta(el, '.dd-v', m.tirada.length ? `${caras[m.tirada[0]] ? `<small>${esc(caras[m.tirada[0]])}</small>` : ''}${bigText(String(m.valor))}<small>${esc(TX('puntos'))}</small>` : ''); el.querySelector('.dd-q').classList.toggle('oculto', m.fase === 'tirar' || m.idx < 0); el.querySelector('.dd-q span').textContent = it.pregunta || ''; };
      if (tiro) { D.classList.add('rueda'); let k = 0; const t = setInterval(() => { D.innerHTML = m.tirada.map(() => dado(1 + Math.floor(Math.random() * 6), 0)).join(''); if (++k > 12) { clearInterval(t); final(); tocar('pregunta'); } }, 90); el.querySelector('.dd-q').classList.add('oculto'); pinta(el, '.dd-v', ''); tocar('tirada'); }
      else final();
      pinta(el, '.dd-r', m.fase === 'resuelta' ? `<span class="script" style="font-size:52px">${esc(it.respuesta || '')}</span>` : '');
      if (anim) ev.forEach(e => { if (e.tipo === 'acierto') { tocar('acierto'); confetti(); } if (e.tipo === 'fallo') { tocar('fallo'); shake(); } });
    }
  };

  /* 23. Encuesta en directo */
  RENDER.encuesta = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin encuestas'); Z.innerHTML = caja(reg, 1500, 'en', 'display:flex;flex-direction:column;justify-content:center;gap:24px') + '<div class="hex en-q"><span></span></div><div class="en-b"></div><div class="en-js"></div><div class="en-qr"></div></div>'; this.el = Z.querySelector('.en'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, op = lineas(it.opciones).slice(0, 6), el = this.el, rev = m.fase === 'revelada', V = st.votacion || {};
      el.querySelector('.en-q span').textContent = it.pregunta || '';
      const tot = rev ? m.total : V.total || 0, votos = rev ? m.votos || [] : V.votos || [];
      pinta(el, '.en-b', op.map((o, i) => { const p = tot ? Math.round(1000 * (votos[i] || 0) / tot) / 10 : 0; return `<div class="en-o ${i === 0 ? 'clave' : ''}"><span>${esc(o)}</span><div><i style="width:${rev ? p : 0}%"></i></div><b>${rev ? p + ' %' : ''}</b></div>`; }).join('') + `<div class="en-t">${m.fase === 'votando' ? `● ${esc(TX('Votando'))}: ${tot}` : tot ? `${tot} ${esc(TX('votos'))}` : ''}</div>`);
      pinta(el, '.en-qr', qrVotar(m.fase === 'votando'));
      pinta(el, '.en-js', js().map((j, i) => m.apuestas[i] === undefined ? '' : `<div class="en-j ${rev && m.ganadores.includes(i) ? 'gana' : ''}" style="--c:${esc(j.color || '#888')}"><span>${esc(j.nombre || '')}</span><b>${esc(String(m.apuestas[i]))} %</b>${rev ? `<small>${(m.apuestas[i] - m.real > 0 ? '+' : '') + (Math.round((m.apuestas[i] - m.real) * 10) / 10)}</small>` : ''}</div>`).join(''));
      if (anim) ev.forEach(e => { if (['abre', 'cierra', 'apuesta', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'revela') { tocar('revela'); later(confetti, 900); } });
    }
  };

  /* 24. El público contra el concursante */
  RENDER.publico = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin preguntas'); Z.innerHTML = caja(reg, 1560, 'pq pu', 'justify-content:center') + '<div class="pu-m"></div><div class="hex preg"><span></span></div><div class="opts"></div><div class="pu-r"></div><div class="pu-qr"></div></div>'; this.el = Z.querySelector('.pu'); this.idx = -1; },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, q = items()[m.idx] || {}, el = this.el, op = ['a', 'b', 'c', 'd'].filter(k => String(q[k] || '').trim()), ok = q.correcta || 'a', j = (st.marcador || {}).turno;
      if (m.idx !== this.idx) { this.idx = m.idx; el.querySelector('.opts').innerHTML = op.map(k => `<div class="hex opt" data-k="${k}"><b>${k.toUpperCase()}</b><span>${esc(q[k])}</span><em></em></div>`).join(''); }
      el.querySelector('.preg').classList.toggle('oculto', m.fase === 'oculta'); el.querySelector('.preg span').textContent = q.pregunta || '';
      const U = m.ult, tot = U ? U.total : 0;
      $$('.opt', el).forEach((o, i) => { const k = o.dataset.k; o.classList.toggle('oculto', m.fase === 'oculta'); o.classList.toggle('elegida', m.elegida === k && m.fase !== 'revelada'); o.classList.toggle('ok', m.fase === 'revelada' && k === ok); o.classList.toggle('mal', m.fase === 'revelada' && k === m.elegida && k !== ok); o.querySelector('em').textContent = U && tot ? Math.round(100 * (U.votos[i] || 0) / tot) + ' %' : ''; });
      pinta(el, '.pu-m', `<div style="--c:${esc(j >= 0 ? jColor(j) : C().tema.colores.neon)}"><span>${esc(j >= 0 ? jNombre(j) : TX('Concursante'))}</span>${bigText(String(m.marcador[0]))}</div><i>VS</i><div style="--c:${esc(C().tema.colores.oro)}"><span>${esc(TX('Público'))}</span>${bigText(String(m.marcador[1]))}</div>`);
      pinta(el, '.pu-qr', qrVotar(m.fase === 'abierta' || m.fase === 'elegida'));
      pinta(el, '.pu-r', U ? `${esc(TX('Acierta el público'))}: <b>${U.pct} %</b>` : m.fase !== 'oculta' ? `● ${esc(TX('El público está votando'))}` : '');
      if (anim) ev.forEach(e => { if (['pregunta', 'elegida', 'cambio', 'revela'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'ganaConcursante' || e.tipo === 'ganaPublico') later(() => { tocar(e.tipo); chispasEn(el.querySelector('.pu-m'), 10); }, 700); });
      suspense(anim && m.fase === 'elegida'); if (m.fase !== 'elegida') suspense(false);
    }
  };

  /* 25. Mímica o dibujo */
  RENDER.mimica = {
    build(Z, reg, ctx) { this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin palabras'); Z.innerHTML = caja(reg, 1400, 'mi', 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:30px') + '<div class="mi-a"></div><div class="mi-c"></div><div class="hex mi-p"><span></span></div></div>'; this.el = Z.querySelector('.mi'); },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, el = this.el;
      pinta(el, '.mi-a', `<small>${esc(TX('Actúa'))}</small><b style="--c:${esc(jColor(m.actor))}">${esc(jNombre(m.actor))}</b>`);
      pinta(el, '.mi-c', esc(it.categoria || ''));
      const P2 = el.querySelector('.mi-p'); P2.classList.toggle('desvelada', m.fase === 'acertada' || m.fase === 'pasada'); P2.querySelector('span').textContent = m.fase === 'acertada' || m.fase === 'pasada' ? it.palabra || '' : '? ? ?';
      if (anim) ev.forEach(e => { if (['empieza', 'pasa', 'cambio'].includes(e.tipo)) tocar(e.tipo); if (e.tipo === 'acierto') { tocar('acierto'); confetti(); } });
    }
  };

  /* 3.13 · Cuanto más rara, mejor: cada respuesta baja a su profundidad (100 puntos = 1000 m) */
  const rRara = t => lineas(t).map(l => { const m = /^(.*?)(?:\s*[=:|]\s*|\s+)(\d{1,4})\s*$/.exec(l); return m ? { r: m[1].trim(), p: Number(m[2]) } : { r: l.trim(), p: 10 }; }).filter(x => x.r).slice(0, 40);
  const NIV = [10, 25, 50, 75, 100], nivR = p => NIV.reduce((a, b) => Math.abs(b - p) < Math.abs(a - p) ? b : a, 10);
  const NOM_NIV = { 10: 'Superficie', 25: '250 m', 50: '500 m', 75: '750 m', 100: 'Abismo · 1000 m' };
  RENDER.rara = {
    build(Z, reg, ctx) {
      this.v = !(ctx.episodio.contenido.items || []).length; if (this.v) return vacio(Z, 'Sin preguntas');
      Z.innerHTML = caja(reg, 1640, 'rr') + `<div class="hex rr-q"><span></span></div><div class="rr-mar">${NIV.map((n, k) => `<div class="rr-b" data-n="${n}" style="--k:${k}"><div class="rr-lab"><b>${n}</b><span>${esc(TX(NOM_NIV[n]))}</span></div><div class="rr-ch"></div></div>`).join('')}<i class="rr-burbujas"></i></div><div class="rr-pie"></div></div>`;
      this.el = Z.querySelector('.rr'); this.reg = reg; this.idx = -1; this.vistas = new Set();
    },
    apply(st, ev, anim) {
      if (this.v) return; const m = st.mod, it = items()[m.idx] || {}, L = rRara(it.respuestas), el = this.el;
      if (m.idx !== this.idx) { this.idx = m.idx; this.vistas = new Set(); el.querySelector('.rr-q span').textContent = it.pregunta || ''; $$('.rr-ch', el).forEach(c => c.innerHTML = ''); }
      const dichas = new Map(m.dichas.map(d => [d.i, d])), nuevas = ev.filter(e => e.tipo === 'acierto').map(e => e.i);
      // fichas: dichas siempre; al terminar, también las que nadie dijo (apagadas)
      L.forEach((x, i) => {
        const d = dichas.get(i), ver = !!d || m.fase === 'fin', id = 'rr' + i; let ch = el.querySelector(`[data-rr="${i}"]`);
        if (!ver) { if (ch) ch.remove(); return; }
        if (!ch) { ch = document.createElement('div'); ch.className = 'rr-f'; ch.dataset.rr = i; el.querySelector(`.rr-b[data-n="${nivR(x.p)}"] .rr-ch`).appendChild(ch); if (anim && nuevas.includes(i)) { ch.classList.add('cae'); later(() => ch.classList.remove('cae'), 900); } }
        ch.classList.toggle('nadie', !d); ch.innerHTML = `<span>${esc(x.r.split('/')[0].trim())}</span><b>+${d ? d.p : x.p}</b>${d && d.quien ? `<small>${esc(d.quien)}</small>` : ''}`;
      });
      $$('.rr-ch', el).forEach(c => [...c.children].sort((a, b) => (+b.classList.contains('nadie') ? 0 : 1) - (+a.classList.contains('nadie') ? 0 : 1)).forEach(n => c.appendChild(n)));
      const total = m.dichas.reduce((a, d) => a + d.p, 0), hondo = m.dichas.reduce((a, d) => Math.max(a, (rRara(it.respuestas)[d.i] || {}).p || 0), 0);
      pinta(el, '.rr-pie', m.fase === 'lista' ? `<span>${esc(TX('Cuanto más rara la respuesta, más hondo y más puntos'))}</span>` : `<span>${esc(TX('Puntos'))} <b>${total}</b></span><span>${esc(TX('Lo más hondo'))} <b>${hondo * 10} m</b></span><span>${m.dichas.length} / ${L.length}</span>${m.fallos.length ? `<span class="rr-no">✕ ${esc(m.fallos[m.fallos.length - 1])}</span>` : ''}`);
      el.classList.toggle('fin', m.fase === 'fin');
      if (anim) ev.forEach(e => {
        if (['empieza', 'fin', 'cambio', 'repetida'].includes(e.tipo)) tocar(e.tipo);
        if (e.tipo === 'acierto') { const f = el.querySelector(`[data-rr="${e.i}"]`); tocar(e.p >= 75 * (num(R().multiplicador, 1) || 1) ? 'profunda' : 'acierto'); if (f) later(() => chispasEn(f, e.nivel >= 75 ? 18 : 8), 450); if (e.nivel >= 100) later(confetti, 500); }
        if (e.tipo === 'fallo') { tocar('fallo'); shake(); const no = el.querySelector('.rr-no'); if (no) { no.classList.remove('sale'); reflow(no); no.classList.add('sale'); } }
        if (e.tipo === 'repetida') bannerTexto(TX('Ya está dicha'));
      });
    }
  };
})();
