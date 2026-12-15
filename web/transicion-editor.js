/* PlatóLive 3.15 — editor de transiciones.
 *
 * Disposición: vista previa (centro), inspector hecho con formCampos (derecha) y línea de tiempo (abajo).
 * La lista de transiciones (izquierda) la pinta la página de la app.
 *
 * Decisiones:
 *  - Arrastre con Pointer Events (no el drag & drop de HTML5, que no da posición continua dentro de la misma zona ni
 *    funciona con el dedo). Delegación de eventos: un manejador por zona, no uno por rombo.
 *  - Los rombos se colocan con `transform: translateX` y, mientras se arrastra, solo se mueven los seleccionados:
 *    nada de repintar la línea entera (con 50 pistas y 2000 fotogramas va a 60 fps). Al soltar se repinta una vez.
 *  - Ajuste («snap») a fotograma siempre; además, a marcadores, punto de corte, cabezal y otros fotogramas
 *    (Mayús lo desactiva). Alt + arrastrar escala el tiempo de la selección.
 *  - Deshacer/rehacer con copias (JSON) de la transición antes de cada cambio, hasta 100.
 *  - La vista previa es un iframe de la salida real: la misma transicion-runtime.js que en el directo.
 *    Mensajes: editor → {tipo:'preview'|'seek'|'play'|'pausa'}; salida → {tipo:'listo'|'frameActual'|'fin'|'mezclador'}.
 *  - Ningún dato del usuario entra por innerHTML sin pasar por esc().
 */
