/* PlatóLive 3.14 — editor de transiciones: línea de tiempo con pistas, fotogramas clave arrastrables, panel de
 * propiedades (con formCampos de la app) y vista previa en un iframe de la salida que se controla con postMessage.
 *
 * Por qué el arrastre usa Pointer Events y no el drag & drop de HTML5: el de HTML5 está pensado para soltar cosas
 * en otro sitio (ficheros, listas); no da posición continua mientras se arrastra en Chrome sobre el mismo elemento
 * ni funciona con el dedo en una tablet. Pointer Events son igual de nativos y sirven con ratón, lápiz y dedo.
 *
 * El editor trabaja directamente sobre el objeto de la transición que vive en P.transiciones: cada cambio llama a
 * alCambiar() (el guardado automático de la app) y manda la definición limpia (PLTE.normalizar) a la vista previa.
 */
(function (g) {
  'use strict';
  const E = () => g.PLTE;
  const CLAVE = { visual: 'k', audio: 'a', mezclador: 'm' };

  /** Dibujo de una curva de easing (SVG), para el selector visual. */
  function curvaSvg(easing, w = 46, h = 30) {
    let pts;
    const m = /^cubic-bezier\(([^)]+)\)$/.exec(easing), base = { linear: [0, 0, 1, 1], ease: [.25, .1, .25, 1], 'ease-in': [.42, 0, 1, 1], 'ease-out': [0, 0, .58, 1], 'ease-in-out': [.42, 0, .58, 1] };
    const st = /^steps\((\d+)\)$/.exec(easing);
    if (st) { const n = Number(st[1]); pts = []; for (let i = 0; i < n; i++) { pts.push([i / n, i / n], [(i + 1) / n, i / n]); } pts.push([1, 1]); }
    else {
      const [x1, y1, x2, y2] = m ? m[1].split(',').map(Number) : base[easing] || base.linear; pts = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t; pts.push([3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t, 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t]); }
    }
    const ys = pts.map(p => p[1]), lo = Math.min(0, ...ys), hi = Math.max(1, ...ys), sy = y => h - 3 - (y - lo) / (hi - lo) * (h - 6);
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${(3 + p[0] * (w - 6)).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  }

  function montar(cont, o) {
    const def = o.def, esc = o.esc, PR = E().PROPIEDADES;
    def.pistas = def.pistas || []; def.keyframes = def.keyframes || []; def.eventosAudio = def.eventosAudio || []; def.eventosMezclador = def.eventosMezclador || [];
    const S = { ms: 0, sel: null, zoom: 0, play: false, sesion: 'tr' + Math.random().toString(36).slice(2, 8), fondo: o.fondoInicial || '' };
    const nid = p => E().nuevoId(p);

    cont.innerHTML = `
      <div class="te-cab tarj">
        <label class="c crece">Nombre<input id="teNom"></label>
        <label class="c">Duración (ms)<input id="teDur" type="number" min="0" max="60000" step="100" style="width:110px"></label>
        <label class="c">Tipo<select id="teTipo"><option value="escena">Toda la pantalla</option><option value="elemento">Una parte</option><option value="directo">Cortinilla encima</option></select></label>
        <label class="c">Al acabar<select id="teFin"><option value="limpiar">Todo vuelve a su sitio</option><option value="mantener">Se queda como acaba (salidas)</option></select></label>
        <label class="ch" title="Si el operador pulsa Siguiente, cambia de escena… la transición se corta y la salida salta al final"><input type="checkbox" id="teInt"> Se corta si el operador actúa</label>
      </div>
      <div class="te-visor">
        <div class="te-mon"><span class="rot">VISTA PREVIA</span><div class="prev"><iframe id="teIf" title="Vista previa de la transición"></iframe></div></div>
        <div class="te-trans fila">
          <button class="peq" id="teIni" title="Al principio (Inicio)">⏮</button><button class="oro" id="tePlay" title="Reproducir o pausar (espacio)">▶ Reproducir</button>
          <span class="te-t num" id="teT"></span><span class="crece"></span>
          <label class="c" style="margin:0">Concurso de fondo<select id="teFondo"></select></label>
        </div>
      </div>
      <div class="tarj te-lt">
        <div class="fila te-herr">
          <button class="peq" id="teAddP">＋ Pista visual</button><button class="peq" id="teAddA">＋ Sonido</button><button class="peq" id="teAddM">＋ Corte de mezclador</button>
          <button class="peq" id="teDel" title="Borrar lo seleccionado (Supr)">Borrar seleccionado</button>
          <span class="crece"></span><label class="fila ayuda" style="gap:6px;margin:0">Zoom <input type="range" id="teZoom" min="0" max="100" value="0" style="width:120px"></label>
        </div>
        <div class="te-rejilla" id="teRej"></div>
        <p class="ayuda" style="margin:8px 0 0">Doble clic en una fila para añadir un fotograma clave en ese punto. Arrastra los rombos para moverlos (con Mayús, de 100 en 100 ms). Las flechas mueven el seleccionado 10 ms.</p>
      </div>
      <div class="tarj" id="teProp"></div>
      <div id="teAv"></div>`;
    const $ = s => cont.querySelector(s);

    /* ---------- cabecera ---------- */
    $('#teNom').value = def.nombre || ''; $('#teDur').value = def.duracionTotal; $('#teTipo').value = def.tipo || 'escena'; $('#teFin').value = def.alAcabar || 'limpiar'; $('#teInt').checked = def.interrumpible !== false;
    $('#teNom').oninput = e => { def.nombre = e.target.value; cambio(false); if (o.alRenombrar) o.alRenombrar(); };
    $('#teDur').onchange = e => { const D = Math.max(0, Math.min(60000, Math.round(Number(e.target.value) || 0))); def.duracionTotal = D; e.target.value = D; [def.keyframes, def.eventosAudio, def.eventosMezclador].forEach(l => l.forEach(x => { if (x.tiempoMs > D) x.tiempoMs = D; })); S.ms = Math.min(S.ms, D); cambio(); };
    $('#teTipo').onchange = e => { def.tipo = e.target.value; cambio(false); };
    $('#teFin').onchange = e => { def.alAcabar = e.target.value; cambio(); };
    $('#teInt').onchange = e => { def.interrumpible = e.target.checked; cambio(false); };

    /* ---------- vista previa (iframe de la salida) ---------- */
    const ifr = $('#teIf');
    const fondoUrl = () => { const ep = o.episodios.find(x => x.id === S.fondo); return `/salida/principal?transicion=1&sesion=${S.sesion}&demo=${encodeURIComponent(ep ? ep.plantillaId : '')}&episodio=${encodeURIComponent(ep ? ep.id : '')}`; };
    $('#teFondo').innerHTML = '<option value="">— Sin concurso —</option>' + o.episodios.map(x => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`).join('');
    if (!S.fondo && o.episodios[0]) S.fondo = o.episodios[0].id; $('#teFondo').value = S.fondo;
    $('#teFondo').onchange = e => { S.fondo = e.target.value; if (o.alFondo) o.alFondo(S.fondo); ifr.src = fondoUrl(); };
    ifr.src = fondoUrl();
    const limpia = () => E().normalizar(def);
    const decir = m => { try { ifr.contentWindow.postMessage(m, location.origin); } catch (e) { } };
    const enviarDef = () => decir({ tipo: 'def', def: limpia(), tiempoMs: S.ms });
    function oir(ev) {
      if (!cont.isConnected) { removeEventListener('message', oir); return; } // se salió de la página
      if (ev.origin !== location.origin || ev.source !== ifr.contentWindow || !ev.data) return;
      const m = ev.data;
      if (m.tipo === 'listo') enviarDef();
      else if (m.tipo === 'frameActual') { S.ms = m.tiempoMs; pintaCabezal(); }
      else if (m.tipo === 'fin') { S.ms = m.tiempoMs; S.play = false; pintaCabezal(); pintaPlay(); }
    }
    addEventListener('message', oir);
    const seek = ms => { S.ms = Math.max(0, Math.min(def.duracionTotal, Math.round(ms))); if (S.play) { S.play = false; pintaPlay(); decir({ tipo: 'pausa' }); } decir({ tipo: 'seek', tiempoMs: S.ms }); pintaCabezal(); };
    const playPausa = () => { if (S.play) { S.play = false; decir({ tipo: 'pausa' }); } else { if (S.ms >= def.duracionTotal) S.ms = 0; S.play = true; enviarDef(); decir({ tipo: 'play', desde: S.ms }); } pintaPlay(); };
    const pintaPlay = () => { $('#tePlay').textContent = S.play ? '⏸ Pausa' : '▶ Reproducir'; };
    $('#tePlay').onclick = playPausa; $('#teIni').onclick = () => seek(0);

    /* ---------- línea de tiempo ---------- */
    const NOMBRE_COL = 170;
    const ancho = () => Math.max(400, ($('#teRej').clientWidth || 900) - NOMBRE_COL - 16);
    const pxms = () => { const base = ancho() / Math.max(500, def.duracionTotal); return base * (1 + S.zoom / 12); };
    const X = ms => ms * pxms(), MS = px => px / pxms();
    const filas = () => {
      const out = [];
      def.pistas.filter(p => p.tipo === 'visual').forEach(p => {
        const props = [...new Set(def.keyframes.filter(k => k.pistaId === p.id).map(k => k.propiedad))];
        out.push({ cab: true, p });
        props.forEach(prop => out.push({ p, prop }));
        if (!props.length) out.push({ p, prop: null });
      });
      out.push({ audio: true }); out.push({ mez: true });
      return out;
    };
    const paso = (t, ev) => ev && ev.altKey ? t : Math.round(t / (ev && ev.shiftKey ? 100 : 10)) * (ev && ev.shiftKey ? 100 : 10);
    function regla(w) {
      const D = def.duracionTotal, pasos = [50, 100, 250, 500, 1000, 2000, 5000, 10000], st = pasos.find(s => X(s) >= 70) || 10000;
      let h = ''; for (let t = 0; t <= D + 0.1; t += st) h += `<span class="te-mk" style="left:${X(t)}px">${t >= 1000 ? (t / 1000).toLocaleString('es-ES') + ' s' : t + ' ms'}</span>`;
      return `<div class="te-regla" style="width:${w}px" data-regla="1">${h}<i class="te-finl" style="left:${X(D)}px"></i></div>`;
    }
    const esSel = (tipo, id) => S.sel && S.sel.tipo === tipo && S.sel.id === id;
    function pinta() {
      const w = X(def.duracionTotal) + 24, F = filas();
      $('#teRej').innerHTML = `<div class="te-grid" style="grid-template-columns:${NOMBRE_COL}px 1fr">
        <div></div><div class="te-scroll" id="teSc"><div class="te-int" style="width:${w}px">${regla(w)}${F.map(f => {
          if (f.cab) return `<div class="te-fila te-cabp" style="width:${w}px"></div>`;
          if (f.audio) return `<div class="te-fila" data-fila="audio" style="width:${w}px">${def.eventosAudio.map(a => `<b class="te-ev te-au ${esSel('a', a.id) ? 'sel' : ''}" data-t="a" data-id="${a.id}" style="left:${X(a.tiempoMs)}px" title="${esc(a.sonidoId)} · ${a.tiempoMs} ms"></b>`).join('')}</div>`;
          if (f.mez) return `<div class="te-fila" data-fila="mez" style="width:${w}px">${def.eventosMezclador.map(a => `<b class="te-ev te-mz ${esSel('m', a.id) ? 'sel' : ''}" data-t="m" data-id="${a.id}" style="left:${X(a.tiempoMs)}px" title="${a.plataforma === 'obs' ? 'OBS' : 'vMix'} · ${esc(a.funcion)} ${esc(a.input || '')} · ${a.tiempoMs} ms"></b>`).join('')}</div>`;
          const kfs = def.keyframes.filter(k => k.pistaId === f.p.id && k.propiedad === f.prop).sort((a, b) => a.tiempoMs - b.tiempoMs);
          const tramos = kfs.slice(1).map((k, i) => `<i class="te-tramo" style="left:${X(kfs[i].tiempoMs)}px;width:${X(k.tiempoMs - kfs[i].tiempoMs)}px"></i>`).join('');
          return `<div class="te-fila" data-fila="kf" data-p="${f.p.id}" data-prop="${f.prop || ''}" style="width:${w}px">${tramos}${kfs.map(k => `<b class="te-ev te-kf ${esSel('k', k.id) ? 'sel' : ''}" data-t="k" data-id="${k.id}" style="left:${X(k.tiempoMs)}px" title="${esc((PR[k.propiedad] || {}).nombre || k.propiedad)}: ${esc(String(k.valor))} · ${k.tiempoMs} ms"></b>`).join('')}</div>`;
        }).join('')}<i class="te-cabezal" id="teCab"></i></div></div>
        <div class="te-nombres"><div class="te-nr"></div>${F.map(f => {
          if (f.cab) return `<div class="te-n te-np ${esSel('p', f.p.id) ? 'sel' : ''}" data-selp="${f.p.id}" title="Editar la pista"><b>${esc(f.p.nombre || 'Pista')}</b><button class="peq" data-addprop="${f.p.id}" title="Animar otra propiedad">＋</button></div>`;
          if (f.audio) return '<div class="te-n"><span>Sonidos</span></div>';
          if (f.mez) return '<div class="te-n"><span>Mezclador (vMix / OBS)</span></div>';
          return `<div class="te-n te-nprop"><span>${f.prop ? esc(PR[f.prop].nombre) : '<i class="ayuda">sin animar: doble clic</i>'}</span></div>`;
        }).join('')}</div></div>`;
      // la columna de nombres va en la primera celda de la rejilla
      const g2 = $('#teRej .te-grid'); g2.replaceChild($('#teRej .te-nombres'), g2.firstElementChild);
      $('#teSc').scrollLeft = S.scroll || 0; $('#teSc').onscroll = e => { S.scroll = e.target.scrollLeft; };
      enlazar(); pintaCabezal(); pintaProp(); pintaAvisos();
    }
    function pintaCabezal() { const c = $('#teCab'); if (c) c.style.left = X(S.ms) + 'px'; $('#teT').textContent = `${(S.ms / 1000).toFixed(2)} s / ${(def.duracionTotal / 1000).toFixed(2)} s`; }

    function valorActual(p, prop, t) { // valor interpolado (lineal) para un fotograma nuevo en mitad de otros
      const kfs = def.keyframes.filter(k => k.pistaId === p && k.propiedad === prop).sort((a, b) => a.tiempoMs - b.tiempoMs), P = PR[prop];
      if (!kfs.length) return P.def; if (P.tipo === 'color') return (kfs.filter(k => k.tiempoMs <= t).pop() || kfs[0]).valor;
      if (t <= kfs[0].tiempoMs) return kfs[0].valor; const l = kfs[kfs.length - 1]; if (t >= l.tiempoMs) return l.valor;
      for (let i = 1; i < kfs.length; i++) if (t <= kfs[i].tiempoMs) { const a = kfs[i - 1], b = kfs[i]; return Math.round((a.valor + (b.valor - a.valor) * (t - a.tiempoMs) / Math.max(1, b.tiempoMs - a.tiempoMs)) * 100) / 100; }
      return P.def;
    }
    const lista = t => t === 'k' ? def.keyframes : t === 'a' ? def.eventosAudio : def.eventosMezclador;
    function enlazar() {
      const sc = $('#teSc'), xEn = ev => ev.clientX - sc.getBoundingClientRect().left + sc.scrollLeft;
      // regla: clic o arrastre = mover el cabezal
      const rg = $('.te-regla'); rg.onpointerdown = ev => { rg.setPointerCapture(ev.pointerId); seek(paso(MS(xEn(ev)), ev)); rg.onpointermove = e2 => seek(paso(MS(xEn(e2)), e2)); rg.onpointerup = () => { rg.onpointermove = null; }; };
      cont.querySelectorAll('.te-fila').forEach(f => {
        f.onpointerdown = ev => { if (ev.target === f || ev.target.classList.contains('te-tramo')) seek(paso(MS(xEn(ev)), ev)); };
        f.ondblclick = ev => {
          if (ev.target.classList.contains('te-ev')) return; const t = Math.max(0, Math.min(def.duracionTotal, paso(MS(xEn(ev)), ev)));
          if (f.dataset.fila === 'audio') { const a = { id: nid('a'), tiempoMs: t, sonidoId: 'synth:whoosh', volumen: 1, fadeMs: 0 }; def.eventosAudio.push(a); S.sel = { tipo: 'a', id: a.id }; }
          else if (f.dataset.fila === 'mez') { const a = { id: nid('m'), tiempoMs: t, plataforma: o.mezcladorDef || 'vmix', funcion: o.mezcladorDef === 'obs' ? 'escena' : 'Cut', input: '', valor: '' }; def.eventosMezclador.push(a); S.sel = { tipo: 'm', id: a.id }; }
          else { const prop = f.dataset.prop || 'opacidad', k = { id: nid('k'), pistaId: f.dataset.p, tiempoMs: t, propiedad: prop, valor: valorActual(f.dataset.p, prop, t), easing: 'ease-in-out' }; def.keyframes = def.keyframes.filter(x => !(x.pistaId === k.pistaId && x.propiedad === prop && x.tiempoMs === t)); def.keyframes.push(k); S.sel = { tipo: 'k', id: k.id }; }
          cambio();
        };
      });
      // rombos y marcas: seleccionar y arrastrar
      cont.querySelectorAll('.te-ev').forEach(b => b.onpointerdown = ev => {
        ev.stopPropagation(); const it = lista(b.dataset.t).find(x => x.id === b.dataset.id); if (!it) return;
        S.sel = { tipo: b.dataset.t, id: it.id }; cont.querySelectorAll('.te-ev.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); pintaProp();
        const x0 = ev.clientX, t0 = it.tiempoMs; let movido = false; b.setPointerCapture(ev.pointerId);
        b.onpointermove = e2 => { const t = Math.max(0, Math.min(def.duracionTotal, paso(t0 + MS(e2.clientX - x0), e2))); if (t === it.tiempoMs) return; movido = true; it.tiempoMs = t; b.style.left = X(t) + 'px'; S.ms = t; pintaCabezal(); };
        b.onpointerup = () => { b.onpointermove = null; b.onpointerup = null; if (movido) { quitarDuplicado(b.dataset.t, it); cambio(); } else { seek(it.tiempoMs); } };
      });
      cont.querySelectorAll('[data-selp]').forEach(n => n.onclick = ev => { if (ev.target.closest('[data-addprop]')) return; S.sel = { tipo: 'p', id: n.dataset.selp }; pinta(); });
      cont.querySelectorAll('[data-addprop]').forEach(b => b.onclick = () => {
        const p = b.dataset.addprop, usadas = new Set(def.keyframes.filter(k => k.pistaId === p).map(k => k.propiedad)), pista = def.pistas.find(x => x.id === p);
        const libres = Object.keys(PR).filter(k => !usadas.has(k) && (k !== 'color' || pista.objetivo === 'capa'));
        o.elegir('¿Qué propiedad quieres animar?', libres.map(k => [k, PR[k].nombre]), prop => {
          const D = def.duracionTotal, P = PR[prop], v0 = P.tipo === 'color' ? '#000000' : P.def;
          const ini = prop === 'opacidad' ? 0 : prop === 'recorte' ? 0 : prop === 'escala' ? 1.2 : prop === 'x' ? -1920 : prop === 'y' ? 1080 : prop === 'desenfoque' ? 20 : prop === 'giro' ? -90 : v0;
          def.keyframes.push({ id: nid('k'), pistaId: p, tiempoMs: 0, propiedad: prop, valor: ini, easing: 'ease-in-out' }, { id: nid('k'), pistaId: p, tiempoMs: D, propiedad: prop, valor: v0, easing: 'ease-in-out' });
          S.sel = { tipo: 'p', id: p }; cambio();
        });
      });
    }
    // Dos fotogramas de la misma propiedad en el mismo instante: se queda el que se acaba de mover
    function quitarDuplicado(t, it) { if (t !== 'k') return; def.keyframes = def.keyframes.filter(k => k === it || !(k.pistaId === it.pistaId && k.propiedad === it.propiedad && k.tiempoMs === it.tiempoMs)); }

    /* ---------- panel de propiedades ---------- */
    function pintaProp() {
      const box = $('#teProp'), sel = S.sel; box.innerHTML = '';
      const tit = t => { const h = document.createElement('h2'); h.style.marginTop = '0'; h.textContent = t; box.appendChild(h); };
      if (!sel) { tit('Propiedades'); box.insertAdjacentHTML('beforeend', '<p class="ayuda">Selecciona un rombo, un sonido, un corte de mezclador o el nombre de una pista.</p>'); return; }
      const re = () => cambio(false), reT = () => cambio(); // cambiar el tiempo mueve el rombo: hay que repintar la línea
      if (sel.tipo === 'k') {
        const k = def.keyframes.find(x => x.id === sel.id); if (!k) { S.sel = null; return pintaProp(); }
        const P = PR[k.propiedad], pista = def.pistas.find(p => p.id === k.pistaId);
        tit(`Fotograma clave · ${pista ? pista.nombre : ''}`);
        const o1 = { tiempoMs: k.tiempoMs }, f1 = o.formCampos([{ k: 'tiempoMs', label: 'Momento (ms)', tipo: 'numero', min: 0, max: def.duracionTotal }], o1, () => { k.tiempoMs = Math.max(0, Math.min(def.duracionTotal, Math.round(o1.tiempoMs) || 0)); quitarDuplicado('k', k); clearTimeout(S.tt); S.tt = setTimeout(reT, 400); });
        box.appendChild(f1);
        box.appendChild(o.formCampos([{ k: 'propiedad', label: 'Propiedad', tipo: 'select', opciones: Object.keys(PR).filter(x => x !== 'color' || (pista && pista.objetivo === 'capa')).map(x => [x, PR[x].nombre]) }], k, () => { k.valor = PR[k.propiedad].tipo === 'color' ? '#000000' : PR[k.propiedad].def; quitarDuplicado('k', k); reT(); }));
        box.appendChild(o.formCampos([P.tipo === 'color' ? { k: 'valor', label: 'Color', tipo: 'color' } : { k: 'valor', label: `Valor${P.unidad ? ' (' + P.unidad + ')' : ''} · de ${P.min} a ${P.max}`, tipo: 'numero', min: P.min, max: P.max }], k, () => { if (P.tipo !== 'color') k.valor = Math.max(P.min, Math.min(P.max, Number(k.valor) || 0)); else if (!k.valor) k.valor = '#000000'; re(); }));
        const hay = E().EASINGS.some(([v]) => v === k.easing);
        box.insertAdjacentHTML('beforeend', `<div class="c"><span>Curva hasta el fotograma siguiente</span><div class="te-curvas">${E().EASINGS.map(([v, n]) => `<button type="button" class="te-curva ${v === k.easing ? 'on' : ''}" data-ease="${esc(v)}" title="${esc(v)}">${curvaSvg(v)}<span>${esc(n)}</span></button>`).join('')}</div></div>`);
        const oe = { easing: hay ? '' : k.easing };
        box.appendChild(o.formCampos([{ k: 'easing', label: 'O una curva propia: cubic-bezier(x1, y1, x2, y2) o steps(n)', tipo: 'texto' }], oe, () => { const v = E().easingOk(oe.easing); if (oe.easing.trim() && v !== 'linear' || /^linear$/.test(oe.easing.trim())) { k.easing = v; re(); box.querySelectorAll('.te-curva').forEach(b => b.classList.toggle('on', b.dataset.ease === v)); } }));
        box.querySelectorAll('[data-ease]').forEach(b => b.onclick = () => { k.easing = b.dataset.ease; box.querySelectorAll('.te-curva').forEach(x => x.classList.toggle('on', x === b)); re(); });
      } else if (sel.tipo === 'a') {
        const a = def.eventosAudio.find(x => x.id === sel.id); if (!a) { S.sel = null; return pintaProp(); }
        tit('Sonido');
        box.appendChild(o.formCampos([{ k: 'tiempoMs', label: 'Momento (ms)', tipo: 'numero', min: 0, max: def.duracionTotal }], a, () => { a.tiempoMs = Math.max(0, Math.min(def.duracionTotal, Math.round(a.tiempoMs) || 0)); clearTimeout(S.tt); S.tt = setTimeout(reT, 400); }));
        box.appendChild(o.formCampos([{ k: 'sonidoId', label: 'Sonido', tipo: 'select', opciones: o.sonidos }, { k: 'volumen', label: 'Volumen (0 a 1; en los sonidos de la biblioteca)', tipo: 'numero', min: 0, max: 1 }], a, re));
        const b = document.createElement('button'); b.className = 'peq'; b.textContent = '▶ Escuchar'; b.onclick = () => o.probarSonido(a.sonidoId); box.appendChild(b);
      } else if (sel.tipo === 'm') {
        const a = def.eventosMezclador.find(x => x.id === sel.id); if (!a) { S.sel = null; return pintaProp(); }
        tit('Corte de mezclador');
        box.insertAdjacentHTML('beforeend', '<p class="ayuda">Lo manda el programa (no cada salida) en su momento exacto. En ensayo no se envía, como las demás acciones del mezclador. <code>{camara}</code> = la cámara de quien tiene el turno.</p>');
        box.appendChild(o.formCampos([{ k: 'tiempoMs', label: 'Momento (ms)', tipo: 'numero', min: 0, max: def.duracionTotal }], a, () => { a.tiempoMs = Math.max(0, Math.min(def.duracionTotal, Math.round(a.tiempoMs) || 0)); clearTimeout(S.tt); S.tt = setTimeout(reT, 400); }));
        box.appendChild(o.formCampos([{ k: 'plataforma', label: 'Mezclador', tipo: 'select', opciones: [['vmix', 'vMix'], ['obs', 'OBS']] }], a, () => { a.funcion = a.plataforma === 'obs' ? 'escena' : 'Cut'; reT(); }));
        box.appendChild(o.formCampos(a.plataforma === 'obs'
          ? [{ k: 'funcion', label: 'Acción', tipo: 'select', opciones: [['escena', 'Cambiar a la escena'], ['mostrar', 'Mostrar fuente'], ['ocultar', 'Ocultar fuente'], ['alternar', 'Mostrar u ocultar fuente'], ['media', 'Reiniciar vídeo o audio'], ['repeticion', 'Guardar repetición'], ['grabar', 'Empezar a grabar'], ['pararGrabacion', 'Parar la grabación']] }, { k: 'input', label: 'Escena o fuente', tipo: 'texto' }, { k: 'valor', label: 'En la escena (vacío: la actual)', tipo: 'texto' }]
          : [{ k: 'funcion', label: 'Función de vMix (Cut, Fade, Stinger1, OverlayInput1In…)', tipo: 'texto' }, { k: 'input', label: 'Entrada (número, nombre o {camara})', tipo: 'texto' }, { k: 'valor', label: 'Valor', tipo: 'texto' }], a, re));
      } else if (sel.tipo === 'p') {
        const p = def.pistas.find(x => x.id === sel.id); if (!p) { S.sel = null; return pintaProp(); }
        tit('Pista');
        const OB = Object.entries(E().OBJETIVOS);
        box.appendChild(o.formCampos([{ k: 'nombre', label: 'Nombre', tipo: 'texto' }], p, () => { clearTimeout(S.tt); S.tt = setTimeout(reT, 500); }));
        box.appendChild(o.formCampos([{ k: 'objetivo', label: 'Qué se anima', tipo: 'select', opciones: OB }], p, () => { if (p.objetivo === 'capa') p.capa = p.capa || { color: '#000000' }; if (p.objetivo !== 'capa') def.keyframes = def.keyframes.filter(k => !(k.pistaId === p.id && k.propiedad === 'color')); reT(); }));
        if (p.objetivo === 'selector') box.appendChild(o.formCampos([{ k: 'selectorDOM', label: 'Selector CSS dentro de la salida (por ejemplo .marquee o .clasificacion)', tipo: 'texto' }], p, re));
        if (p.objetivo === 'capa') { p.capa = p.capa || {}; box.appendChild(o.formCampos([{ k: 'color', label: 'Color', tipo: 'color' }, { k: 'color2', label: 'Segundo color (degradado)', tipo: 'color' }, { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' }, { k: 'texto', label: 'Texto encima (opcional)', tipo: 'texto' }], p.capa, re)); }
        if (def.keyframes.some(k => k.pistaId === p.id && k.propiedad === 'recorte')) box.appendChild(o.formCampos([{ k: 'direccion', label: 'El barrido se abre desde', tipo: 'select', opciones: [['izquierda', 'La izquierda'], ['derecha', 'La derecha'], ['arriba', 'Arriba'], ['abajo', 'Abajo'], ['centro', 'El centro']] }], p, re));
      }
    }
    function pintaAvisos() { const av = E().revisar(limpia()); $('#teAv').innerHTML = av.length ? `<div class="aviso">${av.map(esc).join('<br>')}</div>` : ''; }

    /* ---------- herramientas ---------- */
    $('#teAddP').onclick = () => o.elegir('¿Qué quieres animar?', Object.entries(E().OBJETIVOS), obj => {
      const p = { id: nid('p'), tipo: 'visual', nombre: E().OBJETIVOS[obj], objetivo: obj, direccion: 'izquierda' };
      if (obj === 'capa') p.capa = { color: '#000000', color2: '', imagen: '', texto: '' };
      if (obj === 'selector') p.selectorDOM = '.marquee';
      def.pistas.push(p);
      const D = def.duracionTotal; def.keyframes.push({ id: nid('k'), pistaId: p.id, tiempoMs: 0, propiedad: 'opacidad', valor: 0, easing: 'ease-in-out' }, { id: nid('k'), pistaId: p.id, tiempoMs: D, propiedad: 'opacidad', valor: 1, easing: 'ease-in-out' });
      S.sel = { tipo: 'p', id: p.id }; cambio();
    });
    $('#teAddA').onclick = () => { const a = { id: nid('a'), tiempoMs: Math.min(S.ms, def.duracionTotal), sonidoId: 'synth:whoosh', volumen: 1, fadeMs: 0 }; def.eventosAudio.push(a); S.sel = { tipo: 'a', id: a.id }; cambio(); };
    $('#teAddM').onclick = () => { const a = { id: nid('m'), tiempoMs: Math.min(S.ms, def.duracionTotal), plataforma: o.mezcladorDef || 'vmix', funcion: o.mezcladorDef === 'obs' ? 'escena' : 'Cut', input: '', valor: '' }; def.eventosMezclador.push(a); S.sel = { tipo: 'm', id: a.id }; cambio(); };
    const borrar = () => {
      const s = S.sel; if (!s) return;
      if (s.tipo === 'p') { const p = def.pistas.find(x => x.id === s.id); if (!p || !confirm(`¿Borrar la pista «${p.nombre}» y sus fotogramas?`)) return; def.pistas = def.pistas.filter(x => x !== p); def.keyframes = def.keyframes.filter(k => k.pistaId !== p.id); }
      else if (s.tipo === 'k') def.keyframes = def.keyframes.filter(x => x.id !== s.id);
      else if (s.tipo === 'a') def.eventosAudio = def.eventosAudio.filter(x => x.id !== s.id);
      else if (s.tipo === 'm') def.eventosMezclador = def.eventosMezclador.filter(x => x.id !== s.id);
      S.sel = null; cambio();
    };
    $('#teDel').onclick = borrar;
    $('#teZoom').oninput = e => { S.zoom = Number(e.target.value) || 0; pinta(); };
    document.onkeydown = ev => {
      if (!cont.isConnected || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) || ev.ctrlKey || ev.metaKey) return;
      if (ev.code === 'Space') { ev.preventDefault(); playPausa(); }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); borrar(); }
      else if (ev.key === 'Home') seek(0); else if (ev.key === 'End') seek(def.duracionTotal);
      else if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && S.sel && S.sel.tipo !== 'p') {
        ev.preventDefault(); const it = lista(S.sel.tipo).find(x => x.id === S.sel.id); if (!it) return;
        it.tiempoMs = Math.max(0, Math.min(def.duracionTotal, it.tiempoMs + (ev.key === 'ArrowLeft' ? -1 : 1) * (ev.shiftKey ? 100 : 10))); quitarDuplicado(S.sel.tipo, it); S.ms = it.tiempoMs; cambio();
      }
    };
    let tRe = null;
    addEventListener('resize', function rs() { if (!cont.isConnected) return removeEventListener('resize', rs); clearTimeout(tRe); tRe = setTimeout(pinta, 120); });

    /** Cada cambio: guardado automático de la app, vista previa y (si hace falta) repintar la línea */
    function cambio(repintar = true) {
      def.keyframes.sort((a, b) => a.tiempoMs - b.tiempoMs); def.eventosAudio.sort((a, b) => a.tiempoMs - b.tiempoMs); def.eventosMezclador.sort((a, b) => a.tiempoMs - b.tiempoMs);
      o.alCambiar(); if (repintar) pinta(); else pintaAvisos();
      if (S.play) { S.play = false; pintaPlay(); decir({ tipo: 'pausa' }); }
      enviarDef();
    }
    pinta();
    return { pinta };
  }
  g.PLTED = { montar, curvaSvg };
})(window);