(function (g) {
  'use strict';
  const E = () => g.PLTE;
  const ICONO = { visual: '◆', audio: '♪', mezclador: '⇄', capa: '▣' };
  const familia = e => /^steps/.test(e) ? 'saltos' : e === 'linear' ? 'lineal' : /1\.\d|-0\./.test(e) ? 'rebote' : 'suave';

  /** Dibujo de una curva de easing (SVG) para botones y para el editor de curvas. */
  function curvaSvg(easing, w = 46, h = 30) {
    const f = E().evaluarEasing(easing), pts = []; for (let i = 0; i <= 40; i++) pts.push([i / 40, f(i / 40)]);
    const ys = pts.map(p => p[1]), lo = Math.min(0, ...ys), hi = Math.max(1, ...ys), sy = y => h - 3 - (y - lo) / (hi - lo) * (h - 6);
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${(3 + p[0] * (w - 6)).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  }

  const ONDAS = new Map(); // url → Promise<{dur, picos[]}>
  /** Forma de onda precalculada (decodeAudioData en un OfflineAudioContext) y guardada en memoria. */
  function onda(url) {
    if (!ONDAS.has(url)) ONDAS.set(url, fetch(url).then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(1, 8000, 8000).decodeAudioData(b)).then(buf => {
      const d = buf.getChannelData(0), N = 160, paso = Math.max(1, Math.floor(d.length / N)), picos = [];
      for (let i = 0; i < N; i++) { let m = 0; for (let j = i * paso, f = Math.min(d.length, j + paso); j < f; j += 4) { const v = Math.abs(d[j]); if (v > m) m = v; } picos.push(m); }
      const mx = Math.max(0.01, ...picos); return { dur: buf.duration * 1000, picos: picos.map(p => p / mx) };
    }).catch(() => null));
    return ONDAS.get(url);
  }

  function montar(cont, o) {
    const esc = o.esc, PR = E().PROPIEDADES;
    const def = o.def; // objeto vivo dentro de P.transiciones
    ['pistas', 'keyframes', 'eventosAudio', 'eventosMezclador', 'marcadores', 'etiquetas'].forEach(k => { def[k] = def[k] || []; });
    const S = { ms: 0, sel: new Set(), foco: null, zoom: 0, play: false, scroll: 0, sesion: 'tr' + Math.random().toString(36).slice(2, 8), fondo: o.fondoInicial || '', probarMez: false, deshacer: [], rehacer: [], porta: null };
    const nid = p => E().nuevoId(p);
    const frame = () => 1000 / (def.fps || 50);
    const Q = t => E().cuantizar(t, def.fps || 50);

    cont.innerHTML = `
      <div class="te-cab tarj">
        <label class="c crece">Nombre<input id="teNom" maxlength="60"></label>
        <label class="c">Duración (ms)<input id="teDur" type="number" min="0" max="30000" step="20" style="width:100px"></label>
        <label class="c">Fotogramas/s<select id="teFps">${E().FPS_VALIDOS.map(f => `<option value="${f}">${f}</option>`).join('')}</select></label>
        <div class="fila" style="gap:6px;align-self:flex-end"><button class="peq" id="teUndo" title="Deshacer (Ctrl+Z)" aria-label="Deshacer">↶</button><button class="peq" id="teRedo" title="Rehacer (Ctrl+Mayús+Z)" aria-label="Rehacer">↷</button></div>
        <span class="te-ok" id="teOk" role="status"></span>
      </div>
      <div class="te-sup">
        <div class="te-visor">
          <div class="te-mon"><span class="rot">VISTA PREVIA</span><div class="prev"><iframe id="teIf" title="Vista previa de la transición"></iframe></div></div>
          <div class="te-trans fila">
            <button class="peq" id="teIni" title="Al principio (Inicio)" aria-label="Al principio">⏮</button><button class="oro" id="tePlay" title="Reproducir o pausar (Espacio)">▶ Reproducir</button>
            <span class="te-t num" id="teT"></span><span class="crece"></span>
            <label class="ch" title="Al reproducir, manda de verdad los cortes al mezclador (si no, solo se enseñan en la vista previa)"><input type="checkbox" id="teProbar"> Probar en mezclador</label>
            <label class="c" style="margin:0">Concurso de fondo<select id="teFondo"></select></label>
          </div>
        </div>
        <div class="tarj te-insp" id="teProp"></div>
      </div>
      <div class="tarj te-lt">
        <div class="fila te-herr">
          <button class="peq" id="teAddP">＋ Pista visual</button><button class="peq" id="teAddA">＋ Sonido</button><button class="peq" id="teAddM">＋ Corte de mezclador</button><button class="peq" id="teAddMk" title="Marcador en el cabezal (M)">＋ Marcador</button>
          <button class="peq" id="teDel" title="Borrar lo seleccionado (Supr)">Borrar</button>
          <span class="crece"></span><label class="fila ayuda" style="gap:6px;margin:0">Zoom <input type="range" id="teZoom" min="0" max="100" value="0" style="width:120px" title="También Ctrl + rueda sobre la línea"></label>
        </div>
        <div id="teRej"></div>
        <p class="ayuda" style="margin:8px 0 0">Doble clic o <b>K</b>: fotograma clave. Arrastra para mover (Mayús: sin imán; Alt: estirar el tiempo de la selección). Arrastra en vacío para seleccionar varios. <b>←/→</b> fotograma a fotograma, <b>Ctrl+C/V</b> copiar y pegar, <b>Ctrl+Z</b> deshacer.</p>
      </div>
      <div id="teAv"></div>`;
    const $ = s => cont.querySelector(s);

    /* ---------- deshacer / rehacer ---------- */
    const foto = () => JSON.stringify(def);
    function guardarDeshacer() { S.deshacer.push(foto()); if (S.deshacer.length > 100) S.deshacer.shift(); S.rehacer = []; pintaUndo(); }
    function volver(desde, hacia) {
      if (!desde.length) return; hacia.push(foto()); const d = JSON.parse(desde.pop());
      Object.keys(def).forEach(k => delete def[k]); Object.assign(def, d); // el mismo objeto sigue dentro de P.transiciones
      S.sel.clear(); S.foco = null; cambio(true, true); pintaCab(); pintaUndo();
    }
    const pintaUndo = () => { $('#teUndo').disabled = !S.deshacer.length; $('#teRedo').disabled = !S.rehacer.length; };
    $('#teUndo').onclick = () => volver(S.deshacer, S.rehacer); $('#teRedo').onclick = () => volver(S.rehacer, S.deshacer);

    /* ---------- cabecera ---------- */
    function pintaCab() { $('#teNom').value = def.nombre || ''; $('#teDur').value = def.duracionTotal; $('#teFps').value = String(def.fps || 50); }
    pintaCab();
    let tNom = null;
    $('#teNom').oninput = e => { if (!tNom) guardarDeshacer(); clearTimeout(tNom); tNom = setTimeout(() => { tNom = null; }, 800); def.nombre = e.target.value; cambio(false); if (o.alRenombrar) o.alRenombrar(); };
    const todos = () => [...def.keyframes, ...def.eventosAudio, ...def.eventosMezclador, ...def.marcadores];
    $('#teDur').onchange = e => { guardarDeshacer(); const D = Math.max(0, Math.min(30000, Q(Number(e.target.value) || 0))); def.duracionTotal = D; e.target.value = D; todos().forEach(x => { if (x.tiempoMs > D) x.tiempoMs = D; }); if (def.puntoDeCorteMs > D) def.puntoDeCorteMs = D; S.ms = Math.min(S.ms, D); cambio(); };
    $('#teFps').onchange = e => { guardarDeshacer(); def.fps = Number(e.target.value); todos().forEach(x => { x.tiempoMs = Q(x.tiempoMs); }); cambio(); };

    /* ---------- vista previa ---------- */
    const ifr = $('#teIf');
    const fondoUrl = () => { const ep = o.episodios.find(x => x.id === S.fondo); return `/salida/principal?transicion=1&sesion=${S.sesion}&demo=${encodeURIComponent(ep ? ep.plantillaId : '')}&episodio=${encodeURIComponent(ep ? ep.id : '')}`; };
    $('#teFondo').innerHTML = '<option value="">— Sin concurso —</option>' + o.episodios.map(x => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`).join('');
    if (!S.fondo && o.episodios[0]) S.fondo = o.episodios[0].id; $('#teFondo').value = S.fondo;
    $('#teFondo').onchange = e => { S.fondo = e.target.value; if (o.alFondo) o.alFondo(S.fondo); ifr.src = fondoUrl(); };
    $('#teProbar').onchange = e => { S.probarMez = e.target.checked; if (S.probarMez && o.toast) o.toast('Al reproducir, los cortes irán de verdad al mezclador'); };
    ifr.src = fondoUrl();
    const limpia = () => E().normalizar(def);
    const decir = m => { try { ifr.contentWindow.postMessage(m, location.origin); } catch (e) { /* la vista previa aún no está lista */ } };
    const enviarDef = () => decir({ tipo: 'preview', def: limpia(), tiempoMs: S.ms });
    function oir(ev) {
      if (!cont.isConnected) { removeEventListener('message', oir); return; } // se salió de la página
      if (ev.origin !== location.origin || ev.source !== ifr.contentWindow || !ev.data) return;
      const m = ev.data;
      if (m.tipo === 'listo') enviarDef();
      else if (m.tipo === 'frameActual') { S.ms = m.tiempoMs; pintaCabezal(); }
      else if (m.tipo === 'fin') { S.ms = m.tiempoMs; S.play = false; pintaCabezal(); pintaPlay(); }
      else if (m.tipo === 'mezclador' && S.play && S.probarMez && m.evento && o.probarMezclador) o.probarMezclador(m.evento);
    }
    addEventListener('message', oir);
    const seek = ms => { S.ms = Math.max(0, Math.min(def.duracionTotal, Math.round(ms))); if (S.play) { S.play = false; pintaPlay(); decir({ tipo: 'pausa' }); } decir({ tipo: 'seek', tiempoMs: S.ms }); pintaCabezal(); };
    const playPausa = () => { if (S.play) { S.play = false; decir({ tipo: 'pausa' }); } else { if (S.ms >= def.duracionTotal) S.ms = 0; S.play = true; enviarDef(); decir({ tipo: 'play', desde: S.ms }); } pintaPlay(); };
    const pintaPlay = () => { $('#tePlay').textContent = S.play ? '⏸ Pausa' : '▶ Reproducir'; };
    $('#tePlay').onclick = playPausa; $('#teIni').onclick = () => seek(0);

    /* ---------- línea de tiempo ---------- */
    const NOMBRE_COL = 190;
    const ancho = () => Math.max(400, ($('#teRej').clientWidth || 900) - NOMBRE_COL - 16);
    const pxms = () => ancho() / Math.max(500, def.duracionTotal) * (1 + S.zoom / 8);
    const X = ms => ms * pxms(), MS = px => px / pxms();
    const pistaDe = id => def.pistas.find(p => p.id === id);
    const filas = () => {
      const out = [];
      def.pistas.filter(p => p.tipo === 'visual').forEach(p => {
        const props = [...new Set(def.keyframes.filter(k => k.pistaId === p.id).map(k => k.propiedad))];
        out.push({ cab: true, p }); props.forEach(prop => out.push({ p, prop })); if (!props.length) out.push({ p, prop: null });
      });
      out.push({ audio: true }); out.push({ mez: true });
      return out;
    };
    const clave = (t, id) => t + ':' + id;
    const enSel = (t, id) => S.sel.has(clave(t, id));
    const item = k => { const i = k.indexOf(':'), t = k.slice(0, i), id = k.slice(i + 1); const l = t === 'k' ? def.keyframes : t === 'a' ? def.eventosAudio : t === 'm' ? def.eventosMezclador : t === 'mk' ? def.marcadores : null; return l ? l.find(x => x.id === id) : null; };
    const bloqueado = k => { if (!k.startsWith('k:')) return false; const it = item(k); const p = it && pistaDe(it.pistaId); return !!(p && p.bloqueada); };
    function regla(w) {
      const D = def.duracionTotal, pasos = [20, 40, 100, 200, 500, 1000, 2000, 5000, 10000], st = pasos.find(s => X(s) >= 64) || 10000;
      let h = ''; for (let t = 0; t <= D + 0.1; t += st) h += `<span class="te-mk" style="transform:translateX(${X(t)}px)">${t >= 1000 ? (t / 1000).toLocaleString('es-ES') + ' s' : t + ' ms'}</span>`;
      h += def.marcadores.map(m => `<b class="te-ev te-marca ${enSel('mk', m.id) ? 'sel' : ''}" data-k="mk:${esc(m.id)}" style="transform:translateX(${X(m.tiempoMs)}px);--c:${esc(m.color)}" title="${esc(m.nombre)} · ${m.tiempoMs} ms"></b>`).join('');
      if (def.puntoDeCorteMs != null) h += `<b class="te-ev te-corteb ${enSel('c', 'corte') ? 'sel' : ''}" data-k="c:corte" style="transform:translateX(${X(def.puntoDeCorteMs)}px)" title="Punto de corte · ${def.puntoDeCorteMs} ms"></b>`;
      return `<div class="te-regla" style="width:${w}px">${h}</div>`;
    }
    function pinta() {
      const w = X(def.duracionTotal) + 24, F = filas(), D = def.duracionTotal;
      const rombo = (t, it, cls, extra = '') => `<b class="te-ev ${cls} ${enSel(t, it.id) ? 'sel' : ''}" data-k="${t}:${esc(it.id)}" style="transform:translateX(${X(it.tiempoMs)}px)" ${extra}></b>`;
      const lineas = def.marcadores.map(m => `<i class="te-vl" style="transform:translateX(${X(m.tiempoMs)}px);--c:${esc(m.color)}"></i>`).join('') + (def.puntoDeCorteMs != null ? `<i class="te-vl te-corte" style="transform:translateX(${X(def.puntoDeCorteMs)}px)"></i>` : '');
      const cuerpo = F.map(f => {
        if (f.cab) return `<div class="te-fila te-cabp ${f.p.silenciada ? 'mudo' : ''}" style="width:${w}px"></div>`;
        if (f.audio) return `<div class="te-fila te-faudio" data-fila="audio" style="width:${w}px">${def.eventosAudio.map(a => `<i class="te-onda" data-onda="${esc(a.sonidoId)}" style="transform:translateX(${X(a.tiempoMs)}px)"></i>` + rombo('a', a, 'te-au', `title="${esc(a.sonidoId)} · ${a.tiempoMs} ms"`)).join('')}</div>`;
        if (f.mez) return `<div class="te-fila" data-fila="mez" style="width:${w}px">${def.eventosMezclador.map(a => rombo('m', a, 'te-mz', `title="${a.plataforma === 'obs' ? 'OBS' : 'vMix'} · ${esc(a.funcion)} ${esc(a.input || '')} · ${a.tiempoMs} ms"`)).join('')}</div>`;
        const kfs = def.keyframes.filter(k => k.pistaId === f.p.id && k.propiedad === f.prop).sort((a, b) => a.tiempoMs - b.tiempoMs);
        const tramos = kfs.slice(1).map((k, i) => `<i class="te-tramo te-${familia(kfs[i].easing)}" style="transform:translateX(${X(kfs[i].tiempoMs)}px);width:${X(k.tiempoMs - kfs[i].tiempoMs)}px"></i>`).join('');
        return `<div class="te-fila ${f.p.bloqueada ? 'bloq' : ''} ${f.p.silenciada ? 'mudo' : ''}" data-fila="kf" data-p="${esc(f.p.id)}" data-prop="${esc(f.prop || '')}" style="width:${w}px">${tramos}${kfs.map(k => rombo('k', k, 'te-kf', `title="${esc(PR[k.propiedad].nombre)}: ${esc(String(k.valor))} · ${k.tiempoMs} ms · ${esc(k.easing)}"`)).join('')}</div>`;
      }).join('');
      const nombres = F.map(f => {
        if (f.cab) return `<div class="te-n te-np ${S.foco === 'p:' + f.p.id ? 'sel' : ''}" data-selp="${esc(f.p.id)}"><span class="te-ico" aria-hidden="true">${f.p.objetivo === 'capa' ? ICONO.capa : ICONO.visual}</span><b title="${esc(f.p.nombre)}">${esc(f.p.nombre || 'Pista')}</b>
          <button class="peq te-tg ${f.p.bloqueada ? 'on' : ''}" data-lock="${esc(f.p.id)}" title="${f.p.bloqueada ? 'Desbloquear' : 'Bloquear'} la pista" aria-pressed="${!!f.p.bloqueada}">🔒</button><button class="peq te-tg ${f.p.silenciada ? 'on' : ''}" data-mute="${esc(f.p.id)}" title="${f.p.silenciada ? 'Volver a reproducir' : 'Silenciar'} la pista" aria-pressed="${!!f.p.silenciada}">◌</button><button class="peq" data-addprop="${esc(f.p.id)}" title="Animar otra propiedad" aria-label="Animar otra propiedad">＋</button></div>`;
        if (f.audio) return `<div class="te-n"><span class="te-ico" aria-hidden="true">${ICONO.audio}</span><span>Sonidos</span></div>`;
        if (f.mez) return `<div class="te-n"><span class="te-ico" aria-hidden="true">${ICONO.mezclador}</span><span>Mezclador (vMix / OBS)</span></div>`;
        return `<div class="te-n te-nprop"><span>${f.prop ? esc(PR[f.prop].nombre) + (PR[f.prop].gpu ? '' : ' <i class="ayuda" title="No va por la tarjeta gráfica">· cpu</i>') : '<i class="ayuda">sin animar: doble clic</i>'}</span></div>`;
      }).join('');
      $('#teRej').innerHTML = `<div class="te-grid" style="grid-template-columns:${NOMBRE_COL}px 1fr"><div class="te-nombres"><div class="te-nr"></div>${nombres}</div>
        <div class="te-scroll" id="teSc"><div class="te-int" style="width:${w}px">${regla(w)}<div class="te-cuerpo" style="width:${w}px">${cuerpo}${lineas}<i class="te-finl" style="transform:translateX(${X(D)}px)"></i></div><i class="te-cabezal" id="teCab"></i><i class="te-caja" id="teCaja" hidden></i></div></div></div>`;
      const sc = $('#teSc'); sc.scrollLeft = S.scroll; sc.onscroll = () => { S.scroll = sc.scrollLeft; };
      pintaCabezal(); pintaProp(); pintaAvisos(); ondas();
    }
    function ondas() { // formas de onda de los sonidos de la biblioteca (las de los sintetizados no se dibujan)
      cont.querySelectorAll('[data-onda^="rec:"]').forEach(el => {
        const u = o.recursoUrl && o.recursoUrl(el.dataset.onda.slice(4)); if (!u) return;
        onda(u).then(r => { if (!r || !el.isConnected) return; el.style.width = X(r.dur) + 'px'; el.innerHTML = `<svg viewBox="0 0 ${r.picos.length} 20" preserveAspectRatio="none" aria-hidden="true"><path d="${r.picos.map((p, i) => `M${i} ${(10 - p * 9).toFixed(2)}V${(10 + p * 9).toFixed(2)}`).join('')}" stroke="currentColor" stroke-width=".8"/></svg>`; });
      });
    }
    function pintaCabezal() { const c = $('#teCab'); if (c) c.style.transform = `translateX(${X(S.ms)}px)`; $('#teT').textContent = `${(S.ms / 1000).toFixed(2)} s / ${(def.duracionTotal / 1000).toFixed(2)} s · fot. ${Math.round(S.ms / frame())}`; }

    /** Imán: fotograma siempre; sin Mayús, también marcadores, corte, cabezal y otros fotogramas a menos de 8 px. */
    // 3.17 (PL-033): al arrastrar algo, el cabezal (que lo sigue) no cuenta como imán: si no, lo atrae a donde estaba
    function iman(t, ev, excluir, sinCabezal) {
      const r = Q(t); if (ev && ev.shiftKey) return r;
      const cand = [...(sinCabezal ? [] : [S.ms]), ...def.marcadores.map(m => m.tiempoMs), ...(def.puntoDeCorteMs != null ? [def.puntoDeCorteMs] : []), ...def.keyframes.filter(k => !excluir.has('k:' + k.id)).map(k => k.tiempoMs)];
      let mejor = null, dist = MS(8); for (const c of cand) { const d = Math.abs(c - t); if (d < dist) { dist = d; mejor = c; } }
      return mejor != null ? mejor : r;
    }
    function valorActual(p, prop, t) {
      const kfs = def.keyframes.filter(k => k.pistaId === p && k.propiedad === prop).sort((a, b) => a.tiempoMs - b.tiempoMs), P = PR[prop];
      if (P.tipo === 'color') return kfs.length ? (kfs.filter(k => k.tiempoMs <= t).pop() || kfs[0]).valor : P.def;
      return Math.round(E().valorEn(kfs, t, P.def) * 100) / 100;
    }
    function nuevoFotograma(p, prop, t) {
      guardarDeshacer();
      const k = { id: nid('k'), pistaId: p, tiempoMs: t, propiedad: prop, valor: valorActual(p, prop, t), easing: 'ease-in-out' };
      def.keyframes = def.keyframes.filter(x => !(x.pistaId === p && x.propiedad === prop && x.tiempoMs === t)); def.keyframes.push(k);
      S.sel = new Set([clave('k', k.id)]); S.foco = clave('k', k.id); cambio();
    }
    function quitarDuplicados() { // dos fotogramas de la misma propiedad en el mismo instante: se queda el seleccionado
      const vistos = new Map(); def.keyframes.forEach(k => { const c = k.pistaId + '|' + k.propiedad + '|' + k.tiempoMs, otro = vistos.get(c); if (!otro || enSel('k', k.id)) vistos.set(c, k); });
      def.keyframes = [...vistos.values()];
    }

    /* ---------- ratón y dedo: un solo manejador para toda la rejilla ---------- */
    // 3.17 (PL-034): mientras se arrastra o se mueve el cabezal, el fondo animado de la vista previa (ventanas, focos,
    // bombillas) se para: la vista previa va en el mismo proceso que el editor y le quitaba fotogramas
    $('#teRej').addEventListener('pointerdown', () => { decir({ tipo: 'pausaFondo', v: true }); addEventListener('pointerup', () => decir({ tipo: 'pausaFondo', v: false }), { once: true }); }, true);
    $('#teRej').addEventListener('pointerdown', ev => {
      const sc = $('#teSc'); if (!sc) return;
      const xEn = e => e.clientX - sc.getBoundingClientRect().left + sc.scrollLeft;
      const t = ev.target;
      if (t.closest('[data-lock]')) { const p = pistaDe(t.closest('[data-lock]').dataset.lock); guardarDeshacer(); p.bloqueada = !p.bloqueada; return cambio(); }
      if (t.closest('[data-mute]')) { const p = pistaDe(t.closest('[data-mute]').dataset.mute); guardarDeshacer(); p.silenciada = !p.silenciada; return cambio(); }
      if (t.closest('[data-addprop]')) return elegirPropiedad(t.closest('[data-addprop]').dataset.addprop);
      if (t.closest('[data-selp]')) { S.foco = 'p:' + t.closest('[data-selp]').dataset.selp; S.sel.clear(); return pinta(); }
      if (!t.closest('.te-int')) return;
      ev.preventDefault();
      const ev0 = t.closest('.te-ev');
      if (ev0) return arrastrar(ev, ev0, xEn);
      if (t.closest('.te-regla')) { // regla: arrastrar el cabezal
        seek(iman(MS(xEn(ev)), ev, new Set()));
        const mv = e => seek(iman(MS(xEn(e)), e, new Set())), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up); return;
      }
      // zona vacía: clic = mover el cabezal; arrastrar = seleccionar con un recuadro
      const x0 = xEn(ev), y0 = ev.clientY, caja = $('#teCaja'), base = ev.shiftKey ? new Set(S.sel) : new Set();
      const yRel = e => e.clientY - $('.te-int').getBoundingClientRect().top;
      const yIni = yRel(ev); let mov = false;
      const mv = e => {
        if (!mov && Math.abs(xEn(e) - x0) + Math.abs(e.clientY - y0) < 5) return; mov = true;
        const xa = Math.min(x0, xEn(e)), xb = Math.max(x0, xEn(e)), ya = Math.min(yIni, yRel(e)), yb = Math.max(yIni, yRel(e));
        Object.assign(caja.style, { transform: `translate(${xa}px, ${ya}px)`, width: (xb - xa) + 'px', height: (yb - ya) + 'px' }); caja.hidden = false;
        const ri = $('.te-int').getBoundingClientRect(), nueva = new Set(base);
        cont.querySelectorAll('.te-cuerpo .te-ev').forEach(b => { const r = b.getBoundingClientRect(), cx = r.left + r.width / 2 - ri.left, cy = r.top + r.height / 2 - ri.top; if (cx >= xa && cx <= xb && cy >= ya && cy <= yb) nueva.add(b.dataset.k); });
        S.sel = nueva; cont.querySelectorAll('.te-ev').forEach(b => b.classList.toggle('sel', S.sel.has(b.dataset.k)));
      };
      const up = () => {
        removeEventListener('pointermove', mv); removeEventListener('pointerup', up); caja.hidden = true;
        if (!mov) { if (!ev.shiftKey) { S.sel.clear(); S.foco = null; } seek(iman(MS(x0), ev, new Set())); cont.querySelectorAll('.te-ev').forEach(b => b.classList.toggle('sel', S.sel.has(b.dataset.k))); pintaProp(); }
        else { S.foco = S.sel.size === 1 ? [...S.sel][0] : null; pintaProp(); }
      };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
    $('#teRej').addEventListener('dblclick', ev => {
      const f = ev.target.closest('.te-fila'); if (!f || ev.target.closest('.te-ev')) return;
      const sc = $('#teSc'), t = Math.max(0, Math.min(def.duracionTotal, iman(MS(ev.clientX - sc.getBoundingClientRect().left + sc.scrollLeft), ev, new Set())));
      if (f.dataset.fila === 'audio') return nuevoSonido(t);
      if (f.dataset.fila === 'mez') return nuevoCorte(t);
      if (f.dataset.fila === 'kf') { const p = pistaDe(f.dataset.p); if (p && !p.bloqueada) nuevoFotograma(f.dataset.p, f.dataset.prop || 'opacidad', t); }
    });
    $('#teRej').addEventListener('wheel', ev => { // Ctrl + rueda: zoom alrededor del ratón
      if (!ev.ctrlKey || !$('#teSc')) return; ev.preventDefault();
      const sc = $('#teSc'), x = ev.clientX - sc.getBoundingClientRect().left, t = MS(x + sc.scrollLeft);
      S.zoom = Math.max(0, Math.min(100, S.zoom + (ev.deltaY < 0 ? 6 : -6))); $('#teZoom').value = S.zoom; pinta();
      $('#teSc').scrollLeft = S.scroll = Math.max(0, X(t) - x);
    }, { passive: false });

    function arrastrar(ev, b, xEn) {
      const k = b.dataset.k;
      if (k === 'c:corte') { // el punto de corte se arrastra solo
        const t0 = def.puntoDeCorteMs, x0 = xEn(ev); let mov = false; S.foco = 'c:corte'; S.sel = new Set([k]); pintaProp();
        const mv = e => { const t = Math.max(0, Math.min(def.duracionTotal, iman(t0 + MS(xEn(e) - x0), e, new Set(), true))); if (t === def.puntoDeCorteMs) return; if (!mov) guardarDeshacer(); mov = true; def.puntoDeCorteMs = t; cont.querySelectorAll('.te-corte, .te-corteb').forEach(x => { x.style.transform = `translateX(${X(t)}px)`; }); };
        const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (mov) cambio(); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up); return;
      }
      const yaSel = S.sel.has(k);
      if (ev.shiftKey && !yaSel) S.sel.add(k); else if (!yaSel) S.sel = new Set([k]);
      S.foco = S.sel.size === 1 ? k : (S.foco && S.sel.has(S.foco) ? S.foco : k);
      cont.querySelectorAll('.te-ev').forEach(x => x.classList.toggle('sel', S.sel.has(x.dataset.k))); pintaProp();
      const movibles = [...S.sel].filter(x => !bloqueado(x) && x !== 'c:corte').map(x => ({ k: x, it: item(x) })).filter(x => x.it);
      const ancla = item(k);
      if (!movibles.length || !ancla) return;
      const t0s = new Map(movibles.map(m => [m.k, m.it.tiempoMs])), x0 = xEn(ev), alt = ev.altKey;
      const minT = Math.min(...t0s.values()), maxT = Math.max(...t0s.values()), D = def.duracionTotal, els = new Map();
      movibles.forEach(m => els.set(m.k, cont.querySelectorAll(`[data-k="${CSS.escape(m.k)}"]`)));
      let mov = false;
      const mv = e => {
        const dx = xEn(e) - x0; if (!mov && Math.abs(dx) < 3) return;
        if (!mov) guardarDeshacer(); mov = true;
        if (alt && movibles.length > 1 && maxT > minT) { // estirar el tiempo de la selección desde su primer elemento
          const ref = t0s.get(k) === minT ? maxT : t0s.get(k), f = Math.max(0, (ref - minT + MS(dx)) / (ref - minT));
          movibles.forEach(m => { m.it.tiempoMs = Math.max(0, Math.min(D, Q(minT + (t0s.get(m.k) - minT) * f))); });
        } else {
          let dt = iman(t0s.get(k) + MS(dx), e, S.sel, true) - t0s.get(k);
          dt = Math.max(-minT, Math.min(D - maxT, dt)); // todo el bloque dentro de la transición
          movibles.forEach(m => { m.it.tiempoMs = Q(t0s.get(m.k) + dt); });
        }
        movibles.forEach(m => els.get(m.k).forEach(x => { x.style.transform = `translateX(${X(m.it.tiempoMs)}px)`; }));
        S.ms = ancla.tiempoMs; pintaCabezal();
      };
      const up = () => {
        removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
        if (mov) { quitarDuplicados(); cambio(); }
        else if (ev.shiftKey && yaSel) { S.sel.delete(k); pinta(); }
        else { if (!ev.shiftKey && S.sel.size > 1) { S.sel = new Set([k]); S.foco = k; cont.querySelectorAll('.te-ev').forEach(x => x.classList.toggle('sel', S.sel.has(x.dataset.k))); pintaProp(); } seek(ancla.tiempoMs); }
      };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    }

    /* ---------- añadir ---------- */
    function elegirPropiedad(p) {
      const pista = pistaDe(p); if (!pista || pista.bloqueada) return;
      const usadas = new Set(def.keyframes.filter(k => k.pistaId === p).map(k => k.propiedad));
      const libres = Object.keys(PR).filter(k => !usadas.has(k) && (k !== 'color' || pista.objetivo === 'capa'));
      o.elegir('¿Qué propiedad quieres animar?', libres.map(k => [k, PR[k].nombre + (PR[k].gpu ? '' : ' (sin tarjeta gráfica)')]), prop => {
        guardarDeshacer();
        const D = def.duracionTotal, P = PR[prop], v0 = P.def;
        const ini = { opacidad: 0, recorte: 0, escala: 1.2, escalaX: 0, escalaY: 0, x: -1920, y: 1080, desenfoque: 20, giro: -90 }[prop];
        def.keyframes.push({ id: nid('k'), pistaId: p, tiempoMs: 0, propiedad: prop, valor: ini != null ? ini : v0, easing: 'ease-in-out' }, { id: nid('k'), pistaId: p, tiempoMs: D, propiedad: prop, valor: v0, easing: 'ease-in-out' });
        S.foco = 'p:' + p; cambio();
      });
    }
    function nuevoSonido(t) { guardarDeshacer(); const a = { id: nid('a'), tiempoMs: Q(t), sonidoId: 'synth:whoosh', volumen: 1, fadeInMs: 0, fadeOutMs: 0, pan: 0 }; def.eventosAudio.push(a); S.sel = new Set([clave('a', a.id)]); S.foco = clave('a', a.id); cambio(); }
    function nuevoCorte(t) { guardarDeshacer(); const a = { id: nid('e'), tiempoMs: Q(def.tipo === 'directo' && def.puntoDeCorteMs != null && !def.eventosMezclador.length ? def.puntoDeCorteMs : t), plataforma: o.mezcladorDef || 'vmix', funcion: o.mezcladorDef === 'obs' ? 'escena' : 'Cut', input: '', valor: '', compensarLatencia: true }; def.eventosMezclador.push(a); S.sel = new Set([clave('m', a.id)]); S.foco = clave('m', a.id); cambio(); }
    function nuevoMarcador(t) { guardarDeshacer(); const m = { id: nid('m'), tiempoMs: Q(t), nombre: 'Marcador ' + (def.marcadores.length + 1), color: '#f5b82e' }; def.marcadores.push(m); S.sel = new Set([clave('mk', m.id)]); S.foco = clave('mk', m.id); cambio(); }
    $('#teAddP').onclick = () => o.elegir('¿Qué quieres animar?', Object.entries(E().OBJETIVOS), obj => {
      guardarDeshacer();
      const p = { id: nid('p'), tipo: 'visual', nombre: E().OBJETIVOS[obj], objetivo: obj, direccion: 'izquierda', bloqueada: false, silenciada: false };
      if (obj === 'capa') p.capa = { color: '#000000', color2: '', imagen: '', texto: '' };
      if (obj === 'selector') p.selectorDOM = '.marquee';
      def.pistas.push(p);
      const D = def.duracionTotal; def.keyframes.push({ id: nid('k'), pistaId: p.id, tiempoMs: 0, propiedad: 'opacidad', valor: 0, easing: 'ease-in-out' }, { id: nid('k'), pistaId: p.id, tiempoMs: D, propiedad: 'opacidad', valor: 1, easing: 'ease-in-out' });
      S.foco = 'p:' + p.id; cambio();
    });
    $('#teAddA').onclick = () => nuevoSonido(S.ms);
    $('#teAddM').onclick = () => nuevoCorte(S.ms);
    $('#teAddMk').onclick = () => nuevoMarcador(S.ms);

    /* ---------- borrar, copiar, pegar ---------- */
    function borrar() {
      if (S.foco && S.foco.startsWith('p:') && !S.sel.size) {
        const p = pistaDe(S.foco.slice(2)); if (!p || !confirm(`¿Borrar la pista «${p.nombre}» y sus fotogramas?`)) return;
        guardarDeshacer(); def.pistas = def.pistas.filter(x => x !== p); def.keyframes = def.keyframes.filter(k => k.pistaId !== p.id); S.foco = null; return cambio();
      }
      const quitar = [...S.sel].filter(k => !bloqueado(k) && k !== 'c:corte'); if (!quitar.length) return;
      guardarDeshacer(); const fuera = new Set(quitar);
      def.keyframes = def.keyframes.filter(x => !fuera.has('k:' + x.id)); def.eventosAudio = def.eventosAudio.filter(x => !fuera.has('a:' + x.id));
      def.eventosMezclador = def.eventosMezclador.filter(x => !fuera.has('m:' + x.id)); def.marcadores = def.marcadores.filter(x => !fuera.has('mk:' + x.id));
      S.sel.clear(); S.foco = null; cambio();
    }
    $('#teDel').onclick = borrar;
    function copiar() {
      const lista = [...S.sel].filter(k => k !== 'c:corte').map(k => ({ t: k.slice(0, k.indexOf(':')), d: item(k) })).filter(x => x.d); if (!lista.length) return;
      const t0 = Math.min(...lista.map(x => x.d.tiempoMs));
      S.porta = lista.map(x => ({ t: x.t, d: Object.assign({}, x.d, { tiempoMs: x.d.tiempoMs - t0 }) }));
      if (o.toast) o.toast(`${S.porta.length} copiado${S.porta.length === 1 ? '' : 's'}`);
    }
    function pegar() {
      if (!S.porta || !S.porta.length) return;
      // 3.17 (PL-028): pegar no pasa de los límites (lo que sobrara se perdería al guardar sin decir nada)
      const L = E().LIMITES, cuenta = { k: [def.keyframes, L.keyframes], a: [def.eventosAudio, L.eventos], m: [def.eventosMezclador, L.eventos], mk: [def.marcadores, L.marcadores] };
      const pasa = Object.entries(cuenta).find(([t, [arr, max]]) => arr.length + S.porta.filter(x => x.t === t).length > max);
      if (pasa) { if (o.toast) o.toast(`No caben: el máximo son ${pasa[1][1]} ${{ k: 'fotogramas clave', a: 'sonidos', m: 'cortes de mezclador', mk: 'marcadores' }[pasa[0]]} por transición`, true); return; }
      guardarDeshacer(); const nueva = new Set(), D = def.duracionTotal;
      for (const { t, d } of S.porta) {
        const x = Object.assign({}, d, { id: nid(t === 'mk' ? 'm' : t === 'm' ? 'e' : t), tiempoMs: Math.min(D, Q(S.ms + d.tiempoMs)) });
        if (t === 'k') { const p = pistaDe(x.pistaId); if (!p || p.bloqueada) continue; def.keyframes.push(x); } else if (t === 'a') def.eventosAudio.push(x); else if (t === 'm') def.eventosMezclador.push(x); else if (t === 'mk') def.marcadores.push(x); else continue;
        nueva.add(t + ':' + x.id);
      }
      S.sel = nueva; S.foco = nueva.size === 1 ? [...nueva][0] : null; quitarDuplicados(); cambio();
    }

    /* ---------- editor de curvas (dos manejadores sobre la bézier) ---------- */
    function editorCurva(inicial, alAplicar) {
      const ini = E().easingOk(inicial), m = /^cubic-bezier\(([^)]+)\)$/.exec(ini), base = { linear: [0, 0, 1, 1], ease: E().CURVAS.ease, 'ease-in': E().CURVAS.easeIn, 'ease-out': E().CURVAS.easeOut, 'ease-in-out': E().CURVAS.easeInOut };
      let c = m ? m[1].split(',').map(Number) : (base[ini] || E().CURVAS.easeInOut).slice();
      const W = 280, H = 320, PAD = 40, LO = -0.5, HI = 1.5; // en vertical se puede salir (rebotes)
      const px = x => PAD + x * (W - 2 * PAD), py = y => H - PAD - (y - LO) / (HI - LO) * (H - 2 * PAD), ix = p => (p - PAD) / (W - 2 * PAD), iy = p => LO + (H - PAD - p) / (H - 2 * PAD) * (HI - LO);
      const fondo = document.createElement('div'); fondo.className = 'te-modal'; fondo.setAttribute('role', 'dialog'); fondo.setAttribute('aria-label', 'Editor de curva');
      fondo.innerHTML = `<div class="te-mcaja tarj"><h2 style="margin-top:0">Curva</h2><div class="fila" style="gap:16px;align-items:flex-start;flex-wrap:wrap">
        <svg id="cvS" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="te-cvs"></svg>
        <div style="max-width:300px"><div class="te-curvas">${Object.entries(E().CURVAS).map(([n, v]) => `<button type="button" class="te-curva" data-cv="${v.join(',')}">${curvaSvg(`cubic-bezier(${v.join(',')})`, 40, 26)}<span>${n}</span></button>`).join('')}</div>
        <p class="num" id="cvT" style="margin:10px 0"></p><p class="ayuda">Arrastra los dos círculos. Hacia arriba o abajo del recuadro, la animación se pasa y vuelve (rebote).</p></div></div>
        <div class="botonera" style="margin-top:12px"><button class="oro" id="cvOk">Aplicar</button><button id="cvNo">Cancelar</button></div></div>`;
      document.body.appendChild(fondo);
      const svg = fondo.querySelector('#cvS'), txt = () => `cubic-bezier(${c.map(v => Math.round(v * 100) / 100).join(',')})`;
      function dibuja() {
        const f = E().evaluarEasing(txt()), pts = [];
        for (let i = 0; i <= 60; i++) pts.push(`${i ? 'L' : 'M'}${px(i / 60).toFixed(1)} ${py(f(i / 60)).toFixed(1)}`);
        svg.innerHTML = `<rect x="${px(0)}" y="${py(1)}" width="${px(1) - px(0)}" height="${py(0) - py(1)}" class="te-cvr"/>
          <line x1="${px(0)}" y1="${py(0)}" x2="${px(c[0])}" y2="${py(c[1])}" class="te-cvl"/><line x1="${px(1)}" y1="${py(1)}" x2="${px(c[2])}" y2="${py(c[3])}" class="te-cvl"/>
          <path d="${pts.join('')}" class="te-cvc"/><circle cx="${px(c[0])}" cy="${py(c[1])}" r="10" class="te-cvh" data-h="0"/><circle cx="${px(c[2])}" cy="${py(c[3])}" r="10" class="te-cvh" data-h="1"/>`;
        fondo.querySelector('#cvT').textContent = txt();
      }
      dibuja();
      svg.addEventListener('pointerdown', ev => {
        const h = ev.target.getAttribute && ev.target.getAttribute('data-h'); if (h == null) return; ev.preventDefault();
        const mv = e => { const rr = svg.getBoundingClientRect(), x = (e.clientX - rr.left) * W / rr.width, y = (e.clientY - rr.top) * H / rr.height; c[h * 2] = Math.max(0, Math.min(1, ix(x))); c[h * 2 + 1] = Math.max(LO, Math.min(HI, iy(y))); dibuja(); };
        const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up);
      });
      fondo.querySelectorAll('[data-cv]').forEach(b => b.onclick = () => { c = b.dataset.cv.split(',').map(Number); dibuja(); });
      const cerrar = () => fondo.remove();
      fondo.querySelector('#cvNo').onclick = cerrar; fondo.onclick = e => { if (e.target === fondo) cerrar(); };
      fondo.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } });
      fondo.querySelector('#cvOk').onclick = () => { alAplicar(E().easingOk(txt())); cerrar(); };
      fondo.querySelector('#cvOk').focus();
    }

    /* ---------- inspector (formCampos) ---------- */
    function pintaProp() {
      const box = $('#teProp'); box.innerHTML = '';
      const tit = t => { const h = document.createElement('h2'); h.style.marginTop = '0'; h.textContent = t; box.appendChild(h); };
      const texto = t => { const p = document.createElement('p'); p.className = 'ayuda'; p.textContent = t; box.appendChild(p); };
      const conUndo = fn => { let abierto = false, tt = null; return () => { if (!abierto) { guardarDeshacer(); abierto = true; } clearTimeout(tt); tt = setTimeout(() => { abierto = false; }, 900); fn(); }; };
      const re = () => cambio(false), reT = () => { clearTimeout(S.tt); S.tt = setTimeout(() => cambio(), 350); };
      const tiempo = (it, extra) => box.appendChild(o.formCampos([{ k: 'tiempoMs', label: `Momento (ms; un fotograma = ${Math.round(frame())} ms)`, tipo: 'numero', min: 0, max: def.duracionTotal }], it, conUndo(() => { it.tiempoMs = Math.max(0, Math.min(def.duracionTotal, Q(it.tiempoMs))); if (extra) extra(); reT(); })));
      const kSel = [...S.sel].filter(k => k.startsWith('k:')).map(item).filter(Boolean);
      const foco = S.foco && (S.sel.has(S.foco) || S.foco.startsWith('p:')) ? S.foco : (S.sel.size === 1 ? [...S.sel][0] : null);
      if (S.sel.size > 1) {
        tit(`${S.sel.size} elementos seleccionados`);
        texto('Arrástralos juntos en la línea; con Alt se estira su tiempo. Supr los borra; Ctrl+C / Ctrl+V los copia en el cabezal.');
        if (kSel.length) {
          box.insertAdjacentHTML('beforeend', `<div class="c"><span>Curva para los ${kSel.length} fotogramas</span><div class="te-curvas">${E().EASINGS.map(([v, n]) => `<button type="button" class="te-curva" data-ease="${esc(v)}">${curvaSvg(v)}<span>${esc(n)}</span></button>`).join('')}<button type="button" class="te-curva" id="teCv">…<span>Editar curva</span></button></div></div>`);
          box.querySelectorAll('[data-ease]').forEach(b => b.onclick = () => { guardarDeshacer(); kSel.forEach(k => { k.easing = b.dataset.ease; }); cambio(); });
          box.querySelector('#teCv').onclick = () => editorCurva(kSel[0].easing, e => { guardarDeshacer(); kSel.forEach(k => { k.easing = e; }); cambio(); });
        }
        return;
      }
      if (!foco) return panelTransicion(box, tit, texto, conUndo, re);
      const tp = foco.slice(0, foco.indexOf(':'));
      if (tp === 'k') {
        const k = item(foco); if (!k) { S.foco = null; return pintaProp(); }
        const P = PR[k.propiedad], pista = pistaDe(k.pistaId);
        tit(`Fotograma clave · ${pista ? pista.nombre : ''}`);
        if (pista && pista.bloqueada) texto('La pista está bloqueada: desbloquéala (🔒) para cambiarla.');
        tiempo(k, () => quitarDuplicados());
        box.appendChild(o.formCampos([P.tipo === 'color' ? { k: 'valor', label: P.nombre, tipo: 'color' } : { k: 'valor', label: `${P.nombre}${P.unidad ? ' (' + P.unidad + ')' : ''} · de ${P.min} a ${P.max}`, tipo: 'numero', min: P.min, max: P.max }], k, conUndo(() => { if (P.tipo !== 'color') k.valor = Math.max(P.min, Math.min(P.max, Number(k.valor) || 0)); else if (!k.valor) k.valor = P.def; re(); })));
        box.insertAdjacentHTML('beforeend', `<div class="c"><span>Curva hasta el fotograma siguiente</span><div class="te-curvas">${E().EASINGS.map(([v, n]) => `<button type="button" class="te-curva ${v === k.easing ? 'on' : ''}" data-ease="${esc(v)}" title="${esc(v)}">${curvaSvg(v)}<span>${esc(n)}</span></button>`).join('')}<button type="button" class="te-curva ${E().EASINGS.some(([v]) => v === k.easing) ? '' : 'on'}" id="teCv" title="${esc(k.easing)}">${curvaSvg(k.easing)}<span>Editar curva…</span></button></div></div>`);
        box.querySelectorAll('[data-ease]').forEach(b => b.onclick = () => { guardarDeshacer(); k.easing = b.dataset.ease; cambio(); });
        box.querySelector('#teCv').onclick = () => editorCurva(k.easing, e => { guardarDeshacer(); k.easing = e; cambio(); });
        if (!P.gpu) texto('Esta propiedad no va por la tarjeta gráfica: en un ordenador justo puede ir a tirones.');
      } else if (tp === 'a') {
        const a = item(foco); if (!a) { S.foco = null; return pintaProp(); }
        tit('Sonido'); tiempo(a);
        box.appendChild(o.formCampos([{ k: 'sonidoId', label: 'Sonido', tipo: 'select', opciones: o.sonidos }, { k: 'volumen', label: 'Volumen (0 a 1)', tipo: 'numero', min: 0, max: 1 }, { k: 'pan', label: 'Panorama (−1 izquierda, 0 centro, 1 derecha)', tipo: 'numero', min: -1, max: 1 },
          { k: 'fadeInMs', label: 'Fundido de entrada (ms)', tipo: 'numero', min: 0, max: 10000 }, { k: 'fadeOutMs', label: 'Fundido de salida (ms; sonidos de la biblioteca)', tipo: 'numero', min: 0, max: 10000 }], a, conUndo(() => { a.volumen = Math.max(0, Math.min(1, Number(a.volumen))); a.pan = Math.max(-1, Math.min(1, Number(a.pan) || 0)); if (/^rec:/.test(a.sonidoId)) reT(); else re(); })));
        const b = document.createElement('button'); b.className = 'peq'; b.textContent = '▶ Escuchar'; b.onclick = () => o.probarSonido(a.sonidoId); box.appendChild(b);
      } else if (tp === 'm') {
        const a = item(foco); if (!a) { S.foco = null; return pintaProp(); }
        tit('Corte de mezclador');
        texto('Lo manda el programa (no cada salida) en su momento exacto. En ensayo no se envía. {camara} = la cámara de quien tiene el turno. En la vista previa solo se enseña, salvo con «Probar en mezclador».');
        tiempo(a);
        box.appendChild(o.formCampos([{ k: 'plataforma', label: 'Mezclador', tipo: 'select', opciones: [['vmix', 'vMix'], ['obs', 'OBS']] }], a, conUndo(() => { a.funcion = a.plataforma === 'obs' ? 'escena' : 'Cut'; cambio(); })));
        box.appendChild(o.formCampos((a.plataforma === 'obs'
          ? [{ k: 'funcion', label: 'Acción', tipo: 'select', opciones: [['escena', 'Cambiar a la escena'], ['mostrar', 'Mostrar fuente'], ['ocultar', 'Ocultar fuente'], ['alternar', 'Mostrar u ocultar fuente'], ['media', 'Reiniciar vídeo o audio'], ['repeticion', 'Guardar repetición'], ['grabar', 'Empezar a grabar'], ['pararGrabacion', 'Parar la grabación']] }, { k: 'input', label: 'Escena o fuente', tipo: 'texto' }, { k: 'valor', label: 'En la escena (vacío: la actual)', tipo: 'texto' }]
          : [{ k: 'funcion', label: 'Función de vMix (Cut, Fade, Merge, Stinger1, OverlayInput1In…)', tipo: 'texto' }, { k: 'input', label: 'Entrada (número, nombre o {camara})', tipo: 'texto' }, { k: 'valor', label: 'Valor', tipo: 'texto' }])
          .concat([{ k: 'compensarLatencia', label: 'Adelantarlo lo que tarda en llegar al mezclador (latencia medida)', tipo: 'bool' }]), a, conUndo(re)));
        const lat = o.latencia && o.latencia(a.plataforma); if (lat != null) texto(`Latencia medida ahora: ${lat} ms.`);
      } else if (tp === 'mk') {
        const mk = item(foco); if (!mk) { S.foco = null; return pintaProp(); }
        tit('Marcador'); tiempo(mk);
        box.appendChild(o.formCampos([{ k: 'nombre', label: 'Nombre', tipo: 'texto' }, { k: 'color', label: 'Color', tipo: 'color' }], mk, conUndo(() => { if (!mk.color) mk.color = '#f5b82e'; reT(); })));
      } else if (tp === 'c') {
        tit('Punto de corte'); texto('El instante en que el gráfico tapa toda la pantalla: ahí puede cortar el mezclador sin que se vea. Se dibuja en rojo.');
        const oc = { tiempoMs: def.puntoDeCorteMs || 0 }; tiempo(oc, () => { def.puntoDeCorteMs = oc.tiempoMs; });
      } else if (tp === 'p') {
        const p = pistaDe(foco.slice(2)); if (!p) { S.foco = null; return pintaProp(); }
        tit('Pista');
        box.appendChild(o.formCampos([{ k: 'nombre', label: 'Nombre', tipo: 'texto' }, { k: 'bloqueada', label: 'Bloqueada (no se puede editar)', tipo: 'bool' }, { k: 'silenciada', label: 'Silenciada (no se reproduce)', tipo: 'bool' }], p, conUndo(reT)));
        box.appendChild(o.formCampos([{ k: 'objetivo', label: 'Qué se anima', tipo: 'select', opciones: Object.entries(E().OBJETIVOS) }], p, conUndo(() => { if (p.objetivo === 'capa') p.capa = p.capa || { color: '#000000' }; else def.keyframes = def.keyframes.filter(k => !(k.pistaId === p.id && k.propiedad === 'color')); if (p.objetivo === 'selector' && !p.selectorDOM) p.selectorDOM = '.marquee'; cambio(); })));
        if (p.objetivo === 'selector') { box.appendChild(o.formCampos([{ k: 'selectorDOM', label: 'Selector CSS dentro de la salida (por ejemplo .marquee o .clasificacion)', tipo: 'texto' }], p, conUndo(re))); if (!E().selectorOk(p.selectorDOM)) texto('Ese selector no es válido: la pista se ignorará.'); }
        if (p.objetivo === 'capa') { p.capa = p.capa || {}; box.appendChild(o.formCampos([{ k: 'color', label: 'Color', tipo: 'color' }, { k: 'color2', label: 'Segundo color (degradado)', tipo: 'color' }, { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' }, { k: 'texto', label: 'Texto encima (opcional)', tipo: 'texto' }], p.capa, conUndo(re))); }
        if (def.keyframes.some(k => k.pistaId === p.id && k.propiedad === 'recorte')) box.appendChild(o.formCampos([{ k: 'direccion', label: 'El barrido se abre desde', tipo: 'select', opciones: [['izquierda', 'La izquierda'], ['derecha', 'La derecha'], ['arriba', 'Arriba'], ['abajo', 'Abajo'], ['centro', 'El centro']] }], p, conUndo(re)));
        const b = document.createElement('button'); b.className = 'peq'; b.textContent = 'Borrar la pista'; b.onclick = () => { S.sel.clear(); borrar(); }; box.appendChild(b);
      }
    }
    function panelTransicion(box, tit, texto, conUndo, re) {
      tit('Transición');
      const v = { tipo: def.tipo, alAcabar: def.alAcabar, alAbortar: def.alAbortar || 'saltarAlFinal', interrumpible: def.interrumpible !== false, etiquetas: (def.etiquetas || []).join(', ') };
      box.appendChild(o.formCampos([
        { k: 'tipo', label: 'Tipo', tipo: 'select', opciones: [['escena', 'Escena (toda la pantalla)'], ['elemento', 'Elemento (una parte)'], ['directo', 'Stinger de mezclador (tapa y corta)']] },
        { k: 'alAcabar', label: 'Al acabar', tipo: 'select', opciones: [['limpiar', 'Todo vuelve a su sitio'], ['mantener', 'Se queda como acaba (salidas)']] },
        { k: 'alAbortar', label: 'Si se corta a mitad', tipo: 'select', opciones: [['saltarAlFinal', 'Salta al final'], ['revertir', 'Vuelve a como estaba'], ['congelar', 'Se congela en ese fotograma']] },
        { k: 'interrumpible', label: 'Se corta si el operador actúa (Siguiente, escena…)', tipo: 'bool' },
        { k: 'etiquetas', label: 'Etiquetas (separadas por comas)', tipo: 'texto' }
      ], v, conUndo(() => {
        const antes = def.tipo; Object.assign(def, { tipo: v.tipo, alAcabar: v.alAcabar, alAbortar: v.alAbortar, interrumpible: !!v.interrumpible, etiquetas: String(v.etiquetas || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean).slice(0, 10) });
        if (def.tipo === 'directo' && def.puntoDeCorteMs == null) def.puntoDeCorteMs = Q(def.duracionTotal / 2);
        if (antes !== def.tipo) cambio(); else re();
      })));
      if (def.tipo === 'directo' || def.puntoDeCorteMs != null) {
        const oc = { puntoDeCorteMs: def.puntoDeCorteMs == null ? '' : def.puntoDeCorteMs };
        box.appendChild(o.formCampos([{ k: 'puntoDeCorteMs', label: 'Punto de corte (ms): cuando el gráfico tapa todo', tipo: 'numero', min: 0, max: def.duracionTotal }], oc, conUndo(() => { def.puntoDeCorteMs = oc.puntoDeCorteMs === '' ? null : Math.max(0, Math.min(def.duracionTotal, Q(Number(oc.puntoDeCorteMs) || 0))); clearTimeout(S.tt); S.tt = setTimeout(() => cambio(), 350); })));
      }
      texto('Selecciona un rombo, un sonido, un corte o el nombre de una pista para cambiarlo.');
    }
    function pintaAvisos() {
      const r = E().validarTransicion(limpia()), ok = $('#teOk');
      ok.textContent = r.errores.length ? `✕ ${r.errores.length} error${r.errores.length === 1 ? '' : 'es'}` : r.avisos.length ? `! ${r.avisos.length} aviso${r.avisos.length === 1 ? '' : 's'}` : '✓ Lista';
      ok.className = 'te-ok ' + (r.errores.length ? 'mal' : r.avisos.length ? 'av' : 'bien');
      const av = $('#teAv'); av.innerHTML = '';
      [...r.errores.map(t => ['mal', t]), ...r.avisos.map(t => ['av', t])].forEach(([c, t]) => { const d = document.createElement('div'); d.className = 'aviso te-' + c; d.textContent = (c === 'mal' ? '✕ ' : '! ') + t; av.appendChild(d); });
    }

    /* ---------- teclado ---------- */
    document.onkeydown = ev => {
      if (!cont.isConnected || document.querySelector('.te-modal') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      const ctrl = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
      if (ctrl && k === 'z') { ev.preventDefault(); return ev.shiftKey ? volver(S.rehacer, S.deshacer) : volver(S.deshacer, S.rehacer); }
      if (ctrl && k === 'y') { ev.preventDefault(); return volver(S.rehacer, S.deshacer); }
      if (ctrl && k === 'c') { ev.preventDefault(); return copiar(); }
      if (ctrl && k === 'v') { ev.preventDefault(); return pegar(); }
      if (ctrl && k === 'a') { ev.preventDefault(); S.sel = new Set(def.keyframes.map(x => 'k:' + x.id)); S.foco = null; return pinta(); }
      if (ctrl) return;
      if (ev.code === 'Space') { ev.preventDefault(); playPausa(); }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); borrar(); }
      else if (ev.key === 'Home') seek(0); else if (ev.key === 'End') seek(def.duracionTotal);
      else if (k === 'k') { // fotograma clave en el cabezal: en la propiedad del rombo elegido, o la primera de la pista elegida
        const ref = S.foco && S.foco.startsWith('k:') ? item(S.foco) : null, p = ref ? ref.pistaId : S.foco && S.foco.startsWith('p:') ? S.foco.slice(2) : (def.pistas.find(x => x.tipo === 'visual') || {}).id;
        const pista = pistaDe(p); if (!pista || pista.bloqueada) return;
        const prop = ref ? ref.propiedad : (def.keyframes.find(x => x.pistaId === p) || { propiedad: 'opacidad' }).propiedad;
        nuevoFotograma(p, prop, Q(S.ms));
      }
      else if (k === 'm') nuevoMarcador(S.ms);
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        ev.preventDefault(); const dir = ev.key === 'ArrowLeft' ? -1 : 1;
        if (ev.altKey && S.sel.size) { // Alt + flechas: mover la selección un fotograma
          const ms = [...S.sel].filter(x => !bloqueado(x) && x !== 'c:corte').map(item).filter(Boolean); if (!ms.length) return;
          const dt = dir * frame(); if (ms.some(x => x.tiempoMs + dt < 0 || x.tiempoMs + dt > def.duracionTotal)) return;
          guardarDeshacer(); ms.forEach(x => { x.tiempoMs = Q(x.tiempoMs + dt); }); quitarDuplicados(); cambio();
        } else seek(Q(S.ms + dir * frame() * (ev.shiftKey ? 10 : 1)));
      }
    };
    $('#teZoom').oninput = e => { S.zoom = Number(e.target.value) || 0; pinta(); };
    let tRe = null;
    addEventListener('resize', function rs() { if (!cont.isConnected) return removeEventListener('resize', rs); clearTimeout(tRe); tRe = setTimeout(pinta, 120); });

    /** Cada cambio: marca la versión (actualizadoEn), guardado automático de la app, vista previa y repintado */
    function cambio(repintar = true, versionar = true) {
      def.keyframes.sort((a, b) => a.tiempoMs - b.tiempoMs); def.eventosAudio.sort((a, b) => a.tiempoMs - b.tiempoMs); def.eventosMezclador.sort((a, b) => a.tiempoMs - b.tiempoMs); def.marcadores.sort((a, b) => a.tiempoMs - b.tiempoMs);
      if (versionar) def.actualizadoEn = Math.max(Date.now(), (def.actualizadoEn || 0) + 1);
      o.alCambiar(); if (repintar) pinta(); else pintaAvisos();
      if (S.play) { S.play = false; pintaPlay(); decir({ tipo: 'pausa' }); }
      enviarDef();
    }
    pintaUndo(); pinta();
    return { pinta };
  }
  g.PLTED = { montar, curvaSvg, onda };
})(window);
