/* PlatóLive — aplicación (editor + directo) */
(function () {
  'use strict';
  const { esc } = EC;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const SOLO_DIRECTO = location.pathname === '/control';
  const SESION = 'app' + Math.random().toString(36).slice(2);
  const uid = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clone = o => JSON.parse(JSON.stringify(o));
  const snd = EC.Sonidos();

  let MEZ = null; // 3.15: estado y latencia de vMix/OBS (llega cada 10 s)
  let SUGERENCIAS = []; // 3.16: aciertos del chat que esperan al operador
  let P = null, MODS = {}, INFO = {}, PAGINA = '', LIVE = { ctx: null, estado: null, acciones: [] }, CONEX = { salidas: [], controles: 0 }, CHAT = { info: null, lista: [] };
  const UI = { plantilla: null, episodio: null, demo: null };

  /* ---------------- iconos (trazo, sin emojis) ---------------- */
  const ICONOS = {
    casa: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>', galeria: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>',
    capas: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>', lista: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    paleta: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/><path d="M12 21a2.5 2.5 0 0 1 0-5h2a3 3 0 0 0 3-3"/>',
    carpeta: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', salida: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
    ayuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><circle cx="12" cy="17.5" r=".6"/>', directo: '<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
    candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', abierto: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plegar: '<path d="m6 9 6 6 6-6"/>', ocultar: '<path d="M18 6 6 18M6 6l12 12"/>', vista: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', papelera: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', deshacer: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    rayo: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', movil: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>', teclado: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    estrella: '<path d="m12 3 2.7 5.6 6.2.9-4.5 4.4 1 6.1L12 17l-5.5 3 1-6.1L3 9.5l6.2-.9z"/>', ojo: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    lapiz: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', mas: '<path d="M12 5v14M5 12h14"/>', copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    musica: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', clapper: '<path d="M4 9h16v11H4z"/><path d="m4 9 2.5-5 13 2.5L20 9"/>', aviso: '<path d="M12 3 2 21h20z"/><path d="M12 10v5M12 18h.01"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', espadas: '<path d="m14.5 17.5 6-6V5h-6.5l-6 6"/><path d="m13 19 6-6M9.5 6.5 4 12l3 3M6 21l3-3M3 18l3 3"/>', sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
  };
  const I = (n, extra) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"${extra ? ' ' + extra : ''}>${ICONOS[n] || ''}</svg>`;
  /* ---------------- preferencias de este equipo (cada operador la suya) ---------------- */
  const PREF_DEF = { tema: 'oscuro', densidad: 'normal', escala: 1, navMini: false, teclasEnBotones: true, directo: { ocultos: [], plegados: [], columnas: 2 } };
  let PREFS = (() => { try { const p = JSON.parse(localStorage.getItem('estudio_prefs') || '{}'); return Object.assign({}, PREF_DEF, p, { directo: Object.assign({}, PREF_DEF.directo, p.directo || {}) }); } catch (e) { return clone(PREF_DEF); } })();
  function guardarPrefs() { try { localStorage.setItem('estudio_prefs', JSON.stringify(PREFS)); } catch (e) { /* almacenamiento del navegador no disponible: se sigue sin guardar */ } aplicarPrefs(); }
  function aplicarPrefs() {
    const r = document.documentElement;
    if (PREFS.tema && PREFS.tema !== 'oscuro') r.dataset.tema = PREFS.tema; else delete r.dataset.tema;
    if (PREFS.densidad && PREFS.densidad !== 'normal') r.dataset.densidad = PREFS.densidad; else delete r.dataset.densidad;
    r.style.zoom = PREFS.escala && PREFS.escala !== 1 ? PREFS.escala : '';
    document.body.classList.toggle('nav-mini', !!PREFS.navMini);
    document.body.classList.toggle('sin-teclas', !PREFS.teclasEnBotones);
  }

  /* ---------------- utilidades ---------------- */
  function toast(t, err) { const d = document.createElement('div'); d.textContent = t; if (err) d.className = 'err'; $('#toast').appendChild(d); setTimeout(() => d.remove(), err ? 6000 : 2600); }
  async function api(u, o = {}) {
    const r = await fetch(u, Object.assign({ headers: { 'Content-Type': 'application/json' } }, o, o.body && typeof o.body !== 'string' && !(o.body instanceof Blob) && !(o.body instanceof ArrayBuffer) ? { body: JSON.stringify(o.body) } : {}));
    const j = await r.json().catch(() => ({})); if (!r.ok && r.status !== 409) throw new Error(j.error || ('Error ' + r.status)); return Object.assign(j, { _status: r.status });
  }
  const recUrl = id => { const r = P && P.recursos.find(x => x.id === id); return r ? '/recursos/' + r.archivo : ''; };
  const recs = tipo => (P ? P.recursos.filter(r => !tipo || r.tipo === tipo) : []);
  function modal(titulo, html, alAbrir) { $('#mtit').textContent = titulo; $('#mcuerpo').innerHTML = html; $('#modal').classList.remove('oculto'); if (alAbrir) alAbrir($('#mcuerpo')); }
  function cerrarModal() { $('#modal').classList.add('oculto'); $('#mcuerpo').innerHTML = ''; }
  $('#mcerrar').onclick = cerrarModal; $('#modal').onclick = e => { if (e.target.id === 'modal') cerrarModal(); };

  /* ---------------- guardado automático ---------------- */
  let tGuardar = null, guardando = false, otraVez = false;
  const ponChip = (id, clase, texto) => { const c = $(id); if (!c) return; c.className = 'chip ' + clase; $('span', c).textContent = texto; };
  function cambiado(inmediato) { ponChip('#guardado', 'pend', 'Guardando…'); clearTimeout(tGuardar); tGuardar = setTimeout(guardar, inmediato ? 0 : 700); }
  async function guardar() {
    if (guardando) { otraVez = true; return; } guardando = true;
    try {
      const r = await api('/api/proyecto', { method: 'PUT', body: P });
      if (r._status === 409 && r.conflicto) { ponChip('#guardado', 'mal', 'Sin guardar: conflicto'); conflictoGuardado(); }
      else if (r._status === 409 && r.soloLectura) { ponChip('#guardado', 'mal', 'Solo lectura'); avisoFijo('soloLectura', r.error); }
      else if (r._status === 409) throw new Error(r.error || 'Error 409');
      else { P.cambiado = r.cambiado; if (r.revision != null) P.revision = r.revision; ponChip('#guardado', 'bien', 'Guardado'); }
    }
    catch (e) { ponChip('#guardado', 'mal', 'No se pudo guardar'); toast('No se pudo guardar: ' + e.message, true); }
    guardando = false; if (otraVez) { otraVez = false; guardar(); }
  }
  async function recargarProyecto() { P = await api('/api/proyecto'); $('#proyNombre').textContent = P.nombre; if (P.soloLectura) avisoFijo('soloLectura', P.soloLectura); }
  /* 3.17 (PL-010): otra persona (u otra pestaña) guardó mientras editabas. No se pisa nada sin preguntar. */
  let enConflicto = false;
  function conflictoGuardado() {
    if (enConflicto) return; enConflicto = true;
    modal('Otra persona ha cambiado el proyecto', `<p>Mientras editabas, se han guardado cambios en este proyecto desde otra pestaña u otro ordenador. Para no perder el trabajo de nadie, <b>lo tuyo no se ha guardado todavía</b> (sigue en esta pantalla).</p>
      <div class="botonera" style="margin-top:12px"><button class="rosa" id="cfRec">Recargar el proyecto</button><button id="cfMio">Guardar lo mío encima</button></div>
      <p class="ayuda" style="margin-top:8px">«Recargar» trae lo que hay guardado y descarta lo que has cambiado aquí desde tu último guardado. «Guardar lo mío encima» sustituye lo que guardó la otra persona.</p>`, c => {
      $('#cfRec', c).onclick = async () => { enConflicto = false; cerrarModal(); await recargarProyecto(); ir(PAGINA); toast('Proyecto recargado'); };
      $('#cfMio', c).onclick = async () => { enConflicto = false; cerrarModal(); const r = await api('/api/proyecto', { method: 'PUT', body: Object.assign({}, P, { forzar: true }) }); if (r.revision != null) P.revision = r.revision; ponChip('#guardado', 'bien', 'Guardado'); toast('Guardado (encima de lo otro)'); };
    });
  }
  /* Avisos fijos arriba del todo (no se van solos): versión nueva, proyecto recuperado, solo lectura, modo seguro… */
  function avisoFijo(clave, texto, botones) {
    let cont = $('#avisosFijos'); if (!cont) { cont = document.createElement('div'); cont.id = 'avisosFijos'; document.body.appendChild(cont); }
    let d = cont.querySelector(`[data-aviso="${clave}"]`);
    if (!texto) { if (d) d.remove(); return; }
    if (!d) { d = document.createElement('div'); d.className = 'aviso-fijo'; d.dataset.aviso = clave; d.setAttribute('role', 'alert'); cont.appendChild(d); }
    d.innerHTML = `<span>${esc(texto)}</span>${(botones || []).map((b, k) => `<button class="peq ${b.clase || ''}" data-k="${k}">${esc(b.t)}</button>`).join('')}${botones && botones.cerrar === false ? '' : '<button class="peq" data-x="1" title="Ocultar este aviso">✕</button>'}`;
    $$('[data-k]', d).forEach(x => x.onclick = () => botones[x.dataset.k].f());
    const x = $('[data-x]', d); if (x) x.onclick = () => d.remove();
  }

  /* 3.17 (PL-040): aviso de texto largo en el contenido. La salida ya baja la letra si no cabe (hasta 32 px) y corta
     con «…» lo que no quepa; esto avisa antes de emitir. Límites prácticos por tipo de campo, medidos con
     tests/ux/salida-grafica.js (lo que cabe a 1920×1080 sin bajar la letra). */
  const LARGO_MAX = { panel: 40, corto: 40, nombre: 24, largo: 140 };
  function clasePorCampo(c, mod) {
    if (['ahorcado', 'hueco', 'paneles', 'letras'].includes(mod) && /frase|palabra|texto|respuesta/i.test(c.k)) return 'panel';
    if (/^(a|b|c|d|respuesta|correcta|opcion|valor|letra|grupo|categoria|pista|lugar|palabra|unidad)$/i.test(c.k) || /^nombre/i.test(c.k)) return /^nombre/i.test(c.k) ? 'nombre' : 'corto';
    return 'largo';
  }
  function avisoLargo(x, c, mod) {
    if (c.tipo !== 'texto' && c.tipo !== undefined) return; const max = LARGO_MAX[clasePorCampo(c, mod)], n = String(x.value || '').length;
    x.classList.toggle('largo', n > max); x.title = n > max ? `${n} caracteres: puede que no quepa a tamaño normal (recomendado hasta ${max}). En pantalla se reducirá la letra y, si aun así no cabe, se cortará con «…».` : '';
  }

  /* ---------------- selector de recurso ---------------- */
  function elegirRecurso(tipo, alElegir) {
    const pinta = c => {
      const lista = recs(tipo);
      c.innerHTML = `<div class="soltar" id="mSoltar">Arrastra aquí ${tipo === 'audio' ? 'sonidos' : tipo === 'video' ? 'vídeos' : 'imágenes'} o <u>haz clic para elegir</u></div>
        <div class="grid">${tipo === 'imagen' || !tipo ? '' : ''}<div class="rec pick" data-id=""><div class="vis">∅</div><div class="inf">Ninguno</div></div>` +
        lista.map(r => `<div class="rec pick" data-id="${r.id}"><div class="vis" style="${r.tipo === 'imagen' ? `background-image:url('/recursos/${encodeURI(r.archivo)}')` : ''}">${r.tipo === 'imagen' ? '' : r.tipo === 'audio' ? I('musica') : r.tipo === 'video' ? I('clapper') : I('lista')}</div><div class="inf">${esc(r.nombre)}</div></div>`).join('') + '</div>';
      $$('.pick', c).forEach(el => el.onclick = () => { alElegir(el.dataset.id); cerrarModal(); });
      zonaSubida($('#mSoltar', c), tipo === 'audio' ? 'audio/*' : tipo === 'video' ? 'video/*' : 'image/*', subidos => { if (subidos.length === 1) { alElegir(subidos[0].id); cerrarModal(); } else pinta(c); });
    };
    modal('Elegir de la biblioteca', '', pinta);
  }
  function zonaSubida(el, accept, alAcabar) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; if (accept) inp.accept = accept; inp.style.display = 'none'; el.appendChild(inp);
    el.onclick = e => { if (e.target === el || e.target.tagName === 'U') inp.click(); };
    inp.onchange = () => subir([...inp.files]).then(alAcabar);
    el.ondragover = e => { e.preventDefault(); el.classList.add('enc'); }; el.ondragleave = () => el.classList.remove('enc');
    el.ondrop = e => { e.preventDefault(); el.classList.remove('enc'); subir([...e.dataTransfer.files]).then(alAcabar); };
  }
  async function subir(files) {
    const hechos = [];
    for (const f of files) {
      try { const r = await fetch('/api/recursos?nombre=' + encodeURIComponent(f.name), { method: 'POST', body: f }); const j = await r.json(); if (!r.ok) throw new Error(j.error); hechos.push(j); }
      catch (e) { toast(`No se pudo importar ${f.name}: ${e.message}`, true); }
    }
    if (hechos.length) { const keep = clone(P); await recargarProyecto(); Object.assign(P, { plantillas: keep.plantillas, episodios: keep.episodios, tema: keep.tema, nombre: keep.nombre, ajustes: keep.ajustes }); toast(hechos.length === 1 ? 'Importado: ' + hechos[0].nombre : hechos.length + ' archivos importados'); }
    return hechos;
  }
  function campoRecurso(valor, tipo, alCambiar) {
    const d = document.createElement('div'); d.className = 'mini';
    const pinta = v => { const u = recUrl(v); d.style.backgroundImage = u && tipo === 'imagen' ? `url('${u}')` : ''; d.textContent = u ? (tipo === 'imagen' ? '' : (P.recursos.find(r => r.id === v) || {}).nombre) : '+ ' + (tipo === 'imagen' ? 'Imagen' : tipo === 'video' ? 'Vídeo' : 'Archivo'); };
    pinta(valor); d.onclick = () => elegirRecurso(tipo, v => { pinta(v); alCambiar(v); });
    return d;
  }
  function selectSonido(valor, alCambiar) {
    const s = document.createElement('select');
    s.innerHTML = `<option value="ninguno">— Ninguno —</option><optgroup label="Sonidos incluidos">${Object.entries(EC.LISTA_SYNTH).map(([k, v]) => `<option value="synth:${k}">${esc(v)}</option>`).join('')}</optgroup>` +
      `<optgroup label="Tus sonidos">${recs('audio').map(r => `<option value="rec:${r.id}">${esc(r.nombre)}</option>`).join('')}<option value="__subir">＋ Importar sonido…</option></optgroup>`;
    s.value = valor || 'ninguno';
    s.onchange = () => { if (s.value === '__subir') { s.value = valor || 'ninguno'; elegirRecurso('audio', id => { if (id) { valor = 'rec:' + id; const o = document.createElement('option'); o.value = valor; o.textContent = (P.recursos.find(r => r.id === id) || {}).nombre; s.querySelector('optgroup:last-child').prepend(o); s.value = valor; alCambiar(valor); } }); return; } valor = s.value; alCambiar(s.value); };
    return s;
  }
  const probarSonido = v => { snd.desbloquear(); snd.volumen(P.tema.volumen != null ? P.tema.volumen : .8); snd.tocar(v, {}, id => recUrl(id)); };

  /* formulario genérico a partir de una lista de campos {k,label,tipo,opciones,def} */
  function formCampos(defs, obj, alCambiar) {
    const f = document.createElement('div');
    defs.forEach(d => {
      const v = obj[d.k] !== undefined ? obj[d.k] : d.def;
      if (d.tipo === 'imagen' || d.tipo === 'audio') { const l = document.createElement('label'); l.className = 'c'; l.textContent = d.label; l.appendChild(campoRecurso(v, d.tipo, x => { obj[d.k] = x; alCambiar(); })); f.appendChild(l); return; }
      if (d.tipo === 'bool') { const l = document.createElement('label'); l.className = 'ch'; l.innerHTML = `<input type="checkbox" ${v ? 'checked' : ''}> ${esc(d.label)}`; l.querySelector('input').onchange = e => { obj[d.k] = e.target.checked; alCambiar(); }; f.appendChild(l); return; }
      if (d.tipo === 'color') { // color opcional: vacío = el de siempre
        const l = document.createElement('div'); l.className = 'c campo-color'; l.innerHTML = `<span>${esc(d.label)}</span><span class="fila" style="gap:6px;flex-wrap:nowrap"><input type="color"><span class="cc-v"></span><button type="button" class="peq">Quitar</button></span>`;
        const [ic, tv, bq] = [l.querySelector('input'), l.querySelector('.cc-v'), l.querySelector('button')];
        const pinta = () => { const x = obj[d.k]; ic.value = /^#[0-9a-f]{6}$/i.test(x || '') ? x : '#888888'; tv.textContent = x ? x : 'Por defecto'; bq.style.visibility = x ? '' : 'hidden'; l.classList.toggle('defecto', !x); };
        ic.oninput = () => { obj[d.k] = ic.value; pinta(); alCambiar(); }; bq.onclick = () => { obj[d.k] = ''; pinta(); alCambiar(); };
        pinta(); f.appendChild(l); return;
      }
      const l = document.createElement('label'); l.className = 'c'; l.textContent = d.label; let inp;
      if (d.tipo === 'select') { inp = document.createElement('select'); inp.innerHTML = d.opciones.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join(''); inp.value = v; }
      else { inp = document.createElement('input'); inp.type = d.tipo === 'numero' ? 'number' : 'text'; inp.value = v == null ? '' : v; if (d.min != null) inp.min = d.min; if (d.max != null) inp.max = d.max; }
      inp.oninput = inp.onchange = () => { obj[d.k] = d.tipo === 'numero' ? Number(inp.value) : inp.value; alCambiar(); };
      l.appendChild(inp); f.appendChild(l);
    });
    return f;
  }

  /* ---------------- navegación ---------------- */
  const PAGINAS = {};
  function ir(p) {
    if (SOLO_DIRECTO) p = 'directo';
    // «Plantillas» y «Contenido» ahora son una sola página: «Concursos» (con dos pestañas)
    if (p === 'contenido') { UI.tabC = 'contenido'; p = 'concursos'; }
    else if (p === 'plantillas') { UI.tabC = 'ajustes'; const ep = P && P.episodios.find(e => e.id === UI.episodio); if (P && UI.plantilla && (!ep || ep.plantillaId !== UI.plantilla)) { const otro = P.episodios.find(e => e.plantillaId === UI.plantilla); if (otro) UI.episodio = otro.id; } p = 'concursos'; }
    PAGINA = p; if (location.hash.slice(1) !== p) location.hash = p; $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.p === p || (p === 'editor' && a.dataset.p === 'concursos')));
    if (UI.demo) { UI.demo.cerrar(); UI.demo = null; } UI.alAjuste = null; UI.alMensajeEditor = null; document.onkeydown = null;
    const m = $('#pagina'); m.innerHTML = ''; m.scrollTop = 0;
    if (!P && p !== 'inicio') { m.innerHTML = '<div class="aviso">Abre o crea un proyecto en Inicio.</div>'; return; }
    PAGINAS[p](m);
  }
  $$('nav a').forEach(a => { a.insertAdjacentHTML('afterbegin', I(a.dataset.i)); a.title = (a.textContent || '').trim() + ' · Alt+' + ($('.k', a) || {}).textContent; a.onclick = () => ir(a.dataset.p); });
  addEventListener('message', e => { if (!e.data) return; if (e.data.t === 'ajuste' && UI.alAjuste && (PAGINA === 'concursos' || PAGINA === 'editor')) UI.alAjuste(e.data); if (UI.alMensajeEditor && PAGINA === 'editor') UI.alMensajeEditor(e.data); });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h in PAGINAS && h !== PAGINA) ir(h); });

  /* ================= INICIO ================= */
  PAGINAS.inicio = async m => {
    const lp = await api('/api/proyectos');
    m.innerHTML = `<h1>Inicio</h1><p class="sub">Un <b>proyecto</b> es una temporada. Dentro creas <b>concursos</b> (cada uno con sus preguntas, jugadores y aspecto) y los juntas en <b>programas</b> para el directo.</p>
      <div class="col2"><div>
        <div class="tarj"><h2 style="margin-top:0">Concursos de «${esc(P ? P.nombre : '')}»</h2><div id="eps" class="lista"></div>
          <div class="fila" style="margin-top:12px"><select id="nPl" class="crece" hidden></select><button class="rosa" id="nEpT">＋ Nuevo concurso</button><button id="nProg">${I('lista')} Crear programa</button><span hidden id="nEp"></span></div></div>
        <div class="tarj"><h2 style="margin-top:0">Crear un concurso</h2><p class="ayuda">Elige el tipo de juego. Luego le pones preguntas, jugadores, reglas y aspecto.</p><div id="tipos" class="grid"></div></div>
      </div><div>
        <div class="tarj"><h2 style="margin-top:0">Proyectos</h2><div id="proys" class="lista"></div>
          <div class="fila" style="margin-top:10px"><input id="nProyN" class="crece" placeholder="Nombre del proyecto nuevo"><button id="nProy">Crear</button></div><label class="ch" style="margin-top:6px"><input type="checkbox" id="nProyE"> Con un concurso de ejemplo de cada tipo</label>
          <label class="c" style="margin-top:12px">Nombre del proyecto abierto<input id="pNom"></label>
          <div class="botonera"><a class="btn" id="pExp" href="/api/proyecto/exportar">⇩ Guardar proyecto entero (.estudio)</a><label class="btn" style="cursor:pointer">⇧ Abrir copia .estudio<input type="file" id="pImp" accept=".estudio,application/json" hidden></label><button id="pDel">${I('papelera')} Borrar proyecto</button></div>
          <p class="ayuda">El archivo .estudio lleva todo (plantillas, episodios, tema y archivos): sirve como copia de seguridad o para llevar el programa a otro ordenador.</p></div>
        <div class="tarj"><h2 style="margin-top:0">Copias automáticas</h2><p class="ayuda">Se guarda una copia cada día, antes de importar y antes de restaurar. Restaurar vuelve a esa versión de plantillas, episodios y tema (los archivos de la biblioteca no se tocan).</p>
          <div id="copias" class="lista" style="max-height:220px;overflow:auto"></div><button class="peq" id="cNow" style="margin-top:8px">＋ Hacer copia ahora</button></div>
        <div class="tarj"><h2 style="margin-top:0">Importar concurso (.concurso)</h2><p class="ayuda">Un archivo exportado desde «Concursos → Exportar» en este u otro ordenador. Trae sus archivos y, si los incluye, sus episodios.</p>
          <label class="ch"><input type="checkbox" id="impTema"> Aplicar también su tema a este proyecto (si lo trae)</label><input type="file" id="impCon" accept=".concurso,application/json"></div>
        <div class="tarj"><h2 style="margin-top:0">Importar «Antes o después»</h2><p class="ayuda">Selecciona a la vez el <code>config.js</code> y las fotos de la carpeta <code>fotos</code> de la app anterior (Concurso2026). Se crea una plantilla de paneles y un episodio con sus fotos, títulos y fechas.</p>
          <input type="file" id="impAod" accept=".js,.txt,image/*" multiple></div>
      </div></div>`;
    $('#proys').innerHTML = lp.proyectos.map(x => `<div class="it ${x.id === lp.actual ? 'sel' : ''}" data-id="${x.id}">${I('carpeta')} <span class="crece" style="flex:1">${esc(x.nombre)}</span><small>${new Date(x.cambiado || x.creado).toLocaleDateString()}</small></div>`).join('') || '<p class="ayuda">No hay proyectos.</p>';
    $$('#proys .it').forEach(el => el.onclick = async () => { if (el.dataset.id === lp.actual) return; await api('/api/proyectos/abrir', { method: 'POST', body: { id: el.dataset.id } }); await recargarProyecto(); ir('inicio'); });
    $('#nProy').onclick = async () => { const n = $('#nProyN').value.trim(); if (!n) return toast('Escribe un nombre', true); await api('/api/proyectos', { method: 'POST', body: { nombre: n, ejemplos: $('#nProyE').checked } }); await recargarProyecto(); ir('inicio'); };
    $('#pImp').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; toast('Abriendo ' + f.name + '…');
      try { const r = await fetch('/api/proyectos/importar', { method: 'POST', body: f }); const j = await r.json(); if (!r.ok) throw new Error(j.error); await api('/api/proyectos/abrir', { method: 'POST', body: { id: j.id } }); await recargarProyecto(); toast('Proyecto abierto'); ir('inicio'); }
      catch (err) { toast('No se pudo abrir: ' + err.message, true); }
    };
    if (!P) return;
    $('#pDel').onclick = async () => {
      if (!confirm(`¿Borrar el proyecto «${P.nombre}»?\n\nSe mueve a la carpeta Proyectos/_papelera, de donde se puede recuperar a mano.`)) return;
      await api('/api/proyectos/' + encodeURIComponent(P.id), { method: 'DELETE' }); await recargarProyecto(); toast('Proyecto borrado'); ir('inicio');
    };
    const pintaCopias = async () => {
      const { copias } = await api('/api/copias'), mot = { diaria: 'diaria', manual: 'manual', 'antes-de-importar': 'antes de importar', 'antes-de-restaurar': 'antes de restaurar' };
      $('#copias').innerHTML = copias.map(c => `<div class="it" style="cursor:default">${I('reloj')} <span style="flex:1">${new Date(c.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })} <small>· ${mot[c.motivo] || c.motivo}</small></span><button class="peq" data-rest="${esc(c.archivo)}">Restaurar</button></div>`).join('') || '<p class="ayuda">Sin copias todavía.</p>';
      $$('[data-rest]').forEach(b => b.onclick = async () => { if (!confirm('¿Volver a esta copia? Lo actual se guarda antes como otra copia.')) return; await guardarYa(); await api('/api/copias/restaurar', { method: 'POST', body: { archivo: b.dataset.rest } }); await recargarProyecto(); toast('Copia restaurada'); ir('inicio'); });
    };
    pintaCopias(); $('#cNow').onclick = async () => { await guardarYa(); await api('/api/copias', { method: 'POST' }); toast('Copia hecha'); pintaCopias(); };
    $('#pNom').value = P.nombre; $('#pNom').oninput = e => { P.nombre = e.target.value; $('#proyNombre').textContent = P.nombre; cambiado(); };
    const pintaEps = () => {
      $('#nPl').innerHTML = P.plantillas.map(p => `<option value="${p.id}">${esc(p.nombre)} (${esc((MODS[p.modulo] || {}).nombre || p.modulo)})</option>`).join('') || '<option value="">Crea antes una plantilla →</option>';
      $('#eps').innerHTML = P.episodios.map(e => { const pl = P.plantillas.find(x => x.id === e.plantillaId); return `<div class="it" data-id="${e.id}">${I('clapper')} <span style="flex:1"><b>${esc(e.nombre)}</b><br><small>${esc(pl ? pl.nombre : 'sin plantilla')} · ${(e.contenido.items || []).length} elementos</small></span>${INFO.directo === e.id ? '<span class="tag vivo">EN DIRECTO</span>' : ''}<button class="peq" data-a="ed">Editar</button><button class="peq" data-a="dup">Duplicar</button><button class="peq rosa" data-a="vivo">Al directo</button><button class="peq" data-a="del">${I('papelera')}</button></div>`; }).join('') || '<p class="ayuda">Aún no hay episodios.</p>';
      $$('#eps .it').forEach(el => el.onclick = async ev => {
        const id = el.dataset.id, a = ev.target.dataset.a, e = P.episodios.find(x => x.id === id);
        if (a === 'dup') { const c = clone(e); c.id = uid('ep'); c.nombre += ' (copia)'; P.episodios.push(c); cambiado(); pintaEps(); }
        else if (a === 'del') { if (INFO.directo === id) return toast('No se puede borrar el episodio que está en directo', true); if (confirm(`¿Borrar el episodio «${e.nombre}»?`)) { P.episodios = P.episodios.filter(x => x.id !== id); cambiado(); pintaEps(); } }
        else if (a === 'vivo') { await guardarYa(); await cargarDirecto(id); ir('directo'); }
        else { UI.episodio = id; ir('contenido'); }
      });
    };
    pintaEps();
    $('#nEpT').onclick = () => elegirTipo(k => nuevoConcurso(k));
    $('#nProg').onclick = () => { const L = programas(), n = { id: uid('pr'), nombre: 'Programa ' + (L.length + 1), concursos: [], creado: Date.now() }; L.push(n); cambiado(); UI.programa = n.id; ir('programas'); };
    $('#nEp').onclick = () => { const pl = P.plantillas.find(x => x.id === $('#nPl').value); if (!pl) return toast('Primero crea una plantilla', true); const e = nuevoEpisodio(pl); P.episodios.push(e); cambiado(); UI.episodio = e.id; ir('contenido'); };
    $('#tipos').innerHTML = Object.entries(MODS).map(([k, d]) => `<div class="rec pick" data-k="${k}" style="padding:12px"><b style="font-size:15px">${esc(d.nombre)}</b><p class="ayuda" style="margin:6px 0 0">${esc(d.descripcion)}</p></div>`).join('');
    $$('#tipos .pick').forEach(el => el.onclick = () => nuevoConcurso(el.dataset.k));
    $('#impCon').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; toast('Importando ' + f.name + '…');
      try { await guardarYa(); const r = await fetch('/api/importar/concurso?tema=' + ($('#impTema').checked ? 1 : 0), { method: 'POST', body: f }); const j = await r.json(); if (!r.ok) throw new Error(j.error);
        await recargarProyecto(); toast(`Concurso importado con ${j.recursos} archivo(s)`); UI.plantilla = j.plantilla; const e1 = P.episodios.find(e => e.plantillaId === j.plantilla); if (e1) UI.episodio = e1.id; ir('plantillas'); }
      catch (err) { toast('No se pudo importar: ' + err.message, true); e.target.value = ''; }
    };
    $('#impAod').onchange = async e => {
      const fs = [...e.target.files], cfg = fs.find(f => /\.(js|txt)$/i.test(f.name)); if (!cfg) return toast('Falta el archivo config.js', true);
      toast('Importando…');
      try {
        await guardarYa(); await subir(fs.filter(f => f !== cfg)); await guardarYa();
        const r = await fetch('/api/importar/antes-o-despues', { method: 'POST', body: cfg }); const j = await r.json(); if (!r.ok) throw new Error(j.error);
        await recargarProyecto(); toast(`Importado: ${j.fotos} fotos` + (j.sinImagen ? ` (${j.sinImagen} sin imagen: añádelas en Concursos)` : ''), !!j.sinImagen); UI.episodio = j.episodio; ir('contenido');
      } catch (err) { toast('No se pudo importar: ' + err.message, true); }
    };
  };
  async function guardarYa() { clearTimeout(tGuardar); await guardar(); }
  const trDef = o => typeof o === 'string' ? (window.T ? window.T(o) : o) : Array.isArray(o) ? o.map(trDef) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, trDef(v)])) : o;
  function nuevaPlantilla(mod) { return trDef(nuevaPlantilla0(mod)); }
  function nuevaPlantilla0(mod) {
    const d = MODS[mod], reglas = {}; d.reglas.forEach(r => reglas[r.k] = r.def);
    return { id: uid('pl'), nombre: d.nombre, modulo: mod, reglas, sonidos: {}, vmix: [],
      escena: { titulo: d.nombre, subtitulo: String(new Date().getFullYear()), mostrarTitulo: true, diseno: 'completo', mostrarMarcador: !['paneles', 'rosco'].includes(mod), mostrarCrono: mod === 'rosco', ventanas: { invitado: { etiqueta: 'Invitado', foto: '' }, presentadores: { etiqueta: 'Presentan', foto: '' } } } };
  }
  function nuevoEpisodio(pl) {
    const e = nuevoEpisodio0(pl); e.nombre = trDef(e.nombre.replace(/\d+$/, '{0}')).replace('{0}', P.episodios.length + 1); e.jugadores = trDef(e.jugadores); e.rotulos = trDef(e.rotulos); return e;
  }
  function nuevoEpisodio0(pl) {
    return { id: uid('ep'), nombre: 'Episodio ' + (P.episodios.length + 1), plantillaId: pl.id, contenido: clone(MODS[pl.modulo].ejemplo || { items: [] }),
      jugadores: pl.modulo === 'paneles' ? [] : [{ nombre: 'Jugador 1', color: '#ff3d63' }, { nombre: 'Jugador 2', color: '#3d6bff' }],
      rotulos: { invitado: { nombre: '', detalle: 'Invitado' }, presentador: { nombre: '', detalle: 'Presenta' } }, crono: { segundos: pl.modulo === 'rosco' ? 150 : 30 } };
  }

  /* ---------- vista previa de prueba (sandbox) ---------- */
  function vistaPrevia(cont, plantillaId, episodioId, conControles, editar) {
    const url = `/salida/principal?demo=${encodeURIComponent(plantillaId)}&episodio=${encodeURIComponent(episodioId || '')}&sesion=${SESION}${editar ? '&editar=1&mute=1' : ''}`;
    cont.innerHTML = `<div class="prev"><iframe src="${url}"></iframe></div>` + (conControles ? `<div class="fila" style="margin:8px 0"><b>Prueba</b><span class="ayuda crece">No afecta al directo. Haz clic dentro para activar el sonido.</span><button class="peq" id="dReini">↺ Reiniciar prueba</button></div><div id="dCtl"></div>` : '');
    if (UI.demo) UI.demo.cerrar();
    const st = { ctx: null, estado: null, acciones: [] };
    UI.demo = EC.conectar({ rol: 'demo', demo: plantillaId, episodio: episodioId || '', sesion: SESION, controles: '1' }, msg => {
      if (msg.t === 'completo') { st.ctx = msg.ctx; st.estado = msg.estado; st.acciones = msg.acciones || []; }
      else if (msg.t === 'estado') { st.estado = msg.estado; st.acciones = msg.acciones || []; }
      UI.demoEstado = st.estado;
      if (conControles && $('#dCtl', cont)) controlesModulo($('#dCtl', cont), st, a => UI.demo.enviar({ t: 'accion', a }), true);
    });
    if (conControles) $('#dReini', cont).onclick = () => UI.demo.enviar({ t: 'demoReiniciar' });
  }

  /* ================= PLANTILLAS ================= */
  PAGINAS.plantillas = m => {
    if (!P.plantillas.length) { m.innerHTML = '<h1>Plantillas</h1><div class="aviso">No hay plantillas. Crea una desde Inicio eligiendo el tipo de concurso.</div>'; return; }
    if (!P.plantillas.some(p => p.id === UI.plantilla)) UI.plantilla = P.plantillas[0].id;
    const pl = P.plantillas.find(p => p.id === UI.plantilla), d = MODS[pl.modulo];
    pl.escena = pl.escena || {}; pl.reglas = pl.reglas || {}; pl.sonidos = pl.sonidos || {}; pl.vmix = pl.vmix || [];
    pl.escena.ventanas = pl.escena.ventanas || { invitado: {}, presentadores: {} };
    m.innerHTML = `<h1>Plantillas</h1><p class="sub">Cómo es y cómo suena cada concurso. Los cambios se ven al momento en la prueba de la derecha.</p>
      <div class="cols"><div class="tarj lista" id="lpl"></div>
      <div class="col2"><div>
        <div class="tarj"><div class="fila"><label class="c crece">Nombre de la plantilla<input id="plN"></label><button id="plDup">Duplicar</button><button id="plExp">⇪ Exportar</button><button id="plDel">${I('papelera')} Borrar</button></div>
          <p class="ayuda"><b>${esc(d.nombre)}</b>: ${esc(d.como || d.descripcion)}</p></div>
        <div class="tarj"><h2 style="margin-top:0">Escena</h2><div id="fEsc"></div>
          <h3>Pantalla dividida (ventanas)</h3><p class="ayuda">Sin foto la ventana queda transparente para poner debajo la cámara en vMix (huecos de 430×620 px en X 50 y X 1440, Y 250).</p><div id="fVen"></div></div>
        <div class="tarj"><h2 style="margin-top:0">Reglas</h2><div id="fReg"></div></div>
        <div class="tarj"><h2 style="margin-top:0">Aspecto de este concurso</h2><p class="ayuda">Colores, letras y fondo solo para esta plantilla. Lo que dejes «Por defecto» sale del <a href="#tema">Tema</a> del proyecto.</p><div id="fAsp"></div><div class="fila" style="margin-top:8px"><button class="peq" id="aspReset">Todo como el tema</button></div></div>

        <div class="tarj"><h2 style="margin-top:0">Posición y tamaño</h2><p class="ayuda">Activa el ajuste y arrastra en la prueba el letrero, el concurso, el marcador o el cronómetro. El círculo de la esquina cambia el tamaño. Se ajusta por separado para pantalla completa y dividida. Mantén Mayús para moverlo sin saltos de 10 px.</p>
          <div class="botonera"><button id="ajOn" class="${UI.editar ? 'on oro' : ''}">${UI.editar ? '✓ Ajustando' : I('vista') + ' Ajustar posiciones'}</button><button data-ajd="completo">Pantalla completa</button><button data-ajd="dividido">Pantalla dividida</button><button id="ajReset">Restablecer</button><button id="ajEd" class="rosa">${I('galeria')} Editor visual</button></div></div>
        <div class="tarj"><h2 style="margin-top:0">Sonidos por momento</h2><table class="t" id="tSon"></table></div>
        <div class="tarj"><h2 style="margin-top:0">Acciones en el mezclador</h2><p class="ayuda">Cuando pase algo en el concurso, el programa manda una orden a vMix o a OBS: un <i>Stinger</i> al ordenar, pasar a la cámara de quien pulsa, mostrar una fuente al acertar… El mezclador se elige en <a href="#salidas">Salidas y mezclador</a>. No se envían en modo ensayo.</p><div id="tVmix" class="reglas-mez"></div><button id="vAdd" class="peq" style="margin-top:8px">＋ Añadir acción</button></div>
      </div><div class="pl-prueba">
        <div class="tarj pl-prev"><div id="prev"></div></div>
      </div></div></div>`;
    $('#lpl').innerHTML = P.plantillas.map(p => `<div class="it ${p.id === pl.id ? 'sel' : ''}" data-id="${p.id}">${I('capas')} <span style="flex:1">${esc(p.nombre)}<br><small>${esc((MODS[p.modulo] || {}).nombre || p.modulo)}</small></span></div>`).join('');
    $$('#lpl .it').forEach(el => el.onclick = () => { UI.plantilla = el.dataset.id; ir('plantillas'); });
    let tPrev = null; const cambio = () => { cambiado(); clearTimeout(tPrev); };
    $('#plN').value = pl.nombre; $('#plN').oninput = e => { pl.nombre = e.target.value; cambio(); };
    $('#plDup').onclick = () => { const c = clone(pl); c.id = uid('pl'); c.nombre += ' (copia)'; P.plantillas.push(c); cambiado(); UI.plantilla = c.id; ir('plantillas'); };
    $('#plExp').onclick = async () => {
      await guardarYa(); const neps = P.episodios.filter(e => e.plantillaId === pl.id).length;
      modal('Exportar «' + pl.nombre + '»', `<p class="ayuda">Crea un archivo <b>.concurso</b> con la plantilla y todas las imágenes, vídeos, sonidos y fuentes que usa. Se importa en otro ordenador desde Inicio.</p>
        <label class="ch"><input type="checkbox" id="xEp" ${neps ? 'checked' : 'disabled'}> Incluir sus episodios (${neps})</label><label class="ch"><input type="checkbox" id="xTe"> Incluir el tema (colores, fuentes, fondo)</label>
        <label class="c" style="margin-top:8px">Descripción (para la galería)<input id="xDe" placeholder="Para qué sirve, cómo se juega…"></label>
        <div class="fila" style="margin-top:8px"><a class="btn rosa" id="xGo">⇩ Descargar archivo</a><button id="xGal">${I('galeria')} Guardar en mi galería</button></div><p class="ayuda">«Mi galería» está en todos tus proyectos de este ordenador (carpeta Proyectos/_galeria).</p>`, c => {
        $('#xGal', c).onclick = async () => { await api('/api/galeria/guardar', { method: 'POST', body: { plantilla: pl.id, episodios: $('#xEp', c).checked, tema: $('#xTe', c).checked, descripcion: $('#xDe', c).value } }); cerrarModal(); toast('Guardada en tu galería'); };
        const url = () => `/api/exportar?plantilla=${encodeURIComponent(pl.id)}&episodios=${$('#xEp', c).checked ? 1 : 0}&tema=${$('#xTe', c).checked ? 1 : 0}`;
        const a = $('#xGo', c); a.href = url(); a.setAttribute('download', (pl.nombre || 'plantilla') + '.concurso'); $$('input', c).forEach(i => i.onchange = () => a.href = url()); a.onclick = () => setTimeout(cerrarModal, 300);
      });
    };
    $('#plDel').onclick = () => { const n = P.episodios.filter(e => e.plantillaId === pl.id).length; if (n) return toast(`La usan ${n} episodio(s). Bórralos o cámbialos antes.`, true); if (confirm(`¿Borrar la plantilla «${pl.nombre}»?`)) { P.plantillas = P.plantillas.filter(x => x !== pl); cambiado(); ir('plantillas'); } };
    $('#fEsc').appendChild(formCampos([
      { k: 'titulo', label: 'Título del letrero (letra de neón)', tipo: 'texto' }, { k: 'subtitulo', label: 'Subtítulo (letras grandes)', tipo: 'texto' },
      { k: 'mostrarTitulo', label: 'Mostrar el letrero', tipo: 'bool', def: true },
      { k: 'diseno', label: 'Diseño al cargar', tipo: 'select', opciones: [['completo', 'Pantalla completa'], ['dividido', 'Pantalla dividida (invitado · concurso · presentadores)']], def: 'completo' },
      { k: 'mostrarMarcador', label: 'Marcador visible al empezar', tipo: 'bool' }, { k: 'mostrarCrono', label: 'Cronómetro visible al empezar', tipo: 'bool' },
      { k: 'comodines', label: 'Comodines de cada jugador (separados por comas; «50:50» y «Público» funcionan solos en Preguntas)', tipo: 'texto' },
      { k: 'turnoAlPulsar', label: 'Dar el turno a quien pulsa primero', tipo: 'bool', def: true },
      { k: 'tiempoRespuesta', label: 'Pulsadores: segundos para responder tras pulsar (0 = sin límite; sale una cuenta atrás)', tipo: 'numero', def: 0 },
      { k: 'penalAdelanto', label: 'Pulsadores: segundos de castigo a quien pulsa antes de que se armen (0 = sin castigo)', tipo: 'numero', def: 0 },
      // 3.14: transiciones de entrada (al cargarlo en el directo) y de salida (antes de pasar al siguiente)
      { k: 'transicionEntrada', label: 'Transición de entrada (al cargarlo en el directo)', tipo: 'select', def: '', opciones: [['', '— Ninguna —']].concat((P.transiciones || []).map(t => [t.id, t.nombre])) },
      { k: 'transicionSalida', label: 'Transición de salida (antes de pasar al concurso siguiente)', tipo: 'select', def: '', opciones: [['', '— Ninguna —']].concat((P.transiciones || []).map(t => [t.id, t.nombre])) }
    ], pl.escena, cambio));
    const fv = $('#fVen');
    [['invitado', 'Ventana izquierda'], ['presentadores', 'Ventana derecha']].forEach(([k, t]) => {
      const v = pl.escena.ventanas[k] = pl.escena.ventanas[k] || {};
      const row = document.createElement('div'); row.className = 'fila'; row.style.marginBottom = '8px';
      row.innerHTML = `<label class="c crece" style="margin:0">${t} · etiqueta<input value="${esc(v.etiqueta || '')}"></label>`;
      row.querySelector('input').oninput = e => { v.etiqueta = e.target.value; cambio(); };
      row.appendChild(campoRecurso(v.foto, 'imagen', id => { v.foto = id; cambio(); })); fv.appendChild(row);
    });
    // Aspecto propio de la plantilla (manda sobre el tema)
    const pintaAspecto = () => {
      const A = pl.aspecto = pl.aspecto || {}; A.colores = A.colores || {}; A.fuentes = A.fuentes || {}; A.fondo = A.fondo || {};
      const box = $('#fAsp'); box.innerHTML = '';
      const NC = { neon: 'Neón (principal)', oro: 'Oro (acento)', placa: 'Placas', texto: 'Texto', tapado: 'Panel tapado', acierto: 'Acierto', fallo: 'Fallo', fondoArriba: 'Fondo arriba', fondoAbajo: 'Fondo abajo' };
      const g = document.createElement('div'); g.className = 'asp-col'; g.appendChild(formCampos(Object.entries(NC).map(([k, n]) => ({ k, label: n, tipo: 'color' })), A.colores, cambio)); box.appendChild(g);
      const fu = [['', '— Como el tema —'], ['DL Script', 'Pacifico (neón manuscrito)'], ['DL Leyendas', 'Fraunces itálica (grande)'], ['Inter', 'Inter (texto)'], ['Georgia', 'Georgia'], ['Arial Black', 'Arial Black'], ['Impact', 'Impact']].concat(recs('fuente').map(r => ['rec:' + r.id, r.nombre]));
      box.appendChild(formCampos([{ k: 'rotulo', label: 'Letra de neón (títulos)', tipo: 'select', opciones: fu, def: '' }, { k: 'grande', label: 'Letras grandes', tipo: 'select', opciones: fu, def: '' }, { k: 'texto', label: 'Texto normal', tipo: 'select', opciones: fu, def: '' }], A.fuentes, cambio));
      const fondoF = formCampos([{ k: 'tipo', label: 'Fondo', tipo: 'select', def: '', opciones: [['', '— Como el tema —'], ['ciudad', 'Ciudad de neón'], ['degradado', 'Degradado de colores'], ['imagen', 'Imagen de la biblioteca'], ['video', 'Vídeo en bucle de la biblioteca'], ['transparente', 'Transparente']] }], A.fondo, () => { cambio(); pintaAspecto(); });
      box.appendChild(fondoF);
      if (A.fondo.tipo === 'imagen' || A.fondo.tipo === 'video') { const r = document.createElement('div'); r.className = 'fila'; r.innerHTML = '<span>Archivo:</span>'; r.appendChild(campoRecurso(A.fondo.recurso, A.fondo.tipo, v => { A.fondo.recurso = v; cambio(); })); box.appendChild(r); }
    };
    pintaAspecto();
    $('#aspReset').onclick = () => { if (!confirm('¿Quitar el aspecto propio de esta plantilla y usar el del tema?')) return; delete pl.aspecto; cambio(); pintaAspecto(); };
    $('#fReg').appendChild(d.reglas.length ? formCampos(d.reglas, pl.reglas, cambio) : Object.assign(document.createElement('p'), { className: 'ayuda', textContent: 'Este concurso no tiene reglas configurables.' }));
    const tSon = $('#tSon'); tSon.innerHTML = '<tr><th>Momento</th><th>Sonido</th><th></th></tr>';
    const etiquetas = Object.assign({}, d.eventos, { suspense: 'Suspense (en bucle mientras se espera)', contador: 'Contador de la cifra (cada tic)' });
    Object.keys(d.sonidos).forEach(k => {
      const tr = document.createElement('tr'); tr.innerHTML = `<td>${esc(etiquetas[k] || k)}</td><td></td><td><button class="peq">▶</button></td>`;
      const sel = selectSonido(pl.sonidos[k] || d.sonidos[k], v => { if (v === d.sonidos[k]) delete pl.sonidos[k]; else pl.sonidos[k] = v; cambio(); });
      tr.children[1].appendChild(sel); tr.querySelector('button').onclick = () => probarSonido(sel.value); tSon.appendChild(tr);
    });
    const FN_OBS = [['escena', 'Cambiar a la escena'], ['mostrar', 'Mostrar fuente'], ['ocultar', 'Ocultar fuente'], ['alternar', 'Mostrar u ocultar fuente'], ['media', 'Reiniciar vídeo o audio'], ['repeticion', 'Guardar repetición'], ['grabar', 'Empezar a grabar'], ['pararGrabacion', 'Parar la grabación']];
    const mezDe = r => r.mezclador === 'obs' ? 'obs' : 'vmix';
    // Eventos de cualquier concurso que también sirven para las reglas (3.14)
    const EV_REGLAS = Object.assign({}, d.eventos, { transicionInicio: 'Empieza una transición', transicionFin: 'Acaba una transición' });
    const pintaVmix = () => {
      const t = $('#tVmix'), MZ = mezcladorP(), dos = MZ === 'ambos';
      t.innerHTML = pl.vmix.length ? '' : '<p class="ayuda">Ninguna acción.</p>';
      pl.vmix.forEach((r, i) => {
        if (r.mezclador === 'plato') { // regla de PlatóLive: lanzar una transición (no depende del mezclador)
          const tr = document.createElement('div'); tr.className = 'regla-mez';
          tr.innerHTML = `<span class="tag">Transición</span><label class="c crece">Cuando<select data-f="ev">${Object.entries(EV_REGLAS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
            <label class="c crece">Lanzar<select data-f="in">${(P.transiciones || []).map(t => `<option value="${esc(t.id)}">${esc(t.nombre)}</option>`).join('') || '<option value="">(crea una en Transiciones)</option>'}</select></label>
            <label class="c">Retardo ms<input data-f="ret" type="number" min="0" style="width:90px"></label><button class="peq" title="Quitar">${I('papelera')}</button>`;
          const g = k => $(`[data-f="${k}"]`, tr); g('ev').value = r.evento; g('in').value = r.input || ''; g('ret').value = r.retardo || 0;
          if (!r.input && g('in').value) { r.input = g('in').value; }
          g('ev').onchange = () => { r.evento = g('ev').value; cambio(); }; g('in').onchange = () => { r.input = g('in').value; cambio(); }; g('ret').oninput = () => { r.retardo = Number(g('ret').value) || 0; cambio(); };
          tr.querySelector('button').onclick = () => { pl.vmix.splice(i, 1); cambio(); pintaVmix(); }; t.appendChild(tr); return;
        }
        const tr = document.createElement('div'), obs = mezDe(r) === 'obs', apagada = (obs && !usaObs()) || (!obs && !usaVmix());
        tr.className = 'regla-mez' + (apagada ? ' apagada' : '');
        const campo = (et, html, cls = '') => `<label class="c ${cls}">${et}${html}</label>`;
        tr.innerHTML = `${dos ? campo('Mezclador', '<select data-f="mez"><option value="vmix">vMix</option><option value="obs">OBS</option></select>') : `<span class="tag">${obs ? 'OBS' : 'vMix'}</span>`}
          ${campo('Cuando', `<select data-f="ev">${Object.entries(EV_REGLAS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>`, 'crece')}
          ${campo('Acción', obs ? `<select data-f="fn">${FN_OBS.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>` : '<input data-f="fn" type="text" list="fnVmix" placeholder="Stinger1">', 'crece')}
          ${campo(obs ? 'Escena o fuente' : 'Entrada', `<input data-f="in" type="text" placeholder="${obs ? 'nombre o {camara}' : 'nº, nombre o {camara}'}" title="{camara} = ${obs ? 'la escena (al cambiar de escena) o la fuente de OBS' : 'la entrada de vMix'} del jugador que pulsa o tiene el turno (Concursos → Preguntas y jugadores)">`, 'crece')}
          ${campo(obs ? 'En la escena' : 'Valor', `<input data-f="val" type="text" placeholder="${obs ? 'vacío: la actual' : ''}">`)}
          ${campo('Retardo ms', '<input data-f="ret" type="number" min="0" style="width:90px">')}
          <button class="peq" title="Quitar">${I('papelera')}</button>${apagada ? `<p class="ayuda" style="flex-basis:100%;margin:0">Es de ${obs ? 'OBS' : 'vMix'} y el proyecto usa ${({ vmix: 'vMix', obs: 'OBS', ninguno: 'otro mezclador' })[MZ]}: no se envía.</p>` : ''}`;
        const g = k => $(`[data-f="${k}"]`, tr);
        if (dos) { g('mez').value = mezDe(r); g('mez').onchange = () => { r.mezclador = g('mez').value; r.funcion = r.mezclador === 'obs' ? 'escena' : 'Cut'; cambio(); pintaVmix(); }; }
        g('ev').value = r.evento; g('fn').value = r.funcion || ''; g('in').value = r.input || ''; g('val').value = r.valor || ''; g('ret').value = r.retardo || 0;
        g('ev').onchange = () => { r.evento = g('ev').value; cambio(); }; g('fn').oninput = g('fn').onchange = () => { r.funcion = g('fn').value.trim(); cambio(); };
        g('in').oninput = () => { r.input = g('in').value; cambio(); }; g('val').oninput = () => { r.valor = g('val').value; cambio(); }; g('ret').oninput = () => { r.retardo = Number(g('ret').value) || 0; cambio(); };
        tr.querySelector('button').onclick = () => { pl.vmix.splice(i, 1); cambio(); pintaVmix(); }; t.appendChild(tr);
      });
    };
    if (!$('#fnVmix')) document.body.insertAdjacentHTML('beforeend', `<datalist id="fnVmix">${['Cut', 'Fade', 'Stinger1', 'Stinger2', 'Merge', 'OverlayInput1In', 'OverlayInput1Out', 'OverlayInput2In', 'OverlayInput2Out', 'PreviewInput', 'ActiveInput', 'Play', 'Pause', 'Restart', 'SetText', 'SetImage', 'StartRecording', 'StopRecording', 'ReplayMarkIn', 'ReplayMarkOut'].map(f => `<option value="${f}">`).join('')}</datalist>`);
    pintaVmix();
    const mezNuevo = () => usaVmix() ? 'vmix' : 'obs';
    $('#vAdd').insertAdjacentHTML('afterend', ' <button id="vCam" class="peq" title="Cuando alguien pulsa primero, el mezclador pasa a su cámara (se pone en Concursos → Preguntas y jugadores)">＋ Pasar a la cámara de quien pulsa</button>');
    $('#vCam').insertAdjacentHTML('afterend', ' <button id="vTr" class="peq" title="Cuando pase algo en el concurso, se reproduce una transición de la página Transiciones">＋ Lanzar una transición</button>');
    $('#vTr').onclick = () => { if (!(P.transiciones || []).length) return toast('Primero crea una transición en la página Transiciones', true); pl.vmix.push({ mezclador: 'plato', evento: Object.keys(d.eventos)[0], funcion: 'transicion', input: P.transiciones[0].id, valor: '', retardo: 0 }); cambio(); pintaVmix(); };
    $('#vCam').onclick = () => { if (usaVmix()) pl.vmix.push({ evento: 'pulsado', funcion: 'Cut', input: '{camara}', valor: '', retardo: 0 }); if (usaObs()) pl.vmix.push({ mezclador: 'obs', evento: 'pulsado', funcion: 'escena', input: '{camara}', valor: '', retardo: 0 }); cambio(); pintaVmix(); };
    $('#vAdd').onclick = () => { const z = mezNuevo(); pl.vmix.push(z === 'obs' ? { mezclador: 'obs', evento: Object.keys(d.eventos)[0], funcion: 'escena', input: '', valor: '', retardo: 0 } : { evento: Object.keys(d.eventos)[0], funcion: 'Stinger1', input: '', valor: '', retardo: 0 }); cambio(); pintaVmix(); };
    const ep = P.episodios.find(e => e.plantillaId === pl.id);
    vistaPrevia($('#prev'), pl.id, ep ? ep.id : '', true, UI.editar);
    $('#ajOn').onclick = () => { UI.editar = !UI.editar; ir('plantillas'); };
    $('#ajEd').onclick = () => { UI.plantilla = pl.id; ir('editor'); };
    $$('[data-ajd]').forEach(b => b.onclick = () => UI.demo && UI.demo.enviar({ t: 'accion', a: { m: 'diseno', v: b.dataset.ajd } }));
    $('#ajReset').onclick = () => { const dis = (UI.demoEstado && UI.demoEstado.diseno) || 'completo'; if (pl.escena.ajustes) delete pl.escena.ajustes[dis]; cambiado(true); toast('Posiciones originales en ' + (dis === 'dividido' ? 'pantalla dividida' : 'pantalla completa')); };
    UI.alAjuste = m => { pl.escena.ajustes = pl.escena.ajustes || {}; const a = pl.escena.ajustes[m.diseno] = pl.escena.ajustes[m.diseno] || {}; a[m.k] = m.v; cambiado(true); };
  };

  /* ================= CONTENIDO ================= */
  PAGINAS.contenido = m => {
    if (!P.episodios.length) { m.innerHTML = '<h1>Contenido</h1><div class="aviso">No hay episodios. Crea uno en Inicio.</div>'; return; }
    if (!P.episodios.some(e => e.id === UI.episodio)) UI.episodio = P.episodios[0].id;
    const ep = P.episodios.find(e => e.id === UI.episodio), pl = P.plantillas.find(p => p.id === ep.plantillaId);
    if (!pl) { m.innerHTML = '<div class="aviso">Este episodio no tiene plantilla.</div>'; return; }
    const d = MODS[pl.modulo]; ep.contenido = ep.contenido || { items: [] }; ep.contenido.items = ep.contenido.items || []; ep.jugadores = ep.jugadores || []; ep.rotulos = ep.rotulos || { invitado: {}, presentador: {} }; ep.crono = ep.crono || { segundos: 30 };
    m.innerHTML = `<h1>Contenido</h1><p class="sub">Lo que sale en cada emisión.</p>
      <div class="cols"><div class="tarj lista" id="leps"></div><div>
        <div class="tarj"><div class="fila"><label class="c crece">Nombre del concurso<input id="eN"></label><label class="c">Plantilla<select id="ePl"></select></label></div></div>
        <div class="tarj"><h2 style="margin-top:0">${esc(d.nombre)}</h2><p class="ayuda">${esc(d.ayudaContenido || '')}</p><table class="t" id="tIt"></table>
          <div class="fila" style="margin-top:10px"><button class="rosa" id="iAdd">＋ Añadir fila</button><button id="iIA" title="Escribe filas nuevas con inteligencia artificial a partir de un tema o de un texto">${I('estrella')} Generar con IA</button>${pl.modulo === 'rosco' ? '<button id="iAbc" title="Añade una fila por cada letra que falte y ordena el rosco de la A a la Z">Completar el abecedario</button>' : ''}<button id="iPeg">${I('copiar')} Pegar desde hoja de cálculo</button><button id="iCsv">⇩ CSV</button>${d.campos.some(c => c.tipo === 'imagen') ? '<div class="soltar" id="iDrop" style="flex:1;margin:0;padding:10px">Suelta aquí varias imágenes y se crea una fila por cada una</div>' : ''}</div></div>
        <div class="tarj"><h2 style="margin-top:0">Hoja enlazada <span class="ayuda" style="font-weight:400;font-size:13px">(opcional)</span></h2><p class="ayuda">Lleva el contenido en Google Sheets (o en un CSV) y el programa lo trae solo. En Google Sheets: Compartir → «Cualquier persona con el enlace» y pega aquí el enlace de la pestaña. La primera fila, con los títulos de las columnas: <b>${d.campos.map(c => esc(c.label)).join(' · ')}</b>. Las imágenes, por nombre de archivo de la biblioteca. Lo de la hoja sustituye a las filas de aquí.</p>
          <div class="fila"><label class="c crece">Enlace de la hoja o ruta de un CSV<input id="fuU" placeholder="https://docs.google.com/spreadsheets/d/…"></label><label class="c">Actualizar<select id="fuC"><option value="0">Solo a mano</option><option value="30">Cada 30 s</option><option value="60">Cada minuto</option><option value="300">Cada 5 minutos</option></select></label><button id="fuA">⟳ Actualizar ahora</button></div><div id="fuE" class="ayuda" style="margin-top:6px"></div></div>
        <div class="col2"><div class="tarj"><h2 style="margin-top:0">Rótulos (pantalla dividida)</h2><div id="fRot"></div></div>
          <div class="tarj"><h2 style="margin-top:0">Jugadores y tiempo</h2><div id="fJug"></div><button class="peq" id="jAdd">＋ Jugador</button><label class="c" style="margin-top:12px">Segundos del cronómetro<input type="number" id="cS" min="5" max="3600"></label></div></div>
        <div class="tarj"><h2 style="margin-top:0">Prueba</h2><div id="prev"></div></div>
      </div></div>`;
    $('#leps').innerHTML = P.episodios.map(e => `<div class="it ${e.id === ep.id ? 'sel' : ''}" data-id="${e.id}">${I('clapper')} <span style="flex:1">${esc(e.nombre)}</span>${INFO.directo === e.id ? '<span class="tag vivo">VIVO</span>' : ''}</div>`).join('');
    $$('#leps .it').forEach(el => el.onclick = () => { UI.episodio = el.dataset.id; ir('contenido'); });
    $('#eN').value = ep.nombre; $('#eN').oninput = e => { ep.nombre = e.target.value; cambiado(); };
    ep.fuente = ep.fuente || { url: '', cada: 0 };
    const pintaFuente = () => { const f = ep.fuente; $('#fuE').innerHTML = !f.url ? '' : f.error ? `<span class="${f.pendiente ? '' : 'mal'}">${esc(f.error)}</span>` : f.ultima ? `✓ ${f.filas} fila(s) · última vez ${new Date(f.ultima).toLocaleTimeString()}${f.faltanImagenes ? ` · <span class="mal">${f.faltanImagenes} imagen(es) no están en la biblioteca</span>` : ''}` : 'Aún no se ha traído'; };
    UI.pintaFuente = (id) => { if (id === ep.id && $('#fuE')) { pintaFuente(); if (!document.activeElement || !document.activeElement.closest('#tIt')) ir('contenido'); } };
    $('#fuU').value = ep.fuente.url || ''; $('#fuC').value = String(ep.fuente.cada || 0); pintaFuente();
    $('#fuU').onchange = e => { ep.fuente.url = e.target.value.trim(); ep.fuente.error = ''; cambiado(); pintaFuente(); };
    $('#fuC').onchange = e => { ep.fuente.cada = Number(e.target.value); cambiado(); };
    $('#fuA').onclick = async () => {
      ep.fuente.url = $('#fuU').value.trim(); if (!ep.fuente.url) return toast('Pega primero el enlace de la hoja', true);
      if (ep.contenido.items.length && !ep.fuente.ultima && !confirm(`Lo de la hoja sustituirá a las ${ep.contenido.items.length} filas actuales. ¿Seguir?`)) return;
      await guardarYa(); $('#fuE').textContent = 'Trayendo la hoja…';
      try { let r = await api('/api/fuente/sincronizar', { method: 'POST', body: { episodio: ep.id } });
        if (r.pendiente && confirm('Este episodio está en directo y cambia el número de filas: la partida empezará de nuevo. ¿Aplicar ya?')) r = await api('/api/fuente/sincronizar', { method: 'POST', body: { episodio: ep.id, forzar: true } });
        toast(r.cambiado ? `Contenido actualizado: ${r.filas} fila(s)` : r.pendiente ? 'Pendiente de aplicar' : 'Sin cambios'); }
      catch (e) { toast(e.message, true); }
    };
    $('#ePl').innerHTML = P.plantillas.filter(p => p.modulo === pl.modulo).map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join(''); $('#ePl').value = pl.id;
    $('#ePl').onchange = e => { ep.plantillaId = e.target.value; cambiado(); ir('contenido'); };
    let tPrev = null; const refPrev = () => { clearTimeout(tPrev); };
    const cambio = () => { cambiado(); refPrev(); };
    const pintaItems = () => {
      const t = $('#tIt'), items = ep.contenido.items;
      t.innerHTML = `<tr><th>#</th>${d.campos.map(c => `<th>${esc(c.label)}</th>`).join('')}<th></th></tr>`;
      items.forEach((it, i) => {
        const tr = document.createElement('tr'); tr.innerHTML = `<td><b>${i + 1}</b></td>`;
        d.campos.forEach(c => {
          const td = document.createElement('td');
          if (c.tipo === 'imagen' || c.tipo === 'audio') td.appendChild(campoRecurso(it[c.k], c.tipo, v => { it[c.k] = v; cambio(); }));
          else if (c.tipo === 'select') { const s = document.createElement('select'); s.innerHTML = c.opciones.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join(''); s.value = it[c.k] || c.opciones[0][0]; s.onchange = () => { it[c.k] = s.value; cambio(); }; td.appendChild(s); }
          else if (c.tipo === 'color') { const x = document.createElement('input'); x.type = 'color'; x.value = it[c.k] || '#ff3d63'; x.oninput = () => { it[c.k] = x.value; cambio(); }; td.appendChild(x); const b = document.createElement('button'); b.className = 'peq'; b.textContent = 'auto'; b.title = 'Color automático'; b.onclick = () => { delete it[c.k]; cambio(); }; td.appendChild(b); }
          else if (c.tipo === 'area') { const x = document.createElement('textarea'); x.rows = 5; x.style.width = '100%'; x.style.minWidth = '260px'; x.value = it[c.k] || ''; x.oninput = () => { it[c.k] = x.value; cambio(); }; td.appendChild(x); }
          else { const x = document.createElement('input'); x.type = c.tipo === 'numero' ? 'number' : 'text'; x.value = it[c.k] == null ? '' : it[c.k]; x.oninput = () => { it[c.k] = c.tipo === 'numero' ? Number(x.value) : x.value; cambio(); avisoLargo(x, c, d.id); }; td.appendChild(x); avisoLargo(x, c, d.id); }
          tr.appendChild(td);
        });
        const acc = document.createElement('td'); acc.style.whiteSpace = 'nowrap';
        acc.innerHTML = `<button class="peq" data-a="up" ${i ? '' : 'disabled'}>▲</button><button class="peq" data-a="down" ${i < items.length - 1 ? '' : 'disabled'}>▼</button><button class="peq" data-a="del">${I('papelera')}</button>`;
        acc.onclick = e => { const a = e.target.dataset.a; if (!a) return; if (a === 'del') items.splice(i, 1); else { const j = a === 'up' ? i - 1 : i + 1;[items[i], items[j]] = [items[j], items[i]]; } cambio(); pintaItems(); };
        tr.appendChild(acc); t.appendChild(tr);
      });
    };
    pintaItems();
    $('#iPeg').onclick = () => pegarHoja(d, ep, () => { cambio(); pintaItems(); });
    $('#iCsv').onclick = () => {
      const q = v => { v = v == null ? '' : String(v); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      const filas = [d.campos.map(c => c.label)].concat(ep.contenido.items.map(it => d.campos.map(c => c.tipo === 'imagen' || c.tipo === 'audio' ? ((P.recursos.find(r => r.id === it[c.k]) || {}).nombre || '') : c.tipo === 'area' ? String(it[c.k] || '').split(/\r?\n/).filter(Boolean).join('; ') : it[c.k])));
      const blob = new Blob(['\ufeff' + filas.map(f => f.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (ep.nombre || 'contenido') + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    if ($('#iAbc')) $('#iAbc').onclick = () => {
      const abc = (window.IDIOMA === 'en' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ').split(''), its = ep.contenido.items, tiene = new Set(its.map(x => String(x.letra || '').trim().toUpperCase()));
      const faltan = abc.filter(l => !tiene.has(l)); faltan.forEach(l => its.push({ letra: l, tipo: l === 'Ñ' || l === 'X' ? 'contiene' : 'empieza', definicion: '', respuesta: '' }));
      const pos = l => { const i = abc.indexOf(String(l || '').trim().toUpperCase()); return i < 0 ? 99 : i; }; its.sort((a, b) => pos(a.letra) - pos(b.letra));
      cambio(); pintaItems(); toast(faltan.length ? `${faltan.length} letras añadidas: ${faltan.join(' ')}. Rellena sus definiciones.` : 'El rosco ya tiene todas las letras (ordenado de la A a la Z)');
    };
    $('#iIA').onclick = () => generarIA(pl.modulo, d, items => { ep.contenido.items.push(...items); cambio(); pintaItems(); });
    $('#iAdd').onclick = () => { const it = {}; d.campos.forEach(c => it[c.k] = c.tipo === 'select' ? c.opciones[0][0] : c.tipo === 'numero' ? 1 : ''); ep.contenido.items.push(it); cambio(); pintaItems(); };
    if ($('#iDrop')) zonaSubida($('#iDrop'), 'image/*', subidos => { const ci = d.campos.find(c => c.tipo === 'imagen').k, ct = d.campos.find(c => c.tipo === 'texto'); subidos.filter(r => r.tipo === 'imagen').forEach(r => { const it = {}; d.campos.forEach(c => it[c.k] = c.tipo === 'select' ? c.opciones[0][0] : ''); it[ci] = r.id; if (ct) it[ct.k] = r.nombre.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); ep.contenido.items.push(it); }); cambio(); pintaItems(); });
    const fr = $('#fRot');
    [['invitado', 'Invitado (izquierda)'], ['presentador', 'Presentadores (derecha)']].forEach(([k, t]) => {
      const r = ep.rotulos[k] = ep.rotulos[k] || {}; const h = document.createElement('div'); h.innerHTML = `<h3>${t}</h3>`; fr.appendChild(h);
      fr.appendChild(formCampos([{ k: 'nombre', label: 'Nombre', tipo: 'texto' }, { k: 'detalle', label: 'Detalle (cargo, profesión…)', tipo: 'texto' }], r, cambio));
    });
    const pintaJug = () => {
      const f = $('#fJug'); f.innerHTML = ep.jugadores.length ? '' : '<p class="ayuda">Sin marcador.</p>';
      ep.jugadores.forEach((j, i) => { const r = document.createElement('div'); r.className = 'fila'; r.style.marginBottom = '6px'; r.innerHTML = `<input type="color" value="${esc(j.color || '#ff3d63')}"><input class="crece" value="${esc(j.nombre || '')}">${usaVmix() ? `<input data-cam="camara" style="width:110px" placeholder="Cámara vMix" title="Número o nombre de la entrada de vMix con la cámara de este jugador (para {camara} en las acciones de vMix)" value="${esc(j.camara || '')}">` : ''}${usaObs() ? `<input data-cam="escenaObs" style="width:130px" placeholder="Escena OBS" title="Escena de OBS con la cámara de este jugador (para {camara} al cambiar de escena)" value="${esc(j.escenaObs || '')}"><input data-cam="fuenteObs" style="width:130px" placeholder="Fuente OBS" title="Fuente de OBS con la cámara de este jugador (para mostrarla u ocultarla y para encajarla en su marco)" value="${esc(j.fuenteObs || '')}">` : ''}<button class="peq">${I('papelera')}</button>`; const [c, n] = $$('input', r); c.oninput = () => { j.color = c.value; cambio(); }; n.oninput = () => { j.nombre = n.value; cambio(); }; $$('[data-cam]', r).forEach(x => x.oninput = () => { j[x.dataset.cam] = x.value.trim(); cambio(); }); r.querySelector('button').onclick = () => { ep.jugadores.splice(i, 1); cambio(); pintaJug(); }; f.appendChild(r); });
    };
    pintaJug(); $('#jAdd').onclick = () => { ep.jugadores.push({ nombre: 'Jugador ' + (ep.jugadores.length + 1), color: ['#ff3d63', '#3d6bff', '#2f9e5f', '#f5b82e'][ep.jugadores.length % 4] }); cambio(); pintaJug(); };
    $('#cS').value = ep.crono.segundos || 30; $('#cS').oninput = e => { ep.crono.segundos = Number(e.target.value) || 30; cambio(); };
    vistaPrevia($('#prev'), pl.id, ep.id, true);
  };

  /* pegar filas copiadas de Excel, Google Sheets o un CSV */
  function leerTabla(txt) {
    txt = String(txt || '').replace(/^﻿/, ''); const sep = txt.includes('\t') ? '\t' : (txt.split('\n')[0].split(';').length >= txt.split('\n')[0].split(',').length ? ';' : ',');
    const filas = []; let f = [], c = '', q = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (q) { if (ch === '"' && txt[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
      else if (ch === '"' && c === '') q = true;
      else if (ch === sep) { f.push(c); c = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; f.push(c); filas.push(f); f = []; c = ''; }
      else c += ch;
    }
    if (c !== '' || f.length) { f.push(c); filas.push(f); }
    return filas.filter(r => r.some(x => x.trim()));
  }
  function pegarHoja(d, ep, alAcabar) {
    const cols = d.campos;
    modal('Pegar desde hoja de cálculo', `<p class="ayuda">Copia las filas en Excel o Google Sheets y pégalas aquí (Ctrl+V). Las columnas, en este orden: <b>${cols.map(c => esc(c.label)).join(' · ')}</b>. Si la primera fila son los títulos, se salta sola. Las imágenes se buscan por nombre de archivo en la biblioteca.${cols.some(c => c.tipo === 'area') ? ' Para varias respuestas en una celda, sepáralas con «;».' : ''}</p>
      <textarea id="pgT" rows="8" style="width:100%;font-family:ui-monospace,monospace" placeholder="Pega aquí…"></textarea><div id="pgV" style="max-height:260px;overflow:auto;margin:8px 0"></div>
      <div class="fila"><button class="rosa" id="pgA" disabled>Añadir al final</button><button id="pgS" disabled>Sustituir todo</button><span class="ayuda crece" id="pgN"></span></div>`, c => {
      let filas = [];
      const conv = (col, v) => {
        v = String(v == null ? '' : v).trim();
        if (col.tipo === 'numero') { if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(v)) return Number(v.replace(/\./g, '').replace(',', '.')); return Number(v.replace(',', '.')) || 0; } // «1.706» = mil setecientos seis; «172,5» y «172.5» = decimales
        if (col.tipo === 'select') { const o = col.opciones.find(o => o[0].toLowerCase() === v.toLowerCase() || o[1].toLowerCase() === v.toLowerCase()); return o ? o[0] : col.opciones[0][0]; }
        if (col.tipo === 'imagen' || col.tipo === 'audio') { const r = P.recursos.find(r => r.nombre.toLowerCase() === v.toLowerCase() || r.nombre.replace(/\.[^.]+$/, '').toLowerCase() === v.toLowerCase()); return r ? r.id : ''; }
        if (col.tipo === 'area') return v.split(/\s*;\s*|\r?\n/).filter(Boolean).join('\n');
        return v;
      };
      const ver = () => {
        filas = leerTabla($('#pgT', c).value);
        if (filas.length && filas[0].some((x, i) => cols[i] && x.trim().toLowerCase() === cols[i].label.toLowerCase())) filas.shift();
        const imgFalta = filas.reduce((n, f) => n + cols.filter((col, i) => col.tipo === 'imagen' && (f[i] || '').trim() && !conv(col, f[i])).length, 0);
        $('#pgV', c).innerHTML = filas.length ? '<table class="t"><tr>' + cols.map(x => `<th>${esc(x.label)}</th>`).join('') + '</tr>' + filas.slice(0, 50).map(f => '<tr>' + cols.map((x, i) => `<td>${esc(f[i] || '')}</td>`).join('') + '</tr>').join('') + '</table>' : '';
        $('#pgN', c).textContent = filas.length ? `${filas.length} fila(s)` + (imgFalta ? ` · ${imgFalta} imagen(es) no encontradas en la biblioteca` : '') : '';
        $('#pgA', c).disabled = $('#pgS', c).disabled = !filas.length;
      };
      $('#pgT', c).oninput = ver;
      const meter = sust => { const nuevos = filas.map(f => { const it = {}; cols.forEach((col, i) => it[col.k] = conv(col, f[i])); return it; }); if (sust && !confirm(`¿Sustituir las ${ep.contenido.items.length} filas actuales?`)) return; ep.contenido.items = sust ? nuevos : ep.contenido.items.concat(nuevos); cerrarModal(); toast(nuevos.length + ' fila(s) ' + (sust ? 'puestas' : 'añadidas')); alAcabar(); };
      $('#pgA', c).onclick = () => meter(false); $('#pgS', c).onclick = () => meter(true);
      setTimeout(() => $('#pgT', c).focus(), 50);
    });
  }

  /* ================= CONCURSOS (antes Plantillas + Contenido) =================
     Un concurso = sus preguntas y jugadores (episodio) + sus ajustes y aspecto (plantilla). Se editan juntos. */
  function nuevoConcurso(modulo, nombre) {
    const d = MODS[modulo]; if (!d) return;
    const pl = nuevaPlantilla(modulo); pl.nombre = nombre || d.nombre; P.plantillas.push(pl);
    const e = nuevoEpisodio(pl); e.nombre = nombre || d.nombre; P.episodios.push(e);
    cambiado(); UI.episodio = e.id; UI.plantilla = pl.id; UI.tabC = 'contenido'; ir('concursos'); return e;
  }
  function elegirTipo(alElegir) {
    modal('Nuevo concurso', `<p class="ayuda">Elige el tipo de juego. Luego le pones las preguntas, los jugadores y el aspecto.</p><input id="tiBus" placeholder="Buscar tipo…" style="width:100%;margin-bottom:10px"><div class="grid tipos-n" id="tiL">${Object.entries(MODS).map(([k, d]) => `<div class="rec pick" data-k="${k}" data-t="${esc((d.nombre + ' ' + d.descripcion).toLowerCase())}" style="padding:12px"><b style="font-size:15px">${esc(d.nombre)}</b><p class="ayuda" style="margin:6px 0 0">${esc(d.descripcion)}</p></div>`).join('')}</div>`);
    $('#tiBus').oninput = e => { const q = e.target.value.toLowerCase().trim(); $$('#tiL .pick').forEach(x => x.style.display = !q || x.dataset.t.includes(q) ? '' : 'none'); };
    $$('#tiL .pick').forEach(el => el.onclick = () => { cerrarModal(); alElegir(el.dataset.k); }); setTimeout(() => $('#tiBus').focus(), 50);
  }
  PAGINAS.concursos = m => {
    UI.tabC = UI.tabC || 'contenido';
    // Plantillas sin ningún episodio (de antes o importadas solas): pasan a ser concursos vacíos, para que se vean y se puedan editar
    const huerfanas = P.plantillas.filter(pl => MODS[pl.modulo] && !P.episodios.some(e => e.plantillaId === pl.id));
    if (huerfanas.length) { huerfanas.forEach(pl => { const e = nuevoEpisodio(pl); e.nombre = pl.nombre; P.episodios.push(e); if (pl.id === UI.plantilla) UI.episodio = e.id; }); cambiado(); }
    m.innerHTML = `<h1>Concursos</h1><p class="sub">Cada concurso con sus preguntas, jugadores, reglas y aspecto. Después, júntalos en un <a href="#programas">programa</a> para el directo.</p>
      <div class="cc-lay"><div class="tarj lista cc-lista"><div class="fila" style="margin-bottom:8px"><input id="ccBus" class="crece" placeholder="Buscar concurso…"><button class="rosa peq" id="ccNuevo">${I('mas')} Nuevo</button></div><div id="ccL"></div></div>
      <div class="cc-der" id="ccDer"></div></div>`;
    const lista = () => {
      const q = ($('#ccBus').value || '').toLowerCase().trim();
      $('#ccL').innerHTML = P.episodios.filter(e => !q || e.nombre.toLowerCase().includes(q)).map(e => { const pl = P.plantillas.find(x => x.id === e.plantillaId), d = pl && MODS[pl.modulo];
        return `<div class="it ${e.id === UI.episodio ? 'sel' : ''}" data-id="${e.id}">${I('capas')} <span style="flex:1;min-width:0">${esc(e.nombre)}<br><small>${esc(d ? d.nombre : 'Sin tipo')} · ${((e.contenido || {}).items || []).length} ${d && d.campos && d.campos[0] ? 'filas' : ''}</small></span>${INFO.directo === e.id ? '<span class="tag vivo">VIVO</span>' : ''}</div>`; }).join('') || '<p class="ayuda">No hay concursos. Pulsa «Nuevo».</p>';
      $$('#ccL .it').forEach(el => el.onclick = () => { UI.episodio = el.dataset.id; ir('concursos'); });
    };
    $('#ccBus').oninput = lista; $('#ccNuevo').onclick = () => elegirTipo(k => nuevoConcurso(k));
    if (!P.episodios.length) { lista(); $('#ccDer').innerHTML = '<div class="tarj"><h2 style="margin-top:0">Aún no hay concursos</h2><p class="ayuda">Crea el primero con «Nuevo» o coge uno hecho en la <a href="#galeria">Galería</a>.</p></div>'; return; }
    if (!P.episodios.some(e => e.id === UI.episodio)) UI.episodio = P.episodios[0].id;
    const ep = P.episodios.find(e => e.id === UI.episodio);
    let pl = P.plantillas.find(x => x.id === ep.plantillaId);
    if (!pl) { lista(); $('#ccDer').innerHTML = '<div class="aviso">Este concurso ha perdido su tipo de juego. Bórralo y créalo de nuevo.</div>'; return; }
    UI.plantilla = pl.id; lista();
    const comparten = P.episodios.filter(e => e.id !== ep.id && e.plantillaId === pl.id), d = MODS[pl.modulo];
    const der = $('#ccDer');
    der.innerHTML = `<div class="tarj cc-cab"><div class="fila"><div class="crece" style="min-width:0"><div class="ayuda" style="margin:0">${esc(d.nombre)}</div><h2 style="margin:2px 0 0" id="ccTit">${esc(ep.nombre)}</h2></div>
        <button id="ccVivo" class="rosa">${I('directo')} Al directo</button><button id="ccProg">＋ A un programa</button><button id="ccDup" title="Hace una copia con todo: preguntas, jugadores, reglas y aspecto">Duplicar</button><button id="ccExp">⇪ Exportar</button><button id="ccDel">${I('papelera')}</button></div>
        ${comparten.length ? `<div class="cc-aviso">Las reglas y el aspecto de este concurso también los usan: <b>${comparten.map(e => esc(e.nombre)).join(', ')}</b>. Si cambias algo en «Ajustes y aspecto», cambia en todos. <button class="peq" id="ccSep">Que este tenga los suyos</button></div>` : ''}
        <div class="cc-tabs" role="tablist"><button data-tab="contenido" class="${UI.tabC === 'contenido' ? 'on' : ''}">Preguntas y jugadores</button><button data-tab="ajustes" class="${UI.tabC === 'ajustes' ? 'on' : ''}">Ajustes y aspecto</button></div></div>
      <div id="ccCuerpo" class="embebido"></div>`;
    $$('.cc-tabs button', der).forEach(b => b.onclick = () => { UI.tabC = b.dataset.tab; ir('concursos'); });
    const cuerpo = $('#ccCuerpo');
    (UI.tabC === 'ajustes' ? PAGINAS.plantillas : PAGINAS.contenido)(cuerpo);
    // El nombre del concurso manda: si nadie más usa sus ajustes, la plantilla se llama igual
    const eN = $('#eN', cuerpo); if (eN) eN.addEventListener('input', () => { $('#ccTit').textContent = ep.nombre; if (!comparten.length) pl.nombre = ep.nombre; });
    $('#ccSep') && ($('#ccSep').onclick = () => { const c = clone(pl); c.id = uid('pl'); c.nombre = ep.nombre; P.plantillas.push(c); ep.plantillaId = c.id; cambiado(); toast('Ahora este concurso tiene sus propios ajustes'); ir('concursos'); });
    $('#ccVivo').onclick = async () => { await guardarYa(); await cargarDirecto(ep.id); ir('directo'); };
    $('#ccProg').onclick = () => anadirAPrograma(ep.id);
    $('#ccDup').onclick = () => { const c2 = clone(pl); c2.id = uid('pl'); c2.nombre = ep.nombre + ' (copia)'; P.plantillas.push(c2); const e2 = clone(ep); e2.id = uid('ep'); e2.nombre = ep.nombre + ' (copia)'; e2.plantillaId = c2.id; P.episodios.push(e2); cambiado(); UI.episodio = e2.id; ir('concursos'); toast('Concurso duplicado'); };
    $('#ccExp').onclick = () => { const b = $('#plExp'); if (b) return b.click(); UI.tabC = 'ajustes'; ir('concursos'); setTimeout(() => $('#plExp') && $('#plExp').click(), 50); };
    $('#ccDel').onclick = () => {
      if (INFO.directo === ep.id) return toast('No se puede borrar el concurso que está en directo', true);
      if (!confirm(`¿Borrar el concurso «${ep.nombre}» con sus preguntas?`)) return;
      P.episodios = P.episodios.filter(x => x.id !== ep.id);
      if (!P.episodios.some(x => x.plantillaId === pl.id)) P.plantillas = P.plantillas.filter(x => x.id !== pl.id); // sus ajustes ya no los usa nadie
      (P.programas || []).forEach(pr => pr.concursos = pr.concursos.filter(id => id !== ep.id));
      cambiado(); ir('concursos');
    };
  };

  /* ================= PROGRAMAS: «Crear programa» =================
     Un programa es una lista de concursos en orden. «Cargar en el directo» la pone en la escaleta y carga el primero. */
  const programas = () => (P.programas = Array.isArray(P.programas) ? P.programas : []);
  function anadirAPrograma(epId) {
    const L = programas();
    modal('Añadir a un programa', `${L.length ? `<div class="lista">${L.map(pr => `<div class="it" data-id="${pr.id}">${I('lista')} <span style="flex:1">${esc(pr.nombre)}<br><small>${pr.concursos.length} concursos${pr.concursos.includes(epId) ? ' · ya está' : ''}</small></span></div>`).join('')}</div>` : '<p class="ayuda">Todavía no hay programas.</p>'}<div class="fila" style="margin-top:10px"><button class="rosa" id="apNuevo">${I('mas')} Crear programa con este concurso</button></div>`);
    $$('#modal .it').forEach(el => el.onclick = () => { const pr = L.find(x => x.id === el.dataset.id); if (!pr.concursos.includes(epId)) pr.concursos.push(epId); cambiado(); cerrarModal(); toast(`Añadido a «${pr.nombre}»`); });
    $('#apNuevo').onclick = () => { const pr = { id: uid('pr'), nombre: 'Programa ' + (L.length + 1), concursos: [epId], creado: Date.now() }; L.push(pr); cambiado(); cerrarModal(); UI.programa = pr.id; ir('programas'); };
  }
  PAGINAS.programas = m => {
    const L = programas();
    if (!L.length && (P.ajustes.escaleta || []).length) { L.push({ id: uid('pr'), nombre: 'Mi programa', concursos: escaleta().slice(), creado: Date.now() }); P.ajustes.programaActivo = L[0].id; cambiado(); } // la escaleta de antes pasa a ser el primer programa
    if (!L.some(x => x.id === UI.programa)) UI.programa = (L.find(x => x.id === P.ajustes.programaActivo) || L[0] || {}).id;
    const pr = L.find(x => x.id === UI.programa), activo = P.ajustes.programaActivo;
    m.innerHTML = `<h1>Programas</h1><p class="sub">Elige qué concursos van en cada programa y en qué orden. Al cargarlo, pasan al directo uno detrás de otro con «Siguiente».</p>
      <div class="cc-lay"><div class="tarj lista cc-lista"><button class="rosa" id="prNuevo" style="width:100%;margin-bottom:8px">${I('mas')} Crear programa</button><div id="prL">${L.map(x => `<div class="it ${x.id === UI.programa ? 'sel' : ''}" data-id="${x.id}">${I('lista')} <span style="flex:1;min-width:0">${esc(x.nombre)}<br><small>${x.concursos.length} concursos</small></span>${x.id === activo ? '<span class="tag vivo">EN DIRECTO</span>' : ''}</div>`).join('') || '<p class="ayuda">Aún no hay ningún programa.</p>'}</div></div>
      <div class="cc-der" id="prDer"></div></div>`;
    $('#prNuevo').onclick = () => { const n = { id: uid('pr'), nombre: 'Programa ' + (L.length + 1), concursos: [], creado: Date.now() }; L.push(n); cambiado(); UI.programa = n.id; ir('programas'); };
    $$('#prL .it').forEach(el => el.onclick = () => { UI.programa = el.dataset.id; ir('programas'); });
    if (!pr) { $('#prDer').innerHTML = `<div class="tarj"><h2 style="margin-top:0">Crea tu primer programa</h2><p class="ayuda">Un programa es la lista de concursos de una emisión, en orden. Por ejemplo: «Preguntas con opciones» → «Panel de letras» → «Ruleta».</p></div>`; return; }
    pr.concursos = pr.concursos.filter(id => P.episodios.some(e => e.id === id));
    const nom = id => { const e = P.episodios.find(x => x.id === id), pl = e && P.plantillas.find(x => x.id === e.plantillaId); return [e ? e.nombre : '?', pl && MODS[pl.modulo] ? MODS[pl.modulo].nombre : '']; };
    const fuera = P.episodios.filter(e => !pr.concursos.includes(e.id));
    $('#prDer').innerHTML = `<div class="tarj"><div class="fila"><label class="c crece">Nombre del programa<input id="prN" value="${esc(pr.nombre)}"></label><button id="prDel">${I('papelera')} Borrar programa</button></div>
        ${pr.id === activo ? '<p class="ayuda" style="color:var(--pvw)">Es el programa que está cargado en el directo.</p>' : ''}</div>
      <div class="tarj"><h2 style="margin-top:0">Concursos del programa <span class="tag">${pr.concursos.length}</span></h2>
        <ol class="pr-lista">${pr.concursos.map((id, i) => { const [n, t] = nom(id); return `<li data-i="${i}"><b class="pr-num">${i + 1}</b><span class="crece" style="min-width:0">${esc(n)}<br><small class="ayuda">${esc(t)}</small></span>${INFO.directo === id ? '<span class="tag vivo">VIVO</span>' : ''}<button class="peq" data-a="ed" title="Editar sus preguntas">Editar</button><button class="peq" data-a="up" ${i ? '' : 'disabled'} title="Subir">▲</button><button class="peq" data-a="dn" ${i < pr.concursos.length - 1 ? '' : 'disabled'} title="Bajar">▼</button><button class="peq" data-a="x" title="Quitar del programa">✕</button></li>`; }).join('') || '<p class="ayuda">Añade concursos con los botones de abajo.</p>'}</ol>
        <div class="fila" style="margin-top:10px"><select id="prAdd" class="crece"><option value="">＋ Añadir un concurso que ya tienes…</option>${fuera.map(e => `<option value="${e.id}">${esc(e.nombre)}</option>`).join('')}</select><button id="prNuevoC">${I('mas')} Crear concurso nuevo</button></div></div>
      <div class="tarj pr-carga"><div class="fila"><div class="crece"><h2 style="margin:0">Cargar en el directo</h2><p class="ayuda" style="margin:4px 0 0">Pone estos concursos en la escaleta del Directo, en este orden, y carga el primero.</p></div><button class="rosa grande" id="prCargar" ${pr.concursos.length ? '' : 'disabled'}>${I('directo')} Cargar en el directo</button></div></div>`;
    $('#prN').oninput = e => { pr.nombre = e.target.value; cambiado(); $('#prL .it.sel span').firstChild.textContent = pr.nombre; };
    $('#prDel').onclick = () => { if (!confirm(`¿Borrar el programa «${pr.nombre}»? Los concursos no se borran.`)) return; P.programas = L.filter(x => x.id !== pr.id); if (P.ajustes.programaActivo === pr.id) delete P.ajustes.programaActivo; cambiado(); ir('programas'); };
    $$('.pr-lista li').forEach(li => li.onclick = e => {
      const b = e.target.closest('[data-a]'); if (!b) return; const i = +li.dataset.i, c = pr.concursos;
      if (b.dataset.a === 'up') [c[i - 1], c[i]] = [c[i], c[i - 1]]; else if (b.dataset.a === 'dn') [c[i + 1], c[i]] = [c[i], c[i + 1]]; else if (b.dataset.a === 'x') c.splice(i, 1); else if (b.dataset.a === 'ed') { UI.episodio = c[i]; UI.tabC = 'contenido'; return ir('concursos'); }
      if (P.ajustes.programaActivo === pr.id) P.ajustes.escaleta = c.slice();
      cambiado(); ir('programas');
    });
    $('#prAdd').onchange = e => { if (!e.target.value) return; pr.concursos.push(e.target.value); if (P.ajustes.programaActivo === pr.id) P.ajustes.escaleta = pr.concursos.slice(); cambiado(); ir('programas'); };
    $('#prNuevoC').onclick = () => elegirTipo(k => { const e = nuevoConcurso(k); if (e) { pr.concursos.push(e.id); cambiado(); toast(`«${e.nombre}» creado y añadido al programa. Ponle las preguntas.`); } });
    $('#prCargar').onclick = async () => {
      P.ajustes.escaleta = pr.concursos.slice(); P.ajustes.programaActivo = pr.id; cambiado(); await guardarYa();
      const r = await api('/atajo/escaleta/primero'); if (r.error) return toast(r.error, true);
      INFO.directo = r.episodio; toast(`«${pr.nombre}» cargado en el directo`); ir('directo');
    };
  };

  /* ================= TEMA ================= */
  /* ================= TRANSICIONES (3.14) ================= */
  // Lista a la izquierda y editor de línea de tiempo (transicion-editor.js) a la derecha
  PAGINAS.transiciones = m => {
    P.transiciones = P.transiciones || [];
    const T = P.transiciones;
    if (!UI.transicion || !T.some(t => t.id === UI.transicion)) UI.transicion = T[0] ? T[0].id : null;
    m.innerHTML = `<h1>Transiciones</h1><p class="ayuda" style="margin-top:-6px">Animaciones con línea de tiempo para entrar y salir de cada concurso, cortinillas y cortes del mezclador a su tiempo. Se usan en Concursos (entrada y salida), en las acciones del mezclador y desde el Directo.</p>
      <div class="tr-lay"><div><div class="tarj"><div class="lista" id="trL"></div>
        <div class="botonera" style="margin-top:10px"><button class="oro" id="trNueva">＋ Nueva</button><button id="trPlant">Desde una plantilla…</button></div>
        <div class="botonera" style="margin-top:6px"><button class="peq" id="trDup" ${UI.transicion ? '' : 'disabled'}>Duplicar</button><button class="peq" id="trDel" ${UI.transicion ? '' : 'disabled'}>Borrar</button></div></div></div>
        <div id="trEd"></div></div>`;
    const pintaLista = () => { $('#trL').innerHTML = T.length ? T.map(t => `<div class="it ${t.id === UI.transicion ? 'sel' : ''}" data-tr="${esc(t.id)}"><div class="crece"><b>${esc(t.nombre || 'Transición')}</b><br><small>${(t.duracionTotal / 1000).toLocaleString('es-ES')} s · ${(n => n + (n === 1 ? ' pista' : ' pistas'))((t.pistas || []).filter(p => p.tipo === 'visual').length)}${(t.eventosMezclador || []).length ? ' · mezclador' : ''}</small></div></div>`).join('') : '<p class="ayuda">Todavía no hay transiciones. Empieza con una plantilla.</p>'; $$('[data-tr]', m).forEach(b => b.onclick = () => { UI.transicion = b.dataset.tr; ir('transiciones'); }); };
    pintaLista();
    const nueva = t => { const n = PLTE.normalizar(Object.assign({}, t, { id: PLTE.nuevoId('tr') })); T.push(n); UI.transicion = n.id; cambiado(true); ir('transiciones'); };
    $('#trNueva').onclick = () => nueva({ nombre: 'Transición ' + (T.length + 1), duracionTotal: 1000, pistas: [{ id: 'p1', tipo: 'visual', nombre: 'Toda la salida', objetivo: 'mundo' }], keyframes: [{ pistaId: 'p1', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }, { pistaId: 'p1', tiempoMs: 1000, propiedad: 'opacidad', valor: 1 }] });
    $('#trPlant').onclick = () => elegirOpcion('Empezar desde una plantilla', PLTE.plantillas().map((t, i) => [String(i), `${t.nombre} · ${(t.duracionTotal / 1000).toLocaleString('es-ES')} s`]), i => nueva(PLTE.plantillas()[Number(i)]));
    const def = T.find(t => t.id === UI.transicion);
    $('#trDup').onclick = () => def && nueva(Object.assign(clone(def), { nombre: def.nombre + ' (copia)' }));
    $('#trDel').onclick = () => {
      if (!def) return; const usos = P.plantillas.filter(p => { const e = p.escena || {}; return e.transicionEntrada === def.id || e.transicionSalida === def.id || (p.vmix || []).some(r => r.mezclador === 'plato' && r.input === def.id); });
      if (!confirm(`¿Borrar la transición «${def.nombre}»?${usos.length ? `\n\nLa usan ${usos.length} concurso(s): dejarán de tenerla.` : ''}`)) return;
      usos.forEach(p => { const e = p.escena || {}; if (e.transicionEntrada === def.id) e.transicionEntrada = ''; if (e.transicionSalida === def.id) e.transicionSalida = ''; p.vmix = (p.vmix || []).filter(r => !(r.mezclador === 'plato' && r.input === def.id)); });
      P.transiciones = T.filter(t => t !== def); UI.transicion = null; cambiado(true); ir('transiciones');
    };
    if (!def) { $('#trEd').innerHTML = '<div class="tarj"><p class="ayuda">Crea una transición o elige una de la lista.</p></div>'; return; }
    PLTED.montar($('#trEd'), {
      def, esc, formCampos, probarSonido, elegir: elegirOpcion, alCambiar: () => cambiado(),
      alRenombrar: () => { const b = $(`[data-tr="${CSS.escape(def.id)}"] b`, m); if (b) b.textContent = def.nombre || 'Transición'; },
      episodios: P.episodios.filter(e => P.plantillas.some(p => p.id === e.plantillaId)).map(e => ({ id: e.id, nombre: e.nombre, plantillaId: e.plantillaId })),
      fondoInicial: UI.trFondo || '', alFondo: v => { UI.trFondo = v; }, mezcladorDef: usaVmix() ? 'vmix' : 'obs',
      sonidos: Object.entries(EC.LISTA_SYNTH).map(([k, v]) => ['synth:' + k, v]).concat(recs('audio').map(r => ['rec:' + r.id, '♪ ' + r.nombre])),
      toast, recursoUrl: recUrl, latencia: p => ((MEZ || {})[p] || {}).latenciaMs,
      // «Probar en mezclador»: la vista previa avisa de cada corte y aquí se manda de verdad (en ensayo el servidor lo rechaza)
      probarMezclador: e => api('/api/mezcladores/probar', { method: 'POST', body: e }).catch(er => toast(er.message, true))
    });
  };
  // Elegir una opción en una ventana (lo usan Transiciones y su editor)
  /* 3.17 (PL-043): confirmación con la ventana de la app (la del navegador congela el panel del Directo) */
  function confirmar(texto, si = 'Sí') {
    return new Promise(res => { let hecho = false; const fin = v => { if (hecho) return; hecho = true; cerrarModal(); res(v); };
      modal('¿Seguro?', `<p>${esc(texto)}</p><div class="botonera" style="margin-top:12px"><button class="rosa" id="cfSi">${esc(si)}</button><button id="cfNo">Cancelar</button></div>`, c => { $('#cfSi', c).onclick = () => fin(true); $('#cfNo', c).onclick = () => fin(false); setTimeout(() => $('#cfSi', c).focus(), 0); });
      const obs = new MutationObserver(() => { if ($('#modal').classList.contains('oculto')) { obs.disconnect(); fin(false); } }); obs.observe($('#modal'), { attributes: true, attributeFilter: ['class'] }); });
  }
  /** Editar un valor en el sitio: el elemento se cambia por un campo; Intro guarda, Escape o salir cancela. */
  function editarEnLinea(el, valor, tipo, alGuardar) {
    const x = document.createElement('input'); x.type = tipo; x.value = valor; x.className = 'en-linea'; x.style.width = Math.max(70, el.offsetWidth + 20) + 'px';
    const prev = el.style.display; el.style.display = 'none'; el.after(x); x.focus(); x.select();
    let hecho = false; const fin = ok => { if (hecho) return; hecho = true; const v = x.value; x.remove(); el.style.display = prev; if (ok) alGuardar(v); };
    x.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); fin(true); } else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fin(false); } };
    x.onblur = () => fin(false);
  }
  function elegirOpcion(titulo, opciones, alElegir) {
    // 3.17 (PL-031): también con el teclado: el foco empieza en la primera, flechas para moverse, Intro o Espacio eligen
    modal(titulo, `<div class="lista" role="listbox">${opciones.map(([v, n]) => `<div class="it" data-op="${esc(v)}" tabindex="0" role="option"><b>${esc(n)}</b></div>`).join('')}</div>`, c => {
      const its = $$('[data-op]', c);
      its.forEach((b, k) => { b.onclick = () => { cerrarModal(); alElegir(b.dataset.op); };
        b.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); b.click(); } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); const o = its[(k + (ev.key === 'ArrowDown' ? 1 : its.length - 1)) % its.length]; if (o) o.focus(); } }; });
      if (its[0]) setTimeout(() => its[0].focus(), 0);
    });
  }

  PAGINAS.tema = m => {
    const t = P.tema; t.colores = t.colores || {}; t.fuentes = t.fuentes || {}; t.fondo = t.fondo || {}; t.efectos = t.efectos || {};
    m.innerHTML = `<h1>Tema</h1><p class="sub">El aspecto común de todos los concursos del proyecto: colores, letras, fondo y efectos.</p>
      <div class="col2"><div>
        <div class="tarj"><h2 style="margin-top:0">Colores</h2><div id="fCol" class="grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))"></div>
          <div class="fila" style="margin-top:8px"><button class="peq" id="tReset">Volver a «Noche neón»</button></div></div>
        <div class="tarj"><h2 style="margin-top:0">Tipografías</h2><div id="fFue"></div><p class="ayuda">Importa fuentes .ttf, .otf o .woff2 en la Biblioteca y aparecerán aquí.</p></div>
        <div class="tarj"><h2 style="margin-top:0">Fondo</h2><div id="fFon"></div></div>
        <div class="tarj"><h2 style="margin-top:0">Efectos y sonido</h2><div id="fEf"></div></div>
      </div><div><div class="tarj" style="position:sticky;top:0"><div id="prev"></div><div class="fila" style="margin-top:8px"><span class="ayuda crece">Vista con la plantilla</span><select id="tPl"></select></div></div></div></div>`;
    const cambio = () => cambiado();
    const nombres = { neon: 'Neón (principal)', oro: 'Oro (acento)', fondoArriba: 'Fondo arriba', fondoAbajo: 'Fondo abajo', placa: 'Placas', texto: 'Texto', tapado: 'Panel tapado', acierto: 'Acierto', fallo: 'Fallo' };
    Object.entries(nombres).forEach(([k, n]) => { const l = document.createElement('label'); l.className = 'ch'; l.innerHTML = `<input type="color" value="${esc(t.colores[k] || '#000000')}"> ${n}`; l.querySelector('input').oninput = e => { t.colores[k] = e.target.value; cambio(); }; $('#fCol').appendChild(l); });
    $('#tReset').onclick = () => { if (!confirm('¿Restaurar los colores y fuentes originales?')) return; t.colores = { neon: '#ff3d63', oro: '#f5b82e', fondoArriba: '#07060f', fondoAbajo: '#3e0a1a', placa: '#140309', texto: '#fff1f4', tapado: '#2a0a16', acierto: '#2f9e5f', fallo: '#d62f4b' }; t.fuentes = { rotulo: 'DL Script', grande: 'DL Leyendas', texto: 'Inter' }; cambio(); ir('tema'); };
    const fuentes = [['DL Script', 'Pacifico (neón manuscrito)'], ['DL Leyendas', 'Fraunces itálica (grande)'], ['Inter', 'Inter (texto)'], ['Georgia', 'Georgia'], ['Arial Black', 'Arial Black'], ['Impact', 'Impact']].concat(recs('fuente').map(r => ['rec:' + r.id, r.nombre]));
    $('#fFue').appendChild(formCampos([{ k: 'rotulo', label: 'Letra de neón (títulos)', tipo: 'select', opciones: fuentes }, { k: 'grande', label: 'Letras grandes (números, subtítulo)', tipo: 'select', opciones: fuentes }, { k: 'texto', label: 'Texto normal', tipo: 'select', opciones: fuentes }], t.fuentes, cambio));
    const pintaFondo = () => {
      const f = $('#fFon'); f.innerHTML = '';
      f.appendChild(formCampos([{ k: 'tipo', label: 'Tipo de fondo', tipo: 'select', opciones: [['ciudad', 'Ciudad de neón (como las cortinillas)'], ['degradado', 'Degradado de colores'], ['imagen', 'Imagen de la biblioteca'], ['video', 'Vídeo en bucle de la biblioteca'], ['transparente', 'Transparente (para poner encima de otra fuente en vMix)']] }, { k: 'oscurecer', label: 'Oscurecer (0 a 1)', tipo: 'numero', min: 0, max: 1 }], t.fondo, () => { cambio(); pintaFondo(); }));
      $$('input[type=number]', f).forEach(i => i.step = '0.05');
      if (t.fondo.tipo === 'imagen' || t.fondo.tipo === 'video') { const r = document.createElement('div'); r.className = 'fila'; r.innerHTML = '<span>Archivo:</span>'; r.appendChild(campoRecurso(t.fondo.recurso, t.fondo.tipo, v => { t.fondo.recurso = v; cambio(); })); f.appendChild(r); }
    };
    pintaFondo();
    const ef = $('#fEf');
    ef.appendChild(formCampos([['bombillas', 'Bombillas del letrero'], ['focos', 'Focos de luz'], ['polvo', 'Polvo flotante'], ['chispas', 'Destellos al revelar'], ['temblor', 'Golpe de cámara'], ['confeti', 'Confeti']].map(([k, l]) => ({ k, label: l, tipo: 'bool', def: true })), t.efectos, cambio));
    ef.appendChild(formCampos([{ k: 'rendimiento', label: 'Modo ligero (para ordenadores justos: quita brillos y desenfoques)', tipo: 'bool' },
      { k: 'fondoQuieto', label: 'Fondo quieto (las ventanas de la ciudad y los focos no se mueven: menos trabajo para la tarjeta gráfica)', tipo: 'bool' },
      { k: 'zonaSegura', label: 'Respetar la zona segura de la tele (todo un 5 % hacia dentro, para teles que recortan los bordes)', tipo: 'bool' }], t, cambio));
    const lv = document.createElement('label'); lv.className = 'c'; lv.innerHTML = `Volumen de los efectos <input type="range" min="0" max="1" step="0.05" value="${t.volumen != null ? t.volumen : .8}">`; lv.querySelector('input').oninput = e => { t.volumen = Number(e.target.value); cambio(); }; ef.appendChild(lv);
    if (!P.plantillas.length) { $('#prev').innerHTML = '<p class="ayuda">Crea una plantilla para ver el tema.</p>'; return; }
    $('#tPl').innerHTML = P.plantillas.map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('');
    const ver = () => { const pid = $('#tPl').value, ep = P.episodios.find(e => e.plantillaId === pid); vistaPrevia($('#prev'), pid, ep ? ep.id : '', false); };
    $('#tPl').value = UI.plantilla && P.plantillas.some(p => p.id === UI.plantilla) ? UI.plantilla : P.plantillas[0].id; $('#tPl').onchange = ver; ver();
  };

  /* ================= BIBLIOTECA ================= */
  /* ================= EDITOR VISUAL DE PIEZAS ================= */
  PAGINAS.editor = m => {
    const pl = P.plantillas.find(x => x.id === UI.plantilla) || P.plantillas[0]; if (!pl) { m.innerHTML = '<div class="aviso">No hay plantillas. Crea una desde Inicio eligiendo el tipo de concurso.</div>'; return; }
    pl.escena = pl.escena || {}; UI.plantilla = pl.id;
    const NOM = { letrero: 'Letrero', zona: 'Concurso', marcador: 'Marcador', crono: 'Cronómetro' }, VIS = { letrero: 'mostrarTitulo', marcador: 'mostrarMarcador', crono: 'mostrarCrono' };
    let dis = UI.edDiseno || (pl.escena.diseno === 'dividido' ? 'dividido' : 'completo'), sel = UI.edSel || 'zona', piezas = {};
    m.innerHTML = `<div class="fila" style="margin-bottom:6px"><button class="peq" id="edVol">◀ Plantillas</button><h1 style="margin:0">Editor visual</h1><select id="edPl" style="max-width:280px">${P.plantillas.map(x => `<option value="${x.id}" ${x.id === pl.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select><span class="crece"></span>
        <button data-ed="completo">Pantalla completa</button><button data-ed="dividido">Pantalla dividida</button><button id="edGu">Guías</button></div>
      <p class="sub" style="margin-top:0">Arrastra las piezas en la pantalla o usa los controles. Las flechas del teclado mueven la pieza elegida (Mayús: de 1 en 1). Se guarda solo; cada diseño (completa / dividida) tiene sus posiciones.</p>
      <div class="edlay" style="display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start">
        <div class="tarj" style="margin:0;padding:10px"><div id="edPrev"></div></div>
        <div class="tarj" style="margin:0"><h2 style="margin-top:0">Piezas</h2><div id="edLista"></div>
          <div class="botonera" style="margin-top:8px" title="Piezas propias (Pro)"><button class="peq" data-npz="texto">＋ Texto</button><button class="peq" data-npz="imagen">＋ Imagen o logo</button><button class="peq" data-npz="qr">＋ QR</button><button class="peq" data-npz="reloj">＋ Reloj</button><button class="peq" data-npz="chat">＋ Chat</button></div>
          <div class="botonera" style="margin-top:6px"><button class="peq oro" data-npz="camara">＋ Cámara</button><button class="peq oro" id="edCamJ" title="Una ventana de cámara por jugador, con su nombre, su color y el piloto rojo cuando pulsa">＋ Cámaras de los jugadores</button></div>
          <div class="fila" style="margin-top:6px"><select id="edCamDisp" class="crece" title="Recoloca todas las cámaras de una vez"><option value="">Colocar las cámaras…</option><option value="abajo">En fila abajo</option><option value="arriba">En fila arriba</option><option value="izquierda">En columna a la izquierda</option><option value="derecha">En columna a la derecha</option><option value="lados">A los dos lados</option><option value="cuadricula">En cuadrícula (pantalla completa)</option><option value="podios">Podios de concurso</option></select>${usaVmix() ? '<button class="peq" id="edCamVmix" title="Pone Zoom y Pan en las entradas de cámara de vMix de cada jugador para que encajen en su marco">Encajar en vMix</button>' : ''}${usaObs() ? '<button class="peq" id="edCamObs" title="Coloca y recorta en OBS la fuente de cámara de cada jugador para que encaje en su marco, con el grafismo de PlatóLive encima">Encajar en OBS</button>' : ''}</div>
          ${INFO.licencia && !INFO.licencia.pro ? '<p class="ayuda" style="color:var(--pgm)">Las piezas propias son de PlatóLive Pro: en la edición Gratis solo salen las cámaras.</p>' : ''}
          <div id="edProp" style="margin-top:12px"></div></div></div>`;
    $('#edVol').onclick = () => ir('plantillas');
    $('#edPl').onchange = e => { UI.plantilla = e.target.value; ir('editor'); };
    const ep = P.episodios.find(e => e.plantillaId === pl.id);
    vistaPrevia($('#edPrev'), pl.id, ep ? ep.id : '', true, true);
    const ifr = () => $('#edPrev iframe'), manda = o => { const f = ifr(); if (f && f.contentWindow) f.contentWindow.postMessage(o, '*'); };
    const aj = k => Object.assign({ dx: 0, dy: 0, s: 1 }, (((pl.escena.ajustes || {})[dis]) || {})[k]);
    const guarda = (k, v) => { pl.escena.ajustes = pl.escena.ajustes || {}; const a = pl.escena.ajustes[dis] = pl.escena.ajustes[dis] || {}; a[k] = { dx: Math.round(v.dx), dy: Math.round(v.dy), s: +(+v.s).toFixed(3) }; cambiado(); };
    $$('[data-ed]').forEach(b => { b.classList.toggle('oro', b.dataset.ed === dis); b.onclick = () => { UI.edDiseno = dis = b.dataset.ed; $$('[data-ed]').forEach(x => x.classList.toggle('oro', x.dataset.ed === dis)); UI.demo && UI.demo.enviar({ t: 'accion', a: { m: 'diseno', v: dis } }); pinta(); }; });
    $('#edGu').onclick = () => UI.demo && UI.demo.enviar({ t: 'accion', a: { m: 'guias' } });
    setTimeout(() => UI.demo && UI.demo.enviar({ t: 'accion', a: { m: 'diseno', v: dis } }), 400);
    // Piezas propias: textos (con {episodio}, {lider}, {puntos_lider}, {votos}, {hora}, {web}), imágenes, QR, reloj y chat
    const PZ = () => (pl.escena.piezas = pl.escena.piezas || []);
    const NOMPZ = { texto: 'Texto', imagen: 'Imagen', qr: 'QR para votar', reloj: 'Reloj', chat: 'Chat en pantalla', camara: 'Cámara' };
    const nJug = () => { const ep = P.episodios.find(e => e.plantillaId === pl.id); return Math.max(1, Math.min(8, ((ep && ep.jugadores) || []).length || 3)); };
    const nuevaCam = (j, x, y, w) => ({ id: 'c' + Math.random().toString(36).slice(2, 8), tipo: 'camara', nombre: j === '' ? 'Cámara' : 'Cámara ' + (Number(j) + 1), fuente: 'hueco', jugador: String(j), x, y, ancho: w, alto: Math.round(w * 9 / 16), forma: 'redondeada', marco: true, placa: true, tam: 30, visible: true });
    $('#edCamDisp').onchange = e => { if (e.target.value) colocarCamaras(e.target.value); e.target.value = ''; };
    if ($('#edCamObs')) $('#edCamObs').onclick = async () => {
      const ep = P.episodios.find(e => e.plantillaId === pl.id), js = (ep && ep.jugadores) || [], cams = PZ().filter(x => x.tipo === 'camara');
      const L = cams.map(c => ({ c, j: js[Number(c.jugador)] })).filter(x => x.j && x.j.fuenteObs);
      if (!L.length) return toast('Ninguna cámara tiene jugador con fuente de OBS. Ponla en Concursos → Preguntas y jugadores («Fuente OBS»).', true);
      const o = await api('/api/obs'); if (!o.conectado) return toast('Conecta OBS en Salidas y mezclador → OBS Studio', true);
      const escena = o.escenas.length > 1 ? prompt('¿En qué escena de OBS están las cámaras?', o.escena) : o.escena; if (!escena) return;
      const x = await api('/api/obs', { method: 'POST', body: { accion: 'encajar', escena, items: L.map(({ c, j }) => { const G = camGeo(c); return { fuente: j.fuenteObs, x: G.x, y: G.y, w: G.w, h: G.h }; }) } });
      if (x.error) return toast('OBS: ' + x.error, true);
      toast(`${x.hechas.length} cámaras encajadas en OBS${x.faltan.length ? `. No están en «${escena}»: ${x.faltan.join(', ')}` : ''}.`, !!x.faltan.length);
    };
    if ($('#edCamVmix')) $('#edCamVmix').onclick = async () => {
      const ep = P.episodios.find(e => e.plantillaId === pl.id), js = (ep && ep.jugadores) || [], cams = PZ().filter(x => x.tipo === 'camara');
      const L = cams.map(c => ({ c, j: js[Number(c.jugador)] })).filter(x => x.j && x.j.camara);
      if (!L.length) return toast('Ninguna cámara tiene jugador con entrada de vMix. Ponla en Concursos → Preguntas y jugadores («Cámara en vMix»).', true);
      let ok = 0; for (const { c, j } of L) { const G = camGeo(c); for (const [f, v] of [['SetZoom', G.zoom], ['SetPanX', G.panX], ['SetPanY', G.panY]]) { const r = await api('/api/vmix/funcion', { method: 'POST', body: { funcion: f, input: j.camara, valor: String(v) } }).catch(e => ({ error: e.message })); if (r && r.error) return toast('vMix: ' + r.error, true); } ok++; }
      toast(`${ok} cámaras encajadas en vMix. Ponlas como overlay encima de la salida de PlatóLive.`);
    };
    $('#edCamJ').onclick = () => {
      const n = nJug(), w = Math.min(440, Math.floor((1920 - 160 - (n - 1) * 30) / n)), x0 = (1920 - (n * w + (n - 1) * 30)) / 2, y = 1080 - Math.round(w * 9 / 16) - 40;
      for (let j = 0; j < n; j++) PZ().push(nuevaCam(j, Math.round(x0 + j * (w + 30)), y, w));
      UI.edSel = sel = 'pz:' + PZ()[PZ().length - 1].id; cambiado(true); pinta(); toast(`${n} cámaras añadidas, una por jugador. Muévelas donde quieras.`);
    };
    const nombreK = k => k.startsWith('pz:') ? ((PZ().find(x => 'pz:' + x.id === k) || {}).nombre || 'Pieza') : NOM[k];
    $$('[data-npz]').forEach(b => b.onclick = () => {
      const t = b.dataset.npz, id = 'z' + Math.random().toString(36).slice(2, 8), n = PZ().filter(x => x.tipo === t).length + 1;
      if (t === 'camara') { const c = nuevaCam('', 1340, 80, 480); c.nombre = 'Cámara' + (n > 1 ? ' ' + n : ''); PZ().push(c); UI.edSel = sel = 'pz:' + c.id; cambiado(true); pinta(); return; }
      const pz = { id, tipo: t, nombre: NOMPZ[t] + (n > 1 ? ' ' + n : ''), x: t === 'chat' ? 1380 : t === 'qr' ? 1600 : 80, y: t === 'chat' ? 560 : t === 'qr' ? 700 : 900, tam: t === 'reloj' ? 56 : t === 'chat' ? 48 : 52, color: '', fondo: t === 'texto' ? 'rgba(0,0,0,.45)' : '', visible: true,
        texto: t === 'texto' ? '{episodio}' : '', ancho: t === 'imagen' ? 360 : t === 'qr' ? 220 : t === 'chat' ? 480 : '', pie: t === 'qr' ? 'Vota: {web}' : '' };
      PZ().push(pz); UI.edSel = sel = 'pz:' + id; cambiado(true); pinta();
    });
    const CAM_FORMAS = [['redondeada', 'Redondeada'], ['rect', 'Rectangular'], ['pastilla', 'Pastilla'], ['circulo', 'Círculo'], ['hexagono', 'Hexágono'], ['rombo', 'Rombo'], ['inclinada', 'Inclinada']];
    const CAM_MARCOS = [['neon', 'Neón (brilla)'], ['solido', 'Sólido'], ['doble', 'Doble'], ['esquinas', 'Esquinas de visor'], ['ninguno', 'Sin marco']];
    const CAM_PLACAS = [['barra', 'Barra abajo, dentro'], ['etiqueta', 'Etiqueta flotante'], ['pestana', 'Pestaña debajo'], ['podio', 'Podio con marcador'], ['ninguna', 'Sin nombre']];
    const camMarco = pz => pz.marco === false ? 'ninguno' : pz.marco === true || !pz.marco ? 'neon' : pz.marco, camPlaca = pz => pz.placa === false ? 'ninguna' : pz.placa === true || !pz.placa ? 'barra' : pz.placa;
    const camGrosor = pz => ['ninguno', 'esquinas'].includes(camMarco(pz)) ? 0 : Math.max(1, Number(pz.grosor) || 6);
    // Dónde queda el hueco de imagen en la salida (con el desplazamiento y el tamaño del editor) y sus valores de Posición en vMix (Zoom 1 = 100 %, Pan 0 = centro)
    function camGeo(pz) {
      const a = ((pl.escena.ajustes || {})[dis] || {})['pz:' + pz.id] || { dx: 0, dy: 0, s: 1 }, s = Number(a.s) || 1, w = Number(pz.ancho) || 480, h = Number(pz.alto) || Math.round(w * 9 / 16), g = camGrosor(pz);
      const cx = (Number(pz.x) || 0) + w / 2 + (Number(a.dx) || 0), cy = (Number(pz.y) || 0) + h / 2 + (Number(a.dy) || 0), iw = (w - 2 * g) * s, ih = (h - 2 * g) * s;
      return { x: Math.round(cx - iw / 2), y: Math.round(cy - ih / 2), w: Math.round(iw), h: Math.round(ih), zoom: +(iw / 1920).toFixed(3), panX: +((cx - 960) / 960).toFixed(3), panY: +((540 - cy) / 540).toFixed(3), cropY: ih / iw < 9 / 16 - .01 };
    }
    // Disposiciones de cámaras (como las de StreamYard o Riverside): las recoloca todas de una vez
    function colocarCamaras(tipo) {
      const cams = PZ().filter(x => x.tipo === 'camara').sort((a, b) => (a.jugador === '' || a.jugador === 'turno' ? 99 : Number(a.jugador)) - (b.jugador === '' || b.jugador === 'turno' ? 99 : Number(b.jugador)));
      const n = cams.length; if (!n) return toast('No hay cámaras: añade alguna primero', true);
      const M = 40, gap = 28, fuera = c => ['pestana', 'podio'].includes(camPlaca(c)) ? 64 : 0, ratio = 9 / 16, pon = (c, x, y, w) => Object.assign(c, { x: Math.round(x), y: Math.round(y), ancho: Math.round(w), alto: Math.round(w * ratio) });
      const fila = (y0, abajo) => { const w = Math.min(460, (1920 - 2 * M - (n - 1) * gap) / n), x0 = (1920 - (n * w + (n - 1) * gap)) / 2; cams.forEach((c, k) => pon(c, x0 + k * (w + gap), abajo ? 1080 - M - w * ratio - fuera(c) : y0, w)); };
      const columna = (lado, lista) => { const m = lista.length; if (!m) return; const hh = Math.min(300, (1080 - 2 * M - (m - 1) * gap - m * fuera(lista[0])) / m), w = hh / ratio, y0 = (1080 - (m * (hh + fuera(lista[0])) + (m - 1) * gap)) / 2; lista.forEach((c, k) => pon(c, lado === 'izq' ? M : 1920 - M - w, y0 + k * (hh + fuera(c) + gap), w)); };
      if (tipo === 'abajo') fila(0, true); else if (tipo === 'arriba') fila(M, false);
      else if (tipo === 'izquierda') columna('izq', cams); else if (tipo === 'derecha') columna('der', cams);
      else if (tipo === 'lados') { columna('izq', cams.filter((_, k) => k % 2 === 0)); columna('der', cams.filter((_, k) => k % 2 === 1)); }
      else if (tipo === 'cuadricula') { const cols = Math.ceil(Math.sqrt(n)), filas = Math.ceil(n / cols), w = Math.min((1920 - 2 * M - (cols - 1) * gap) / cols, ((1080 - 2 * M - (filas - 1) * gap) / filas - fuera(cams[0])) / ratio), x0 = (1920 - (cols * w + (cols - 1) * gap)) / 2, y0 = (1080 - (filas * (w * ratio + fuera(cams[0])) + (filas - 1) * gap)) / 2;
        cams.forEach((c, k) => pon(c, x0 + (k % cols) * (w + gap), y0 + Math.floor(k / cols) * (w * ratio + fuera(c) + gap), w)); }
      else if (tipo === 'podios') { cams.forEach(c => Object.assign(c, { placa: 'podio', forma: 'redondeada', marco: 'neon', resalte: 'crecer' })); fila(0, true); }
      ['completo', 'dividido'].forEach(d => { const A = (pl.escena.ajustes || {})[d]; if (A) cams.forEach(c => delete A['pz:' + c.id]); });
      cambiado(true); pinta(); toast(`${n} cámaras colocadas`);
    }
    function propsPieza(pz) {
      const imgs = P.recursos.filter(r => r.tipo === 'imagen');
      return `<label class="c">Nombre<input data-pp="nombre" value="${esc(pz.nombre || '')}"></label>
        ${pz.tipo === 'texto' ? `<label class="c">Texto<textarea data-pp="texto" rows="2">${esc(pz.texto || '')}</textarea></label><p class="ayuda" style="margin:2px 0 6px">Se rellenan solos: {episodio} {proyecto} {lider} {puntos_lider} {votos} {hora} {web}</p>` : ''}
        ${pz.tipo === 'qr' ? `<label class="c">Dirección del QR (vacío: la de votar)<input data-pp="texto" value="${esc(pz.texto || '')}"></label><label class="c">Texto debajo<input data-pp="pie" value="${esc(pz.pie || '')}"></label>` : ''}
        ${pz.tipo === 'imagen' ? `<label class="c">Imagen<select data-pp="imagen"><option value="">— Elige de la Biblioteca —</option>${imgs.map(r => `<option value="${r.id}" ${pz.imagen === r.id ? 'selected' : ''}>${esc(r.nombre)}</option>`).join('')}</select></label>` : ''}
        ${pz.tipo === 'reloj' ? `<label class="ch"><input type="checkbox" data-pp="segundos" ${pz.segundos ? 'checked' : ''}> Con segundos</label>` : ''}
        ${pz.tipo === 'camara' ? `<label class="c">Imagen de la cámara<select data-pp="fuente"><option value="hueco" ${(pz.fuente || 'hueco') === 'hueco' ? 'selected' : ''}>Hueco transparente: la pone vMix u OBS debajo</option><option value="dispositivo" ${pz.fuente === 'dispositivo' ? 'selected' : ''}>Cámara o capturadora de este ordenador</option><option value="url" ${pz.fuente === 'url' ? 'selected' : ''}>Dirección de vídeo, MJPEG o foto</option></select></label>
          ${pz.fuente === 'dispositivo' ? `<div class="fila"><label class="c crece">Dispositivo (parte del nombre; vacío: el primero)<input data-pp="dispositivo" value="${esc(pz.dispositivo || '')}" list="edCamL"></label><button class="peq" id="edCamD" title="Lista las cámaras que ve este navegador">Detectar</button></div><datalist id="edCamL"></datalist><label class="ch"><input type="checkbox" data-pp="espejo" ${pz.espejo ? 'checked' : ''}> Efecto espejo</label><p class="ayuda" style="margin:2px 0 6px">Se abre en el ordenador que muestra la salida (navegador a pantalla completa o vMix). OBS no deja usar cámaras dentro de una fuente Navegador: ahí usa el hueco.</p>` : ''}
          ${pz.fuente === 'url' ? `<label class="c">Dirección<input data-pp="url" value="${esc(pz.url || '')}" placeholder="http://… (.mp4, .webm, MJPEG o .jpg)"></label><label class="c">Refrescar la foto cada (s, 0 = vídeo o MJPEG)<input type="number" data-pp="refresco" value="${esc(pz.refresco || 0)}" style="width:90px"></label>` : ''}
          ${(pz.fuente || 'hueco') === 'hueco' ? `<p class="ayuda" style="margin:2px 0 6px">Usa la salida <code>/salida/capa</code> encima de la cámara en vMix u OBS y coloca la cámara en este hueco: X ${Math.round(pz.x || 0)}, Y ${Math.round(pz.y || 0)}, ${Math.round(pz.ancho || 480)}×${Math.round(pz.alto || 270)} px (${(100 * (pz.x || 0) / 1920).toFixed(1)} %, ${(100 * (pz.y || 0) / 1080).toFixed(1)} % · ${(100 * (pz.ancho || 480) / 1920).toFixed(1)} % de ancho). Si has movido la pieza en el editor, suma su desplazamiento.</p>` : ''}
          <label class="c">Jugador<select data-pp="jugador"><option value="" ${!pz.jugador && pz.jugador !== 0 ? 'selected' : ''}>Ninguno (solo el nombre de la pieza)</option><option value="turno" ${pz.jugador === 'turno' ? 'selected' : ''}>El que tiene el turno</option>${Array.from({ length: 8 }, (_, j) => `<option value="${j}" ${String(pz.jugador) === String(j) ? 'selected' : ''}>Jugador ${j + 1}</option>`).join('')}</select></label>
          <div class="fila"><label class="c">Alto (px)<input type="number" data-pp="alto" value="${esc(pz.alto || '')}" style="width:90px"></label><label class="c">Forma<select data-pp="forma">${CAM_FORMAS.map(([v, t]) => `<option value="${v}" ${(pz.forma || 'redondeada') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
          <div class="fila"><label class="c">Marco<select data-pp="marco">${CAM_MARCOS.map(([v, t]) => `<option value="${v}" ${camMarco(pz) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="c">Grosor (px)<input type="number" min="1" max="30" data-pp="grosor" value="${esc(pz.grosor || 6)}" style="width:70px"></label></div>
          <div class="fila"><label class="c">Nombre<select data-pp="placa">${CAM_PLACAS.map(([v, t]) => `<option value="${v}" ${camPlaca(pz) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="c">Letra (px)<input type="number" data-pp="tam" value="${esc(pz.tam || 30)}" style="width:70px"></label></div>
          <div class="fila"><label class="c">Al pulsar o tener el turno<select data-pp="resalte">${[['piloto', 'Brilla y piloto EN DIRECTO'], ['crecer', 'Brilla, piloto y se agranda'], ['ninguno', 'Nada']].map(([v, t]) => `<option value="${v}" ${(pz.resalte || 'piloto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
          <label class="ch"><input type="checkbox" data-pp="soloTurno" ${pz.soloTurno ? 'checked' : ''}> Atenuar cuando no es su turno</label>
          ${(pz.fuente || 'hueco') === 'hueco' && !['rect', 'redondeada', 'pastilla'].includes(pz.forma || 'redondeada') ? '<p class="ayuda" style="color:var(--amb)">vMix y OBS ponen la cámara rectangular: para esta forma, en OBS añade a la cámara el filtro «Máscara de imagen» con la máscara de abajo.</p>' : ''}
          <div class="tarj" style="padding:8px 10px;margin:8px 0"><b style="font-size:12px">Posición de la cámara en el mezclador</b><div class="ayuda" id="edVmx" style="margin:4px 0 6px"></div>
            <div class="botonera"><button class="peq" id="edVmxC">Copiar valores</button><button class="peq" id="edMask" title="PNG para el filtro «Máscara de imagen» de OBS">Máscara PNG para OBS</button><button class="peq" id="edCamTodas">Este estilo a todas las cámaras</button></div></div>` : ''}
        <div class="fila">${pz.tipo !== 'imagen' && pz.tipo !== 'camara' ? `<label class="c">Letra (px)<input type="number" data-pp="tam" value="${esc(pz.tam || 48)}" style="width:80px"></label><label class="c">Color<input type="color" data-pp="color" value="${esc(pz.color || '#ffffff')}"></label>` : ''}
          ${['imagen', 'qr', 'chat', 'camara'].includes(pz.tipo) ? `<label class="c">Ancho (px)<input type="number" data-pp="ancho" value="${esc(pz.ancho || '')}" style="width:90px"></label>` : ''}</div>
        ${pz.tipo === 'texto' || pz.tipo === 'reloj' ? `<label class="ch"><input type="checkbox" data-pp="conFondo" ${pz.fondo ? 'checked' : ''}> Con placa oscura detrás</label>` : ''}
        <div class="fila" style="margin-top:6px"><label class="c">X<input type="number" data-pp="x" value="${Math.round(pz.x || 0)}" step="10" style="width:90px"></label><label class="c">Y<input type="number" data-pp="y" value="${Math.round(pz.y || 0)}" step="10" style="width:90px"></label><span class="crece"></span><button class="peq" id="ppDel">${I('papelera')} Quitar pieza</button></div>
        <p class="ayuda">En el directo se enciende y apaga desde «Clasificación y piezas», la paleta (Ctrl+K) o Companion (<code>/atajo/pieza/${esc(pz.id)}</code>).</p><hr style="border:0;border-top:1px solid var(--lin);margin:10px 0">`;
    }
    function pinta() {
      $('#edLista').innerHTML = Object.keys(NOM).concat(PZ().map(x => 'pz:' + x.id)).map(k => `<div class="it fila ${k === sel ? 'sel' : ''}" data-k="${k}" style="padding:8px 10px;border-radius:10px;cursor:pointer;${k === sel ? 'background:rgba(245,184,46,.15);outline:1px solid var(--oro)' : ''}">
        <span class="crece"><b>${esc(nombreK(k))}</b>${k.startsWith('pz:') ? ' <span class="tag">propia</span>' : piezas[k] ? '' : ' <span class="ayuda">(no está en este concurso)</span>'}</span>${VIS[k] ? `<label class="fila" style="gap:4px" title="Visible al empezar"><input type="checkbox" data-vis="${k}" ${pl.escena[VIS[k]] !== false ? 'checked' : ''}> ${I('ojo')}</label>` : k.startsWith('pz:') ? `<label class="fila" style="gap:4px" title="Visible al empezar"><input type="checkbox" data-pvis="${k.slice(3)}" ${(PZ().find(x => x.id === k.slice(3)) || {}).visible !== false ? 'checked' : ''}> ${I('ojo')}</label>` : ''}</div>`).join('');
      $$('[data-pvis]').forEach(x => x.onchange = () => { const pz = PZ().find(y => y.id === x.dataset.pvis); if (pz) { pz.visible = x.checked; cambiado(); } });
      if (sel.startsWith('pz:') && !PZ().some(x => 'pz:' + x.id === sel)) sel = UI.edSel = 'zona';
      $$('#edLista [data-k]').forEach(el => el.onclick = e => { if (e.target.closest('label')) return; UI.edSel = sel = el.dataset.k; manda({ t: 'selec', k: sel }); pinta(); });
      $$('[data-vis]').forEach(x => x.onchange = () => { pl.escena[VIS[x.dataset.vis]] = x.checked; cambiado(); });
      const a = aj(sel), c = (piezas[sel] || {}).caja;
      const pzSel = sel.startsWith('pz:') ? PZ().find(x => 'pz:' + x.id === sel) : null;
      $('#edProp').innerHTML = `<h2 style="margin:0 0 8px">${esc(nombreK(sel))}</h2>${pzSel ? propsPieza(pzSel) : ''}
        <div class="fila"><label class="c">X<input type="number" id="epX" value="${Math.round(a.dx)}" step="10" style="width:90px"></label><label class="c">Y<input type="number" id="epY" value="${Math.round(a.dy)}" step="10" style="width:90px"></label><label class="c">Tamaño %<input type="number" id="epS" value="${Math.round(a.s * 100)}" min="30" max="250" step="5" style="width:90px"></label></div>
        <input type="range" id="epR" min="30" max="250" value="${Math.round(a.s * 100)}" style="width:100%;margin:8px 0">
        <p class="ayuda" style="margin:4px 0">Alinear</p><div class="botonera"><button class="peq" data-al="izq">⇤ Izquierda</button><button class="peq" data-al="h">↔ Centro</button><button class="peq" data-al="der">Derecha ⇥</button><button class="peq" data-al="arriba">⤒ Arriba</button><button class="peq" data-al="v">↕ Medio</button><button class="peq" data-al="abajo">⤓ Abajo</button></div>
        <p class="ayuda" style="margin:10px 0 4px">Mover</p><div class="botonera"><button class="peq" data-mv="-10,0">←</button><button class="peq" data-mv="0,-10">↑</button><button class="peq" data-mv="0,10">↓</button><button class="peq" data-mv="10,0">→</button><button class="peq" id="epRes">↺ Posición original</button></div>
        ${c ? `<p class="ayuda" style="margin-top:10px">Caja original: ${Math.round(c.w)}×${Math.round(c.h)} px en (${Math.round(c.x)}, ${Math.round(c.y)}). Pantalla de 1920×1080; margen seguro de 40 px.</p>` : ''}`;
      const aplica = v => { guarda(sel, v); manda({ t: 'ajusteSet', k: sel, v: aj(sel) }); };
      const lee = () => ({ dx: +$('#epX').value || 0, dy: +$('#epY').value || 0, s: Math.max(.3, Math.min(2.5, (+$('#epS').value || 100) / 100)) });
      ['#epX', '#epY', '#epS'].forEach(q => $(q).oninput = () => { $('#epR').value = $('#epS').value; aplica(lee()); });
      $('#epR').oninput = () => { $('#epS').value = $('#epR').value; aplica(lee()); };
      $$('[data-al]').forEach(b => b.onclick = () => manda({ t: 'alinear', k: sel, modo: b.dataset.al }));
      $$('[data-mv]').forEach(b => b.onclick = () => { const [x, y] = b.dataset.mv.split(',').map(Number), v = aj(sel); aplica({ dx: v.dx + x, dy: v.dy + y, s: v.s }); pinta(); });
      $('#epRes').onclick = () => { aplica({ dx: 0, dy: 0, s: 1 }); pinta(); };
      if (pzSel) {
        $$('[data-pp]', $('#edProp')).forEach(i => i.onchange = () => {
          const k = i.dataset.pp; if (k === 'conFondo') pzSel.fondo = i.checked ? 'rgba(0,0,0,.45)' : ''; else if (i.type === 'checkbox') pzSel[k] = i.checked; else if (i.type === 'number') pzSel[k] = i.value === '' ? '' : Number(i.value); else pzSel[k] = i.value;
          cambiado(true); if (k === 'nombre' || k === 'fuente' || pzSel.tipo === 'camara') pinta();
        });
        if (pzSel.tipo === 'camara') {
          const G = camGeo(pzSel);
          $('#edVmx').innerHTML = `Imagen en X ${G.x}, Y ${G.y}, ${G.w}×${G.h} px.${usaVmix() ? ` En vMix (Posición de la entrada de la cámara): <b>Zoom ${G.zoom}</b> · <b>Pan X ${G.panX}</b> · <b>Pan Y ${G.panY}</b>${G.cropY ? ' · recorta arriba y abajo (Crop Y) porque el hueco es más bajo que 16:9' : ''}.` : ''}${usaObs() ? ` En OBS (Transformar → Editar transformación, con lienzo de 1920×1080): posición <b>${G.x}, ${G.y}</b>, caja delimitadora «Escalar hasta los límites exteriores» de <b>${G.w}×${G.h}</b> y «Recortar a la caja delimitadora». O pulsa «Encajar en OBS».` : ''}`;
          $('#edVmxC').onclick = () => { navigator.clipboard.writeText(`${pzSel.nombre}: Zoom ${G.zoom} · Pan X ${G.panX} · Pan Y ${G.panY} · ${G.x},${G.y} ${G.w}x${G.h}`).then(() => toast('Copiado')); };
          $('#edCamTodas').onclick = () => { const k = ['forma', 'marco', 'grosor', 'placa', 'tam', 'resalte', 'soloTurno']; let n = 0; PZ().filter(x => x.tipo === 'camara' && x !== pzSel).forEach(x => { k.forEach(c => { x[c] = pzSel[c]; }); n++; }); cambiado(true); toast(n ? `Estilo copiado a ${n} cámaras` : 'No hay más cámaras'); };
          $('#edMask').onclick = () => {
            const c = document.createElement('canvas'), w = c.width = Math.max(16, G.w), h = c.height = Math.max(16, G.h), x = c.getContext('2d'), f = pzSel.forma || 'redondeada';
            x.fillStyle = '#fff'; x.beginPath();
            const P = pts => { pts.forEach(([a, b], i) => i ? x.lineTo(a * w, b * h) : x.moveTo(a * w, b * h)); x.closePath(); };
            if (f === 'circulo') x.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, 7); else if (f === 'hexagono') P([[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]]); else if (f === 'rombo') P([[.5, 0], [1, .5], [.5, 1], [0, .5]]); else if (f === 'inclinada') P([[.07, 0], [1, 0], [.93, 1], [0, 1]]);
            else { const r = f === 'pastilla' ? Math.min(w, h) / 2 : f === 'rect' ? 0 : Math.max(4, 26 - camGrosor(pzSel)); x.roundRect(0, 0, w, h, r); }
            x.fill(); const a = document.createElement('a'); a.download = `mascara-${(pzSel.nombre || 'camara').replace(/[^\w-]+/g, '-')}.png`; a.href = c.toDataURL('image/png'); a.click();
            toast('En OBS: clic derecho en la cámara → Filtros → ＋ «Máscara de imagen/mezcla» → Máscara alfa y elige este PNG');
          };
        }
        if ($('#edCamD')) $('#edCamD').onclick = async () => {
          try { const st = await navigator.mediaDevices.getUserMedia({ video: true }); st.getTracks().forEach(t => t.stop()); const L = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
            $('#edCamL').innerHTML = L.map(d => `<option value="${esc(d.label)}">`).join(''); toast(L.length ? 'Cámaras: ' + L.map(d => d.label).join(' · ') : 'Este navegador no ve ninguna cámara'); }
          catch (e) { toast('No se pudo ver las cámaras: ' + (e.message || e.name), true); }
        };
        $('#ppDel').onclick = () => { if (!confirm(`¿Quitar la pieza «${pzSel.nombre}»?`)) return; pl.escena.piezas = PZ().filter(x => x !== pzSel); UI.edSel = sel = 'zona'; cambiado(true); pinta(); };
      }
    }
    UI.alAjuste = msg => { if (msg.diseno !== dis) { UI.edDiseno = dis = msg.diseno; $$('[data-ed]').forEach(x => x.classList.toggle('oro', x.dataset.ed === dis)); } guarda(msg.k, msg.v); if (msg.k === sel && !(document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.closest('#edProp'))) pinta(); };
    UI.alMensajeEditor = msg => {
      if (msg.t === 'sel') { UI.edSel = sel = msg.k; pinta(); }
      if (msg.t === 'piezas') { piezas = msg.piezas || {}; if (msg.diseno && msg.diseno !== dis) { UI.edDiseno = dis = msg.diseno; $$('[data-ed]').forEach(x => x.classList.toggle('oro', x.dataset.ed === dis)); } if (!(document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.closest('#edProp'))) pinta(); manda({ t: 'selec', k: sel }); }
    };
    document.onkeydown = e => {
      if (PAGINA !== 'editor' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
      e.preventDefault(); const st = e.shiftKey ? 1 : 10, v = aj(sel); guarda(sel, { dx: v.dx + d[0] * st, dy: v.dy + d[1] * st, s: v.s }); manda({ t: 'ajusteSet', k: sel, v: aj(sel) }); pinta();
    };
    pinta();
  };

  /* ================= GALERÍA ================= */
  PAGINAS.galeria = async m => {
    UI.galIdioma = UI.galIdioma || (window.IDIOMA || 'es');
    m.innerHTML = `<h1>Galería</h1><p class="sub">Formatos listos para usar: plantilla, aspecto y un episodio de muestra. Pulsa «Ver» para probarlo sin tocar nada y «Usar» para añadirlo a este proyecto.</p>
      <div class="fila" style="margin-bottom:12px"><span class="ayuda">Contenido de muestra en:</span><button class="peq" data-gi="es">Español</button><button class="peq" data-gi="en">English</button><button class="peq" data-gi="">Todos</button><span class="crece"></span><span class="ayuda">Packs:</span><select id="galPk"><option value="">Todos los formatos</option><option value="-">Formatos básicos</option></select></div>
      <div id="galG" class="grid" style="grid-template-columns:repeat(auto-fill,minmax(270px,1fr))"><p class="ayuda">Cargando…</p></div>`;
    $$('[data-gi]').forEach(b => { b.classList.toggle('oro', b.dataset.gi === UI.galIdioma); b.onclick = () => { UI.galIdioma = b.dataset.gi; ir('galeria'); }; });
    const r = await api('/api/galeria'), packs = [...new Set(r.plantillas.filter(x => x.pack && (!UI.galIdioma || x.idioma === UI.galIdioma)).map(x => x.pack))];
    $('#galPk').insertAdjacentHTML('beforeend', packs.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('')); $('#galPk').value = UI.galPack || ''; if ($('#galPk').value !== (UI.galPack || '')) UI.galPack = '';
    $('#galPk').onchange = e => { UI.galPack = e.target.value; ir('galeria'); };
    const lista = r.plantillas.filter(x => (!UI.galIdioma || !x.idioma || x.idioma === UI.galIdioma) && (!UI.galPack || (UI.galPack === '-' ? !x.pack : x.pack === UI.galPack)));
    const tarjeta = x => { const c = x.colores || {}; return `<div class="tarj gal" style="margin:0;display:flex;flex-direction:column;gap:6px">
      <div style="height:64px;border-radius:10px;background:linear-gradient(160deg,${esc(c.fondoArriba || '#111')},${esc(c.fondoAbajo || '#333')});position:relative;overflow:hidden;border:1px solid var(--borde)"><span style="position:absolute;left:12px;bottom:10px;font:800 15px Inter;color:${esc(c.texto || '#fff')};text-shadow:0 0 10px ${esc(c.neon || '#f36')}">${esc((MODS[x.modulo] || {}).nombre || x.modulo)}</span><span style="position:absolute;right:10px;top:10px;display:flex;gap:4px">${['neon', 'oro', 'acierto', 'fallo'].map(k => c[k] ? `<i style="width:12px;height:12px;border-radius:50%;background:${esc(c[k])}"></i>` : '').join('')}</span></div>
      <b style="font-size:16px">${esc(x.nombre)}${x.pack ? ` <span class="tag" style="background:var(--amb);color:#2a1300">${esc(x.pack)}</span>` : ''}${x.origen === 'propia' ? ' <span class="tag">tuya</span>' : ''}${x.idioma && !UI.galIdioma ? ` <span class="tag">${esc(x.idioma.toUpperCase())}</span>` : ''}</b><span class="ayuda" style="flex:1">${esc(x.descripcion || '')}</span>
      <span class="ayuda notr">${esc(x.tema || '')}${x.items ? ' · ' + x.items + ' ' + (x.items === 1 ? 'elemento' : 'elementos') : ''}${x.jugadores ? ' · ' + x.jugadores + ' ' + (x.jugadores === 1 ? 'jugador' : 'jugadores') : ''}</span>
      <div class="fila"><button class="peq" data-gv="${esc(x.archivo)}">▶ Ver</button><button class="peq rosa" data-gu="${esc(x.archivo)}">＋ Usar</button>${x.origen === 'propia' ? `<button class="peq" data-gb="${esc(x.archivo)}">${I('papelera')}</button>` : ''}</div></div>`; };
    $('#galG').innerHTML = lista.map(tarjeta).join('') + `<div class="tarj" style="margin:0;border-style:dashed"><b>Tu galería</b><p class="ayuda">Guarda cualquier plantilla tuya desde Concursos → Ajustes y aspecto → «⇪ Exportar» → «Guardar en mi galería» y aparecerá aquí en todos tus proyectos. También puedes copiar archivos .concurso a la carpeta:</p><code style="font-size:12px;word-break:break-all">${esc(r.carpeta)}</code></div>`;
    const busca = a => r.plantillas.find(x => x.archivo === a);
    $$('[data-gv]').forEach(b => b.onclick = () => { const x = busca(b.dataset.gv);
      modal(x.nombre, `<p class="ayuda">${esc(x.descripcion || '')}</p><div id="galP"></div><div class="fila" style="margin-top:8px"><span class="crece"></span><button class="rosa" id="galU">＋ Usar en este proyecto</button></div>`, c => { vistaPrevia($('#galP', c), 'galeria:' + x.archivo, '', true); $('#galU', c).onclick = () => usar(x); }, true); });
    $$('[data-gu]').forEach(b => b.onclick = () => usar(busca(b.dataset.gu)));
    $$('[data-gb]').forEach(b => b.onclick = async () => { if (!confirm('¿Quitar esta plantilla de tu galería? Va a la papelera.')) return; await api('/api/galeria/borrar', { method: 'POST', body: { archivo: b.dataset.gb } }); ir('galeria'); });
    async function usar(x) {
      modal('Usar «' + x.nombre + '»', `<p class="ayuda">Se añade a este proyecto una plantilla nueva con su episodio de muestra${x.items ? '' : ''}. Luego cambia el contenido en Concursos.</p><label class="ch"><input type="checkbox" id="guT"> Aplicar también su aspecto (${esc(x.tema || '')}) a todo el proyecto</label><button class="rosa" id="guOk" style="margin-top:8px">＋ Añadir</button>`, c => {
        $('#guOk', c).onclick = async () => { await guardarYa(); const j = await api('/api/galeria/usar', { method: 'POST', body: { archivo: x.archivo, tema: $('#guT', c).checked } }); if (UI.demo) { UI.demo.cerrar(); UI.demo = null; } await recargarProyecto(); cerrarModal(); toast('Añadida: ' + x.nombre); UI.plantilla = j.plantilla; ir('plantillas'); };
      });
    }
  };

  PAGINAS.biblioteca = async m => {
    m.innerHTML = `<h1>Biblioteca</h1><p class="sub">Imágenes, vídeos, sonidos y fuentes del proyecto. Se copian dentro de la carpeta del proyecto, así que puedes llevarte la carpeta a otro ordenador.</p>
      <div class="soltar" id="bDrop">Arrastra aquí archivos (jpg, png, webp, gif, mp4, webm, mp3, wav, ogg, ttf, otf, woff2…) o <u>haz clic para elegir</u></div>
      <div class="fila" style="margin-bottom:12px"><input id="bBus" placeholder="Buscar…" class="crece"><select id="bTipo"><option value="">Todo</option><option value="imagen">Imágenes</option><option value="video">Vídeos</option><option value="audio">Sonidos</option><option value="fuente">Fuentes</option></select></div>
      <div class="grid" id="bGrid"></div>`;
    let usos = await api('/api/recursos/usos').catch(() => ({}));
    const pinta = () => {
      const q = $('#bBus').value.toLowerCase(), tp = $('#bTipo').value;
      const l = P.recursos.filter(r => (!tp || r.tipo === tp) && r.nombre.toLowerCase().includes(q));
      $('#bGrid').innerHTML = l.map(r => { const u = '/recursos/' + encodeURI(r.archivo); const n = (usos[r.id] || []).length;
        return `<div class="rec" data-id="${r.id}"><div class="vis" style="${r.tipo === 'imagen' ? `background-image:url('${u}')` : ''}">${r.tipo === 'video' ? `<video src="${u}" muted preload="metadata"></video>` : r.tipo === 'audio' ? I('musica') : r.tipo === 'fuente' ? '<span style="font-size:22px">Aa</span>' : r.tipo === 'imagen' ? '' : I('lista')}</div>
        <div class="inf"><input value="${esc(r.nombre)}"><div class="fila" style="margin-top:5px;gap:4px"><small class="crece">${r.tipo} · ${r.tam < 1048576 ? Math.max(1, Math.round(r.tam / 1024)) + ' KB' : (r.tam / 1048576).toFixed(1) + ' MB'}${n ? ` · en uso (${n})` : ''}</small>${r.tipo === 'audio' ? '<button class="peq" data-a="play">▶</button>' : ''}<button class="peq" data-a="del">${I('papelera')}</button></div></div></div>`; }).join('') || '<p class="ayuda">No hay archivos.</p>';
      $$('#bGrid .rec').forEach(el => {
        const id = el.dataset.id, r = P.recursos.find(x => x.id === id);
        el.querySelector('input').onchange = async e => { r.nombre = e.target.value; await api('/api/recursos/' + id, { method: 'PATCH', body: { nombre: r.nombre } }); };
        const v = el.querySelector('video'); if (v) { el.onmouseenter = () => v.play().catch(() => { /* el navegador no deja reproducir todavía */ }); el.onmouseleave = () => v.pause(); }
        el.onclick = async e => {
          const a = e.target.dataset.a;
          if (a === 'play') probarSonido('rec:' + id);
          if (a === 'del') {
            let rr = await api('/api/recursos/' + id, { method: 'DELETE' });
            if (rr._status === 409) { if (!confirm(`«${r.nombre}» se usa en: ${rr.usos.join(', ')}.\n¿Borrarlo igualmente? Esos sitios se quedarán sin archivo.`)) return; rr = await api('/api/recursos/' + id + '?forzar=1', { method: 'DELETE' }); }
            P.recursos = P.recursos.filter(x => x.id !== id); pinta();
          }
        };
      });
    };
    $('#bBus').oninput = pinta; $('#bTipo').onchange = pinta;
    zonaSubida($('#bDrop'), '', async () => { usos = await api('/api/recursos/usos').catch(() => ({})); pinta(); });
    pinta();
  };

  /* ================= SALIDAS Y VMIX ================= */
  PAGINAS.salidas = async m => {
    INFO = await api('/api/info');
    const ip = (INFO.ips || [])[0] || 'localhost', base = `http://${ip}:${INFO.puerto}`;
    const v = P.ajustes.vmix = P.ajustes.vmix || { ip: '127.0.0.1', puerto: 8088 };
    const MZ = mezcladorP();
    m.dataset.mez = MZ;
    m.innerHTML = `<h1>Salidas y mezclador</h1><p class="sub">Qué poner en vMix u OBS y cómo comprobar que todo está conectado.</p>
      <div class="tarj mez-elige"><h2 style="margin-top:0">¿Con qué mezclas?</h2><p class="ayuda">Elige el programa con el que emites. PlatóLive enseña solo lo que te sirve y manda las acciones automáticas a ese mezclador. Se guarda en el proyecto.</p>
        <div class="mez-ops">${[['vmix', 'vMix', 'Entradas Web Browser, Web Controller, vMix Call y simulador.'], ['obs', 'OBS Studio', 'Fuentes de navegador, escenas y WebSocket. Lo que usan casi todos los streamers.'], ['ambos', 'Los dos', 'Por ejemplo, vMix en el plató y OBS para emitir en Twitch.'], ['ninguno', 'Otro o ninguno', 'Wirecast, ATEM o solo el navegador. Sin acciones automáticas.']].map(([k, t, d]) => `<button class="mez-op${MZ === k ? ' on' : ''}" data-mez="${k}"><b>${t}</b><span>${d}</span></button>`).join('')}</div></div>
      <div class="col2"><div>
        <div class="tarj"><h2 style="margin-top:0">Direcciones de las salidas</h2>
          <p class="ayuda solo-vmix">En vMix: <b>Add Input → Web Browser</b>, pega la dirección, tamaño <b>1920×1080</b>. Usa la IP si vMix está en otro ordenador.</p>
          <p class="ayuda solo-obs">En OBS: lo más rápido es <b>OBS Studio → Añadir a la escena</b>, más abajo. A mano: Fuentes → ＋ → <b>Navegador</b>, pega la dirección, 1920×1080 y marca «Controlar el audio mediante OBS».</p>
          <h3>Concurso completo (con fondo)</h3><div class="fila"><span class="url">${base}/salida/principal</span><button class="peq" data-c="${base}/salida/principal">Copiar</button></div>
          <h3>Solo grafismo (fondo transparente)</h3><div class="fila"><span class="url">${base}/salida/capa</span><button class="peq" data-c="${base}/salida/capa">Copiar</button></div>
          <p class="ayuda">Para poner encima de cámaras o de otro fondo<span class="solo-vmix">: en vMix ponla en una capa (Layers / Overlay)</span><span class="solo-obs">${MZ === 'ambos' ? '; ' : ': '}en OBS déjala la primera de la lista de fuentes, encima de la cámara</span>.</p>
          <h3>Vista para presentadores (tablet o móvil)</h3><div class="fila"><span class="url">${base}/presentador</span><button class="peq" data-c="${base}/presentador">Copiar</button></div>
          <p class="ayuda">Solo lectura y letra grande: lo que hay en pantalla y la respuesta correcta, el marcador y el tiempo.</p>
          <h3>Pantalla del recinto (público en el plató o la sala) <span class="tag">Pro</span></h3><div class="fila"><span class="url">${base}/recinto</span><button class="peq" data-c="${base}/recinto">Copiar</button></div>
          <p class="ayuda">Para la pantalla grande del público: letra enorme, QR para votar, clasificación y quién pulsa. Ábrela a pantalla completa en un navegador (F11) o como otra entrada de vMix.</p>
          <h3>OBS Studio, Wirecast, ATEM Mini y otros</h3>
          <p class="ayuda"><b>OBS:</b> Fuentes → ＋ → <b>Navegador</b>, pega la dirección de la salida, 1920×1080 y marca «Controlar el audio mediante OBS» para oír los sonidos. Para el grafismo encima de la cámara usa <code>/salida/capa</code> (fondo transparente). <b>Wirecast:</b> Web Page Source con la misma dirección. <b>ATEM u otro mezclador por hardware:</b> abre la salida a pantalla completa en un ordenador y llévala por HDMI.</p>
          <h3>Panel de control remoto (tablet, móvil u otro PC)</h3><div class="fila"><span class="url">${base}/control</span><button class="peq" data-c="${base}/control">Copiar</button></div>
          ${(INFO.ips || []).length > 1 ? `<p class="ayuda">Otras IP de este equipo: ${INFO.ips.slice(1).join(', ')}</p>` : ''}
        </div>
        <div class="tarj"><h2 style="margin-top:0">Red local</h2>${INFO.red
          ? `<p class="ayuda"><span class="bien">●</span> <b>Activada.</b> Móviles, tablets, vMix u OBS en otro ordenador de la misma red pueden abrir las direcciones de arriba.</p>${INFO.local ? '<button id="redB">Volver a solo este ordenador</button>' : ''}`
          : `<p class="ayuda"><b>Solo este ordenador.</b> Así Windows no enseña ningún aviso del firewall. Sirve si vMix u OBS están en este mismo PC. Los pulsadores y la votación por internet también funcionan (enlace por internet).</p><p class="ayuda">Actívala para móviles o tablets en la wifi, el panel remoto o vMix en otro PC. Windows pedirá permiso <b>una sola vez</b>: marca «Redes privadas» y pulsa «Permitir».</p>${INFO.local ? '<button class="rosa" id="redB">Activar la red local</button>' : ''}`}</div>
        <div class="tarj"><h2 style="margin-top:0">Conectados ahora</h2><div id="sCon"></div></div>
        <div class="tarj"><h2 style="margin-top:0">PIN para otros equipos</h2>${INFO.local ? `<p class="ayuda">Con PIN, una tablet u otro ordenador de la red necesitan escribirlo para editar o controlar. Este ordenador y las salidas de vMix nunca lo piden. Vacío = sin PIN.</p><div class="fila"><input id="pinSet" class="crece" placeholder="Sin PIN" value="${esc(INFO.pin || '')}" maxlength="20"><button id="pinGu">Guardar</button></div>` : '<p class="ayuda">Solo se puede cambiar en el ordenador del programa.</p>'}</div>
        <div class="tarj"><h2 style="margin-top:0">Datos</h2><p class="ayuda">Proyectos guardados en:<br><code>${esc(INFO.datos)}</code><br>Versión ${esc(INFO.version)}</p></div>
      </div><div>
        <div class="tarj solo-vmix"><h2 style="margin-top:0">Conexión con vMix</h2><p class="ayuda">Activa en vMix <b>Settings → Web Controller</b> (sin contraseña). Puerto por defecto 8088.</p>
          <div class="fila"><label class="c crece">IP del ordenador de vMix<input id="vIp"></label><label class="c">Puerto<input id="vPu" type="number" style="width:90px"></label><button class="rosa" id="vTest">Probar</button></div>
          <div id="vRes"></div></div>
        <div class="tarj"><h2 style="margin-top:0">Concursantes y público por internet</h2><p class="ayuda">Para concursantes que entran por vMix Call desde casa y para que vote el público con datos móviles. Crea un enlace público temporal con Cloudflare (gratis, sin cuenta). Por ese enlace <b>solo</b> se abren el pulsador personal de cada jugador y la votación; el resto pide el PIN. Los enlaces de pulsador y el QR de la votación pasan a usar la dirección de internet.</p>
          <div class="fila"><button id="tunB"></button><span class="crece" id="tunE"></span></div></div>
        <div class="tarj" id="licCard"></div>
        <div class="tarj" id="chatCard"></div>
        <div class="tarj" id="jgCard"></div>
        <div class="tarj" id="comCard"></div>
        <div class="tarj" id="twCard"></div>
        <div class="tarj solo-obs" id="obsCard"></div>
        <div class="tarj" id="iaCard"></div>
        <div class="tarj solo-vmix"><h2 style="margin-top:0">Simulador de vMix</h2><p class="ayuda">Para ensayar sin vMix: el programa manda las órdenes a un vMix de mentira y aquí ves qué haría el de verdad (qué cámara sale, qué overlay entra). Al apagarlo vuelve la conexión real.</p>
          <div class="fila"><button id="simB"></button><span class="ayuda crece" id="simE"></span></div><div id="simL" style="max-height:300px;overflow:auto;margin-top:8px"></div></div>
      </div></div>
        <div class="tarj"><h2 style="margin-top:0">Stream Deck, Companion y mando MIDI</h2><p class="ayuda"><b>Lo mejor con Companion:</b> el módulo propio <b>PlatóLive</b> (archivo <code>platolive-*.tgz</code>, junto al programa). En Companion: Modules → <b>Import module package</b>, y añade la conexión con la IP de este ordenador y el puerto ${location.port || 8770}. Trae botones ya hechos, el color de quien pulsa, el marcador y el cronómetro en las teclas. Sin módulo, cada botón puede ser una petición web: <b>Generic HTTP</b>, acción <b>GET</b> con la dirección. Sirve igual para cualquier mando que pueda abrir una URL. Con un mando <b>MIDI</b> (pads, teclado, APC, nanoKONTROL…) conectado a este ordenador, pulsa «Asignar» y luego el botón del mando.</p>
          <div class="fila" style="margin-bottom:8px"><span class="ayuda crece">${LIVE.ctx && LIVE.ctx.plantilla ? 'Botones para el episodio en directo: <b>' + esc(LIVE.ctx.episodio.nombre) + '</b>' : 'Carga un episodio en Directo para ver también los botones de su concurso.'}</span><button class="peq" id="atTodo">Copiar lista</button></div>
          <p class="ayuda" id="midiEst"></p><div id="atajos" style="max-height:460px;overflow:auto"></div></div>`;
    if ($('#pinGu')) $('#pinGu').onclick = async () => { await api('/api/ajustes/pin', { method: 'POST', body: { pin: $('#pinSet').value } }); toast($('#pinSet').value.trim() ? 'PIN guardado' : 'PIN quitado'); ir('salidas'); };
    $$('[data-c]', m).forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.c).then(() => toast('Copiado')).catch(() => toast('Selecciona y copia a mano', true)); });
    tarjetasPro();
    $$('[data-mez]', m).forEach(b => b.onclick = () => { P.ajustes.mezclador = b.dataset.mez; cambiado(true); ir('salidas'); });
    $('#vIp').value = v.ip; $('#vPu').value = v.puerto;
    $('#vIp').oninput = e => { v.ip = e.target.value.trim(); cambiado(); }; $('#vPu').oninput = e => { v.puerto = Number(e.target.value) || 8088; cambiado(); };
    $('#vTest').onclick = async () => {
      await guardarYa(); $('#vRes').innerHTML = '<p class="ayuda">Conectando…</p>';
      const r = await api('/api/vmix/estado');
      if (!r.ok) { $('#vRes').innerHTML = `<div class="aviso">No responde vMix (${esc(r.error)}). Revisa que vMix esté abierto, el Web Controller activado y la IP correcta.</div>`; return; }
      const nuestras = r.entradas.filter(e => /salida\/(principal|capa)/.test(e.titulo) || e.tipo === 'Browser');
      $('#vRes').innerHTML = `<p class="bien">✓ Conectado a vMix ${esc(r.version)} ${esc(r.edicion || '')}</p><p class="ayuda">${nuestras.length ? `Entradas de navegador: ${nuestras.map(e => `<b>${e.numero}</b> ${esc(e.titulo)}`).join(', ')}` : 'No hay ninguna entrada Web Browser todavía.'}</p>
        <table class="t"><tr><th>Nº</th><th>Entrada</th><th>Tipo</th><th></th></tr>${r.entradas.map(e => `<tr><td>${e.numero}</td><td>${esc(e.titulo)}${e.numero == r.programa ? ' <span class="tag vivo">PGM</span>' : ''}${e.numero == r.preview ? ' <span class="tag">PRV</span>' : ''}</td><td>${esc(e.tipo)}</td><td>${e.tipo === 'Browser' ? `<button class="peq" data-r="${e.numero}">Recargar</button>` : ''}</td></tr>`).join('')}</table>`;
      $$('[data-r]', $('#vRes')).forEach(b => b.onclick = async () => { const x = await api('/api/vmix/funcion', { method: 'POST', body: { funcion: 'BrowserReload', input: b.dataset.r } }); toast(x.ok ? 'Recargada' : 'Error: ' + x.error, !x.ok); });
    };
    const lista = listaAtajos(base);
    const pintaAtajos = () => {
      const mp = P.ajustes.midi || [], ruta = u => u.split('/atajo/')[1].replace(/[?&]pin=[^&]*/, '');
      $('#atajos').innerHTML = '<table class="t">' + lista.map(([g, l, u]) => { if (g) return `<tr><th colspan="4">${esc(g)}</th></tr>`; const m = mp.find(x => x.atajo === ruta(u)), apr = MIDI.aprendiendo && MIDI.aprendiendo.atajo === ruta(u);
        return `<tr><td>${esc(l)}</td><td><span class="url" style="display:block;font-size:11px">${esc(u)}</span></td><td><button class="peq" data-c="${esc(u)}">Copiar</button></td><td style="white-space:nowrap"><button class="peq ${apr ? 'oro' : m ? 'on' : ''}" data-midi="${esc(ruta(u))}" data-n="${esc(l)}" title="Asignar a un botón del mando MIDI">${apr ? 'Pulsa en el mando…' : m ? I('teclado') + ' ' + esc(m.clave) : I('teclado') + ' Asignar'}</button>${m ? `<button class="peq" data-quitar="${esc(ruta(u))}">✕</button>` : ''}</td></tr>`; }).join('') + '</table>';
      $$('#atajos [data-c]').forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.c).then(() => toast('Copiado')));
      $$('#atajos [data-midi]').forEach(b => b.onclick = async () => { if (!MIDI.acc && !(await iniciarMidi(true))) return; MIDI.aprendiendo = MIDI.aprendiendo && MIDI.aprendiendo.atajo === b.dataset.midi ? null : { atajo: b.dataset.midi, nombre: b.dataset.n }; pintaAtajos(); });
      $$('#atajos [data-quitar]').forEach(b => b.onclick = () => { P.ajustes.midi = (P.ajustes.midi || []).filter(x => x.atajo !== b.dataset.quitar); cambiado(); pintaAtajos(); });
      const est = $('#midiEst'); if (est) est.innerHTML = !navigator.requestMIDIAccess ? '<span class="mal">Este navegador no permite MIDI (usa Chrome o Edge, y ábrelo como localhost en el ordenador del mando).</span>' : MIDI.acc ? (MIDI.entradas().length ? '<span class="bien">●</span> Mandos: ' + MIDI.entradas().map(esc).join(', ') : '<span class="mal">●</span> MIDI activo, pero no hay ningún mando conectado') : 'MIDI sin activar. Pulsa «Asignar» en cualquier fila para activarlo.';
    };
    MIDI.repintar = pintaAtajos; pintaAtajos();
    $('#atTodo').onclick = () => navigator.clipboard.writeText(lista.filter(x => !x[0]).map(x => x[1] + '\t' + x[2]).join('\n')).then(() => toast('Lista copiada (nombre y dirección, separados por tabulador)'));
    const pintaSim = async () => {
      if (PAGINA !== 'salidas' || !$('#simB')) return clearInterval(pintaSim.t);
      const r = await api('/api/vmix/simulador').catch(() => null); if (!r) return;
      $('#simB').textContent = r.encendido ? 'Apagar el simulador' : 'Usar el simulador'; $('#simB').className = r.encendido ? 'oro' : '';
      $('#simE').innerHTML = r.encendido ? `Programa: <b>${esc(r.programa)}</b> · Preview: ${esc(r.preview)}${r.overlays.some(Boolean) ? ' · Overlays: ' + r.overlays.map((o, i) => o ? `${i + 1}=${esc(o)}` : '').filter(Boolean).join(', ') : ''}` : 'Apagado';
      $('#simL').innerHTML = r.encendido ? (r.log.length ? '<table class="t"><tr><th>Hora</th><th>Orden</th><th>Entrada de vMix</th><th>Resultado</th></tr>' + r.log.map(l => `<tr><td>${new Date(l.hora).toLocaleTimeString()}</td><td>${esc(l.funcion)}</td><td>${esc(l.input)}</td><td class="${l.ok ? '' : 'mal'}">${esc(l.efecto)}</td></tr>`).join('') + '</table>' : '<p class="ayuda">Aún no ha llegado ninguna orden. Usa «Probar» o lanza un concurso con acciones de vMix.</p>') : '';
    };
    $('#simB').onclick = async () => { const on = $('#simB').textContent.startsWith('Usar'); await guardarYa(); await api('/api/vmix/simulador', { method: 'POST', body: { encender: on } }); await recargarProyecto(); toast(on ? 'Simulador encendido: las órdenes de vMix van a él' : 'Simulador apagado: vuelve la conexión real'); ir('salidas'); };
    const pintaTun = async (r) => {
      r = r || await api('/api/tunel').catch(() => null); if (!r || !$('#tunB')) return;
      const on = r.estado === 'encendido' || r.estado === 'conectando' || r.estado === 'descargando';
      $('#tunB').textContent = on ? 'Apagar el enlace por internet' : 'Encender el enlace por internet'; $('#tunB').className = on ? 'oro' : '';
      $('#tunE').innerHTML = r.estado === 'encendido' ? `<b>${esc(r.url)}</b> <button class="peq" id="tunC">Copiar</button> <span class="ayuda">· votación: ${esc(r.url)}/votar</span>`
        : r.estado === 'conectando' ? '<span class="ayuda">Conectando con Cloudflare…</span>' + (r.error ? ` <span class="mal">${esc(r.error)}</span>` : '')
        : r.estado === 'descargando' ? '<span class="ayuda">Descargando cloudflared (unos 50 MB, solo la primera vez)…</span>'
        : r.estado === 'error' ? `<span class="mal">${esc(r.error)}</span>` : `<span class="ayuda">Apagado${r.instalado ? '' : ' · la primera vez descargará cloudflared'}</span>`;
      if ($('#tunC')) $('#tunC').onclick = () => navigator.clipboard.writeText(r.url).then(() => toast('Copiado'));
      if (on && r.estado !== 'encendido') setTimeout(() => PAGINA === 'salidas' && pintaTun(), 1500);
    };
    $('#tunB').onclick = async () => {
      const on = $('#tunB').textContent.startsWith('Encender');
      if (on && !(await api('/api/info')).pinRequerido && !confirm('No hay PIN. Por internet solo funcionarán el pulsador y la votación, que es lo normal. ¿Encender?')) return;
      pintaTun({ estado: on ? 'conectando' : 'apagado', instalado: true });
      pintaTun(await api('/api/tunel', { method: 'POST', body: { encender: on, descargar: true } }));
    };
    if ($('#redB')) $('#redB').onclick = async () => {
      await api('/api/red', { method: 'POST', body: { red: !INFO.red } });
      toast(INFO.red ? 'Solo este ordenador' : 'Activando la red local… si Windows pregunta, pulsa «Permitir»');
      setTimeout(() => ir('salidas'), 1200);
    };
    pintaTun();
    pintaSim(); clearInterval(pintaSim.t); pintaSim.t = setInterval(pintaSim, 1000);
    pintaConex();
  };
  function listaAtajos(base) {
    const A = base + '/atajo/', conPin = u => INFO.pin ? u + (u.includes('?') ? '&' : '?') + 'pin=' + encodeURIComponent(INFO.pin) : u, L = [['Comunes'], ['', 'MODO SEGURO (salida limpia al momento) / salir', A + 'seguro/alternar'], ['', 'Presentar (entrada)', A + 'presentar'], ['', 'Deshacer', A + 'deshacer'], ['', 'Rehacer', A + 'rehacer'], ['', 'Escena: concurso', A + 'escena/juego'], ['', 'Escena: solo letrero', A + 'escena/portada'], ['', 'Escena: vacía', A + 'escena/vacia'],
      ['', 'Pantalla completa / dividida', A + 'diseno/alternar'], ['', 'Marcador visible / oculto', A + 'marcador/alternar'], ['', 'Cronómetro iniciar / pausar', A + 'crono/alternar'], ['', 'Cronómetro reiniciar a 30 s', A + 'crono/reiniciar/30'],
      ['', 'Cronómetro visible / oculto', A + 'crono/visible/alternar'], ['', 'Rótulo invitado', A + 'rotulo/invitado/alternar'], ['', 'Rótulo presentadores', A + 'rotulo/presentador/alternar'], ['', 'Guías', A + 'guias/alternar'], ['', 'Ensayo', A + 'ensayo/alternar'], ['', 'Estado (JSON, para mostrar puntos)', A + 'estado'], ['Escaleta'], ['', 'Siguiente concurso', A + 'escaleta/siguiente'], ['', 'Concurso anterior', A + 'escaleta/anterior'], ['', 'Primer concurso', A + 'escaleta/primero']];
    (LIVE.ctx && LIVE.ctx.episodio ? LIVE.ctx.episodio.jugadores || [] : []).forEach((j, i) => L.push(['', `Turno: ${j.nombre}`, A + 'turno/' + i], ['', `+100 a ${j.nombre}`, A + `puntos/${i}/100`], ['', `−100 a ${j.nombre}`, A + `puntos/${i}/-100`]));
    if ((P && P.transiciones || []).length) { L.push(['Transiciones']); P.transiciones.forEach(t => L.push(['', `Lanzar «${t.nombre}»`, A + 'transicion/' + encodeURIComponent(t.id)])); L.push(['', 'Cortar la transición', A + 'transicion/cancelar'], ['', 'Con / sin animaciones', A + 'animar/alternar']); }
    const fin = () => L.map(x => x[2] ? [x[0], x[1], conPin(x[2])] : x);
    const ctx = LIVE.ctx; if (!ctx || !ctx.plantilla) return fin();
    const d = MODS[ctx.plantilla.modulo], items = ctx.episodio.contenido.items || [], est = LIVE.estado;
    L.push([d.nombre]);
    (LIVE.acciones || []).forEach(b => L.push(['', b.label.replace(/[▲▼◀▶✓✗]/g, '').replace(/\(.*\)/, '').trim(), A + 'mod/' + b.id]));
    const tit = it => it.categoria ? it.categoria + ' ' + it.valor : it.titulo || it.texto || it.pregunta || it.frase || it.respuesta || '';
    if (ctx.plantilla.modulo === 'paneles') { const perm = est.mod.perm || items.map((_, i) => i); perm.forEach((i, bp) => { const le = String.fromCharCode(65 + bp); L.push(['', `${le}: iluminar (${tit(items[i])})`, A + 'mod/iluminar?i=' + i], ['', `${le}: revelar`, A + 'mod/revelar?i=' + i]); }); }
    else if (ctx.plantilla.modulo === 'preguntas') ['a', 'b', 'c', 'd'].forEach(k => L.push(['', 'Elegir ' + k.toUpperCase(), A + 'mod/elegir?k=' + k]));
    else (d.porItem || []).forEach(b => items.forEach((it, i) => L.push(['', `${b.label}: ${tit(it) || (it.categoria ? it.categoria + ' ' + it.valor : i + 1)}`, A + `mod/${b.id}?i=${i}`])));
    return fin();
  }
  function pintaConex() {
    const el = $('#sCon'); if (!el) return;
    el.innerHTML = `<p>${CONEX.salidas.length ? CONEX.salidas.map(s => `<span class="bien">●</span> Salida <b>${esc(s.salida || '?')}</b> ${s.ancho ? `(${s.ancho}×${s.alto})` : ''} ${s.ip ? '· ' + esc(s.ip) : ''}`).join('<br>') : '<span class="mal">●</span> Ninguna salida conectada (¿está la entrada en vMix?)'}</p><p class="ayuda">Paneles de control abiertos: ${CONEX.controles}</p>`;
  }

  /* ================= AYUDA ================= */
  const ATAJOS = {
    interfaz: [['Ctrl + K', 'Buscar y ejecutar cualquier acción'], ['Ctrl + L', 'Bloquear / desbloquear los controles del directo'], ['Alt + 1 … 9', 'Ir a cada página'], ['Esc', 'Cerrar la ventana abierta']],
    comunes: [['Ctrl + Z', 'Deshacer la última acción'], ['Av Pág / Re Pág', 'Siguiente / anterior concurso de la escaleta'], ['?', 'Ver los atajos']],
    paneles: [['A … H', 'Iluminar la casilla con esa letra'], ['Intro', 'Revelar la casilla iluminada'], ['Retroceso', 'Tapar la casilla iluminada']],
    letras: [['A … Z, Ñ', 'Pedir esa letra']],
    masomenos: [['↑ / ↓', 'El concursante dice más / menos'], ['Intro', 'Revelar la cifra'], ['→', 'Siguiente pareja']],
    revelado: [['Espacio', 'Descubrir una parte'], ['Intro', 'Resolver'], ['← / →', 'Imagen anterior / siguiente']],
    tablero: [['Intro', 'Mostrar respuesta / volver al tablero']],
    respuestas: [['1 … 8', 'Destapar esa respuesta'], ['X', 'Fallo (sale la X grande)'], ['Intro', 'Mostrar la pregunta']],
    rosco: [['Intro', 'Acierto'], ['F o Supr', 'Fallo'], ['P', 'Pasapalabra'], ['Espacio', 'Empezar o seguir el tiempo']],
    ordena: [['A … H', 'Colocar la tarjeta con esa letra'], ['Retroceso', 'Quitar la última'], ['Intro', 'Comprobar'], ['S', 'Enseñar la solución']],
    escalera: [['A … D', 'Elegir respuesta'], ['Intro', 'Mostrar / revelar / subir'], ['5', 'Comodín 50 %'], ['P', 'Comodín del público'], ['L', 'Comodín de la llamada']],
    ahorcado: [['A … Z, Ñ', 'Pedir esa letra'], ['Intro', 'Resuelve']],
    duelo: [['Espacio', 'Empezar / pausa'], ['Intro', 'Acierto (cambia el reloj)'], ['P', 'Pasa']]
  };
  const tablaAtajos = mods => '<table class="t">' + mods.flatMap(k => (ATAJOS[k] || []).map(([t, d]) => `<tr><td style="width:160px"><kbd>${esc(t)}</kbd></td><td>${esc(d)}</td><td class="ayuda">${k === 'comunes' || k === 'interfaz' ? 'Siempre' : esc((MODS[k] || {}).nombre || '')}</td></tr>`)).join('') + '</table>';
  // Resultados: lo que ha pasado en el directo, los puntos de cada concurso y exportar (CSV para Excel, informe imprimible en PDF)
  PAGINAS.resultados = async m => {
    m.innerHTML = '<h1>Resultados</h1><p class="sub">Cargando…</p>';
    const r = await api('/api/registro?n=600'), res = Object.entries(r.resultados || {}).sort((a, b) => b[1].t - a[1].t), ev = (r.eventos || []).slice().reverse();
    const hora = t => new Date(t).toLocaleTimeString('es-ES', { hour12: false }), filtro = PAGINAS.resultados.f || '';
    m.innerHTML = `<h1>Resultados</h1><p class="sub">Todo lo que pasa en el directo queda apuntado: aciertos, fallos, puntos, pulsadores, comodines… Sirve para repasar el programa, resolver dudas («¿quién pulsó antes?») y mandar los resultados.</p>
      <div class="botonera" style="margin-bottom:14px"><a class="btn rosa" href="/informe" target="_blank">${I('lista')} Informe para imprimir o PDF</a><a class="btn" href="/api/exportar/resultados.csv">Resultados (CSV para Excel)</a><a class="btn" href="/api/exportar/registro.csv">Todo el registro (CSV)</a>${INFO.local ? '<button id="reBorrar">Vaciar el registro</button>' : ''}</div>
      <div class="dgrid"><div><div class="tarj"><h2 style="margin-top:0">Puntos de cada concurso</h2>${res.length ? res.map(([, x]) => `<div style="margin-bottom:10px"><b>${esc(x.episodio)}</b> <span class="ayuda">· ${hora(x.t)}</span>${x.jugadores.slice().sort((a, b) => b.puntos - a.puntos).map((j, k) => `<div class="fila"><span class="ayuda" style="width:18px">${k + 1}</span><span style="width:10px;height:10px;border-radius:50%;background:${esc(j.color || '#888')}"></span><span class="crece">${esc(j.nombre)}</span><b>${esc(String(j.puntos))}</b></div>`).join('')}</div>`).join('') : '<p class="ayuda">Todavía no se ha jugado ningún concurso.</p>'}</div></div>
      <div><div class="tarj"><h2 style="margin-top:0">Lo que pasó <span class="ayuda" style="font-weight:400">(${r.total || 0})</span></h2><input id="reF" placeholder="Filtrar por jugador, concurso o evento…" value="${esc(filtro)}" style="width:100%;margin-bottom:8px">
        <table class="t" id="reT">${ev.map(x => `<tr data-q="${esc((x.episodio + ' ' + x.que + ' ' + x.jugador).toLowerCase())}" style="${x.ensayo ? 'opacity:.5' : ''}"><td class="ayuda" style="width:70px">${hora(x.t)}</td><td>${esc(x.que)}${x.ensayo ? ' <span class="tag">ensayo</span>' : ''}<div class="ayuda">${esc(x.episodio)}</div></td><td>${esc(x.jugador || '')}</td><td style="text-align:right">${x.delta !== undefined && x.delta !== null ? `<b style="color:${x.delta > 0 ? 'var(--ok)' : 'var(--pgm)'}">${x.delta > 0 ? '+' : ''}${esc(String(x.delta))}</b>` : ''}</td></tr>`).join('') || '<tr><td class="ayuda">Nada todavía.</td></tr>'}</table></div></div></div>`;
    const filtrar = () => { const q = $('#reF', m).value.trim().toLowerCase(); PAGINAS.resultados.f = q; $$('#reT tr[data-q]', m).forEach(tr => tr.style.display = !q || tr.dataset.q.includes(q) ? '' : 'none'); };
    $('#reF', m).oninput = filtrar; filtrar();
    if ($('#reBorrar', m)) $('#reBorrar', m).onclick = async () => { if (!confirm('¿Vaciar el registro y los resultados guardados? No se puede deshacer (exporta antes si los quieres).')) return; await api('/api/registro', { method: 'DELETE' }); ir('resultados'); };
  };
  PAGINAS.ayuda = m => {
    m.innerHTML = `<h1>Ayuda</h1><p class="sub">PlatóLive ${esc(INFO.version || '')}. Guía rápida; el manual completo en PDF va junto al programa.</p>
      <div class="col2"><div>
        <div class="tarj"><h2 style="margin-top:0">Antes del programa</h2><ol class="check">
          <li><b>Plantillas:</b> el tipo de concurso, sus reglas, sonidos y aspecto. Prueba a la derecha sin tocar el directo.</li>
          <li><b>Contenido:</b> las fotos, preguntas o frases de cada episodio. Suelta varias fotos de golpe.</li>
          <li><b>Tema:</b> colores, letras, fondo y efectos de todo el programa.</li>
          <li><b>Salidas y mezclador:</b> elige vMix u OBS. En vMix, copia la dirección y añádela como <i>Web Browser</i> 1920×1080; en OBS, pulsa «Añadir a la escena». Pulsa «Probar» para ver si vMix responde.</li>
          <li><b>Directo → Escaleta:</b> pon los concursos de la emisión en orden.</li>
          <li><b>Ensayo:</b> en Directo activa «Ensayo» para practicar sin mandar órdenes al mezclador.</li></ol></div>
        <div class="tarj"><h2 style="margin-top:0">Durante el programa</h2><ol class="check">
          <li>Deja abierta la ventana negra del programa.</li>
          <li>Carga el episodio (o «Siguiente» en la escaleta) y pulsa <b>Presentar</b> para la entrada animada.</li>
          <li>Cualquier error se arregla con <b>Deshacer</b> (Ctrl + Z).</li>
          <li>Si el ordenador o el programa se cierran, al volver a cargar el episodio sigue donde estaba.</li>
          <li>Desde una tablet: <code>http://IP:8770/control</code>. Desde un Stream Deck o un mando MIDI: «Salidas y mezclador».</li></ol></div>
        <div class="tarj"><h2 style="margin-top:0">Si algo falla</h2><ul class="check">
          <li><b>vMix no muestra nada:</b> mira en «Salidas y mezclador → Conectados ahora». Si no sale, revisa la dirección y la IP, y que la ventana negra siga abierta. En vMix, clic derecho en la entrada → <i>Reload</i>.</li>
          <li><b>No se oye:</b> la entrada Web Browser de vMix tiene su propio canal de audio; súbelo en el mezclador.</li>
          <li><b>En OBS no se ve o no se oye:</b> en «Salidas y mezclador → OBS Studio» pulsa «Añadir a la escena»: crea la fuente bien configurada. Si la pusiste a mano, revisa que sea de 1920×1080, que esté la primera de la lista de fuentes y que tenga marcado «Controlar el audio mediante OBS»; luego sube su canal en el mezclador de audio.</li>
          <li><b>Va a tirones:</b> Tema → «Modo ligero» y, si hace falta, quita polvo y focos.</li>
          <li><b>He borrado algo:</b> Inicio → «Copias automáticas» → Restaurar.</li>
          <li><b>El programa no arranca porque el puerto está ocupado:</b> ya está abierto en otra ventana; se abre el navegador solo.</li>
          <li>El registro de errores está en <code>${esc(INFO.datos || 'Proyectos')}/registro.log</code>.</li></ul></div>
      </div><div>
        <div class="tarj"><h2 style="margin-top:0">Atajos de teclado (pestaña Directo)</h2>${tablaAtajos(Object.keys(ATAJOS))}</div>
        <div class="tarj"><h2 style="margin-top:0">Los concursos</h2>${Object.values(MODS).map(d => `<h3>${esc(d.nombre)} <small class="ayuda">· ${esc(d.como || '')}</small></h3><p class="ayuda" style="margin:0 0 6px">${esc(d.descripcion)}</p>`).join('')}</div>
      </div></div>`;
  };
  function verAtajos() { const mod = LIVE.ctx && LIVE.ctx.plantilla ? LIVE.ctx.plantilla.modulo : null; modal('Atajos de teclado', tablaAtajos(['interfaz', 'comunes'].concat(mod && ATAJOS[mod] ? [mod] : Object.keys(ATAJOS).filter(k => k !== 'comunes' && k !== 'interfaz')))); }
  addEventListener('keydown', ev => { if (ev.key !== '?' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; verAtajos(); });

  /* ================= DIRECTO ================= */
  async function cargarDirecto(id) {
    const r = await api('/api/directo/cargar', { method: 'POST', body: { episodio: id } });
    INFO.directo = id; toast(r.recuperada ? 'Recuperada la partida donde se quedó' : 'Episodio cargado en directo');
  }
  const enviarVivo = a => { if (!LIVE_CON.enviar({ t: 'accion', a })) toast('Sin conexión con el programa', true); };
  window.__enviarVivo = enviarVivo;

  /* botones del módulo (sirve para directo y para la prueba) */
  // Teclas de cada acción, para enseñarlas en el propio botón (como en los mezcladores)
  const TECLAS_MOD = { masomenos: { mas: '↑', menos: '↓', revelar: 'Intro', siguiente: '→' }, revelado: { descubrir: 'Espacio', resolver: 'Intro', siguiente: '→', anterior: '←' },
    respuestas: { fallo: 'X', mostrarPregunta: 'Intro' }, rosco: { acierto: 'Intro', fallo: 'F', pasa: 'P', empezar: 'Espacio' },
    pistas: { pista: 'Espacio', acierto: 'Intro', fallo: 'F', siguiente: '→', anterior: '←' }, vf: { verdadero: 'V', falso: 'F', pasar: 'P' }, cifra: { revelar: 'Intro', siguiente: '→' }, parejas: { tapar: 'Espacio' },
    ordena: { quitar: '⌫', comprobar: 'Intro', solucion: 'S' }, escalera: { c50: '5', publico: 'P', llamada: 'L' }, ahorcado: { resolver: 'Intro' }, duelo: { acierto: 'Intro', pasar: 'P' } };
  function controlesModulo(cont, st, enviar, compacto) {
    const ctx = st.ctx, e = st.estado;
    if (!ctx || !ctx.plantilla || !e) { cont.innerHTML = '<p class="ayuda">Sin partida.</p>'; return; }
    const mod = ctx.plantilla.modulo, d = ctx.modulo, items = ctx.episodio.contenido.items || [], m = e.mod;
    const accion = (a, args) => enviar({ m: 'mod', a, args: args || {} });
    const kb = compacto ? {} : (TECLAS_MOD[mod] || (window.PL_TECLAS || {})[mod] || {});
    let html = `<div class="botonera" style="margin-bottom:10px">${(st.acciones || []).map(b => `<button class="${b.estilo || ''}" data-acc="${b.id}" ${b.activo === false ? 'disabled' : ''}>${esc(b.label)}${kb[b.id] ? ` <span class="kb">${esc(kb[b.id])}</span>` : ''}</button>`).join('')}<button data-acc="reiniciar">↺ Reiniciar</button></div>`;
    if (mod === 'paneles') {
      const BP = []; (m.perm || items.map((_, i) => i)).forEach((ci, bp) => BP[ci] = bp);
      const orden = items.map((_, i) => i).sort((a, b) => BP[a] - BP[b]);
      html += `<div class="items">${orden.map(i => { const it = items[i]; return `<div class="itc e${m.e[i]}"><div class="tt"><b>${String.fromCharCode(65 + BP[i])}</b><span title="${esc(it.titulo)}">${esc(it.titulo || '')}</span></div><div class="ayuda" style="margin:-4px 0 6px">Es la ${i + 1}.ª ${it.fecha ? '· ' + esc(it.fecha) : ''}</div><div class="botonera">${d.porItem.map(b => `<button class="peq ${b.estilo || ''}" data-it="${b.id}" data-i="${i}" ${(b.id === 'revelar' && m.e[i] === 2) || (b.id === 'tapar' && m.e[i] === 0) || (b.id === 'iluminar' && m.e[i] !== 0) ? 'disabled' : ''}>${esc(b.label)}</button>`).join('')}</div></div>`; }).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajos: <kbd>A</kbd>…<kbd>H</kbd> ilumina la casilla por su letra · <kbd>Intro</kbd> revela la iluminada · <kbd>Retroceso</kbd> la tapa · <kbd>Ctrl+Z</kbd> deshacer</p>';
    } else if (mod === 'ruleta') {
      html += `<div class="items">${items.map((it, i) => `<div class="itc ${m.resultado === i ? 'e2' : ''}"><div class="tt"><i style="width:12px;height:12px;border-radius:3px;background:${esc(it.color || '#888')}"></i><span>${esc(it.texto)}</span></div><div class="botonera"><button class="peq oro" data-it="girarA" data-i="${i}" ${m.giro ? 'disabled' : ''}>Girar aquí</button></div></div>`).join('')}</div>`;
      html += `<p class="ayuda">«Girar aquí» hace que la ruleta caiga en ese gajo (para un resultado decidido). Resultado: <b>${m.resultado !== null && items[m.resultado] ? esc(items[m.resultado].texto) : '—'}</b></p>`;
    } else if (mod === 'preguntas') {
      const q = items[m.idx] || {};
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px"><div class="ayuda">Pregunta ${m.idx + 1} de ${items.length} · fase: <b>${esc(m.fase)}</b></div><b>${esc(q.pregunta || '')}</b></div><div class="opcs">${['a', 'b', 'c', 'd'].filter(k => (q[k] || '').trim()).map(k => `<button data-elegir="${k}" class="${k === q.correcta ? 'ok' : ''} ${m.elegida === k ? 'on' : ''}" ${(m.quitadas || []).includes(k) || !['opciones', 'elegida'].includes(m.fase) ? 'disabled' : ''}><b>${k.toUpperCase()}</b> ${esc(q[k])}${k === q.correcta ? ' ✓' : ''}</button>`).join('')}</div><p class="ayuda">En verde la correcta (solo la ve realización). Pulsa la que diga el concursante y luego «Revelar correcta».</p>`;
      if (!compacto) html += `<div class="botonera">${items.map((x, i) => `<button class="peq ${i === m.idx ? 'on' : ''}" data-ir="${i}">${i + 1}</button>`).join('')}</div>`;
    } else if (mod === 'letras') {
      const it = items[m.idx] || {}, norm = ch => ch.toUpperCase().replace('Ñ', '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace('\u0001', 'Ñ');
      const en = new Set([...(it.frase || '')].map(norm));
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px"><div class="ayuda">Panel ${m.idx + 1} de ${items.length} · ${esc(it.categoria || '')}</div><b style="letter-spacing:2px">${esc(it.frase || '')}</b></div>
        <div class="teclado">${'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('').map(l => `<button data-l="${l}" class="${m.usadas.includes(l) ? (en.has(l) ? 'si' : 'no') : ''}" ${m.usadas.includes(l) || m.resuelto ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajo: pulsa la letra en el teclado del ordenador.</p>';
    } else if (mod === 'respuestas') {
      const it = items[m.idx] || {}, L = String(it.respuestas || '').split(/\r?\n|;/).map(l => l.trim()).filter(Boolean).slice(0, 8).map(l => { const x = /^(.*?)[\s:=\-–]+(\d+)\s*$/.exec(l); return x ? [x[1].trim(), x[2]] : [l, '']; });
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px"><div class="ayuda">Pregunta ${m.idx + 1} de ${items.length} · ${m.fallos} ✗${m.fallos ? ' <button class="peq" data-acc2="quitarFallo">quitar una ✗</button>' : ''}</div><b>${esc(it.pregunta || '')}</b></div>
        <div class="opcs">${L.map(([t, p], i) => `<button data-it="revelar" data-i="${i}" class="${m.reveladas.includes(i) ? 'ok' : ''}" ${m.reveladas.includes(i) ? 'disabled' : ''}><b>${i + 1}</b> ${esc(t)} <span style="float:right">${esc(p)}</span></button>`).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajos: <kbd>1</kbd>…<kbd>8</kbd> destapar esa respuesta · <kbd>X</kbd> fallo · <kbd>Intro</kbd> mostrar pregunta</p>';
    } else if (mod === 'rosco') {
      const it = items[m.actual] || {}, ok = m.e.filter(x => x === 1).length, mal = m.e.filter(x => x === 2).length;
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px;border-color:var(--oro)"><div class="ayuda">Vuelta ${m.vuelta} · ${ok} ${ok === 1 ? "acierto" : "aciertos"} · ${mal} ${mal === 1 ? "fallo" : "fallos"}${m.terminado ? ' · TERMINADO' : ''}</div><b>${esc((it.tipo === 'contiene' ? 'Contiene la ' : 'Empieza por ') + (it.letra || ''))}:</b> ${esc(it.definicion || '')}<div style="color:var(--ok);margin-top:4px">Respuesta: <b>${esc(it.respuesta || '')}</b></div></div>`;
      const boton = (x, i, v, on) => `<button class="peq ${on ? 'on' : ''}" style="min-width:34px;${v === 1 ? 'background:var(--ok);border-color:var(--ok)' : v === 2 ? 'background:var(--mal);border-color:var(--mal)' : ''}" data-it="ir" data-i="${i}" title="Ir a esta letra">${esc((x.letra || '?').toUpperCase())}</button>`;
      if (m.multi) { // 3.19: varios roscos, uno por concursante; el de turno va remarcado
        const js = ctx.episodio.jugadores || [], M = m.multi, mmss = t => { t = Math.ceil(Math.max(0, Number(t) || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
        html += M.r.map((x, k) => { const E = k === M.turno ? m.e : x.e, ok = E.filter(v => v === 1).length, mal = E.filter(v => v === 2).length, tur = k === M.turno && !m.terminado;
          return `<div class="tarj" style="padding:8px 10px;margin-bottom:6px;${tur ? 'border-color:var(--oro)' : 'opacity:.8'}"><div class="ayuda">${tur ? '▶ ' : ''}<b>${esc((js[k] && js[k].nombre) || 'Rosco ' + (k + 1))}</b> · ${ok} ${ok === 1 ? 'acierto' : 'aciertos'} · ${mal} ${mal === 1 ? 'fallo' : 'fallos'}${k !== M.turno ? ' · le quedan ' + mmss(x.t == null ? (e.crono || {}).total : x.t) : ''}${x.terminado ? ' · TERMINADO' : ''}${m.terminado && (M.ganadores || []).includes(k) ? ' · GANA' : ''}</div>
            <div class="botonera" style="margin:4px 0 0">${items.map((it, i) => E[i] === -1 ? '' : boton(it, i, E[i], tur && i === (k === M.turno ? m.actual : x.actual))).join('')}</div></div>`; }).join('');
      } else html += `<div class="botonera">${items.map((x, i) => boton(x, i, m.e[i], i === m.actual && !m.terminado)).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajos: <kbd>Intro</kbd> acierto · <kbd>Supr</kbd> o <kbd>F</kbd> fallo · <kbd>P</kbd> pasapalabra · <kbd>Espacio</kbd> empezar/seguir. Pulsa una letra de la lista para corregir.</p>';
    } else if (mod === 'tablero') {
      const cats = [], col = {}, r = ctx.reglas;
      items.forEach((it, i) => { const c = (it.categoria || '—').trim(); if (!(c in col)) { col[c] = cats.length; cats.push({ n: c, items: [] }); } cats[col[c]].items.push(i); });
      const ab = items[m.abierta];
      if (ab) html += `<div class="tarj" style="padding:10px;margin-bottom:8px;border-color:var(--oro)"><div class="ayuda">${esc(ab.categoria || '')} · ${esc((r.prefijo || '') + ab.valor + (r.sufijo || ''))} · ${m.fase === 'pregunta' ? 'pregunta en pantalla' : 'respuesta en pantalla'}${m.resultado ? ' · ' + (m.resultado === 'ok' ? '✓ acierto' : '✗ fallo') : ''}</div><b>${esc(ab.pregunta || '')}</b><div style="color:var(--ok);margin-top:4px">Respuesta: <b>${esc(ab.respuesta || '')}</b></div></div>`;
      html += `<div style="display:grid;grid-template-columns:repeat(${cats.length},1fr);gap:6px">${cats.map(c => `<div><div class="ayuda" style="text-align:center;font-weight:700;margin-bottom:4px">${esc(c.n)}</div>${c.items.map(i => { const u = m.usadas.includes(i); return `<button style="width:100%;margin-bottom:5px" class="${m.abierta === i ? 'oro' : u ? '' : 'rosa'}" ${u ? `data-dev="${i}" title="Usada: clic para volver a ponerla"` : `data-it="abrir" data-i="${i}"`} ${m.fase !== 'tablero' && m.abierta !== i ? 'disabled' : ''}>${u ? '<s>' : ''}${esc((r.prefijo || '') + items[i].valor + (r.sufijo || ''))}${u ? '</s>' : ''}</button>`; }).join('')}</div>`).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Abre una casilla, pon la pregunta, y marca <kbd>✓ Acierto</kbd> o <kbd>✗ Fallo</kbd>: suma o resta al jugador con turno. Las casillas usadas se pueden devolver con un clic.</p>';
    } else if (mod === 'masomenos') {
      const a = items[m.idx - 1] || {}, b = items[m.idx] || {}, va = Number(a.valor) || 0, vb = Number(b.valor) || 0, sol = vb === va ? 'cualquiera' : vb > va ? 'MÁS' : 'MENOS';
      html += `<div class="tarj" style="padding:10px"><div class="ayuda">Pareja ${m.idx} de ${items.length - 1} · racha ${m.racha} (mejor ${m.mejor})</div><div>${esc(a.texto || '')}: <b>${esc(String(a.valor))} ${esc(a.unidad || '')}</b></div><div>${esc(b.texto || '')}: <b>${esc(String(b.valor))} ${esc(b.unidad || '')}</b></div><div style="color:var(--ok);margin-top:4px">Respuesta correcta: <b>${sol}</b>${m.apuesta ? ` · ha dicho <b>${m.apuesta === 'mas' ? 'MÁS' : 'MENOS'}</b>` : ''}</div></div>`;
      if (!compacto) html += '<p class="atajos">Atajos: <kbd>↑</kbd> más · <kbd>↓</kbd> menos · <kbd>Intro</kbd> revelar · <kbd>→</kbd> siguiente</p>';
    } else if (mod === 'revelado') {
      const it = items[m.idx] || {}, u = (ctx.recursos[it.imagen] || {}).url;
      html += `<div class="tarj fila" style="padding:10px">${u ? `<img src="${esc(u)}" style="width:120px;height:70px;object-fit:cover;border-radius:6px">` : ''}<div><div class="ayuda">Imagen ${m.idx + 1} de ${items.length} · paso ${m.paso}</div><div style="color:var(--ok)">Respuesta: <b>${esc(it.respuesta || '')}</b></div></div></div>`;
      if (!compacto) html += '<p class="atajos">Atajos: <kbd>Espacio</kbd> descubrir · <kbd>Intro</kbd> resolver · <kbd>→</kbd> siguiente</p>';
    } else if (mod === 'pistas') {
      const it = items[m.idx] || {}, L = ['pista1', 'pista2', 'pista3', 'pista4', 'pista5'].map(k => String(it[k] || '').trim()).filter(Boolean);
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px;border-color:var(--oro)"><div class="ayuda">${m.idx + 1} de ${items.length}${it.categoria ? ' · ' + esc(it.categoria) : ''} · ${m.fase === 'jugando' ? 'en juego' : m.fase === 'acertado' ? 'ACERTADO' : 'respuesta enseñada'}</div><b>${esc(it.respuesta || '')}</b>
        <ol style="margin:6px 0 0;padding-left:20px">${L.map((t, k) => `<li style="${k < m.vistas || m.fase !== 'jugando' ? '' : 'opacity:.45'}">${esc(t)}</li>`).join('')}</ol></div>`;
      if (!compacto) html += `<div class="botonera">${items.map((x, i) => `<button class="peq ${i === m.idx ? 'on' : ''}" data-ir="${i}" title="${esc(x.respuesta || '')}">${i + 1}</button>`).join('')}</div><p class="atajos">Atajos: <kbd>Espacio</kbd> otra pista · <kbd>Intro</kbd> acierto · <kbd>F</kbd> fallo · <kbd>→</kbd> siguiente</p>`;
    } else if (mod === 'cifra') {
      const it = items[m.idx] || {}, js = ctx.episodio.jugadores || [];
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px;border-color:var(--oro)"><div class="ayuda">${m.idx + 1} de ${items.length} · cifra real (solo la ves tú): <b>${esc(String(it.valor ?? ''))} ${esc(it.unidad || '')}</b>${m.fase === 'revelado' ? ' · REVELADA' : ''}</div><b>${esc(it.texto || '')}</b></div>
        ${js.length ? `<div class="items">${js.map((j, k) => `<div class="itc ${m.ganadores.includes(k) ? 'e2' : ''}"><div class="tt"><i style="width:12px;height:12px;border-radius:50%;background:${esc(j.color || '#888')}"></i><span>${esc(j.nombre || '')}</span></div><div class="fila"><input class="crece" data-cifj="${k}" inputmode="decimal" placeholder="Su cifra" value="${m.apuestas[k] !== undefined ? esc(String(m.apuestas[k])) : ''}" ${m.fase !== 'apostando' ? 'disabled' : ''} style="min-width:0"><button class="peq oro" data-cifok="${k}" ${m.fase !== 'apostando' ? 'disabled' : ''}>Fijar</button></div></div>`).join('')}</div>` : '<p class="ayuda">Este episodio no tiene jugadores: añádelos en Concursos.</p>'}`;
      if (!compacto) html += '<p class="atajos">Escribe la cifra de cada uno y pulsa <kbd>Intro</kbd> o «Fijar»: sale en pantalla al momento. Luego «Revelar cifra».</p>';
    } else if (mod === 'vf') {
      const it = items[m.idx] || {}, ok = m.res.filter(x => x === 1).length, mal = m.res.filter(x => x === 2).length;
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px;border-color:var(--oro)"><div class="ayuda">${m.fin ? 'TERMINADA' : `${m.idx + 1} de ${items.length}`} · ${ok} aciertos · ${mal} fallos · respuesta: <b>${it.correcta === 'f' ? 'FALSO' : 'VERDADERO'}</b></div><b>${esc(it.afirmacion || '')}</b></div>
        <div class="botonera">${items.map((x, i) => `<button class="peq ${i === m.idx && !m.fin ? 'on' : ''}" style="min-width:34px;${m.res[i] === 1 ? 'background:var(--ok);border-color:var(--ok)' : m.res[i] === 2 ? 'background:var(--mal);border-color:var(--mal)' : ''}" data-it="ir" data-i="${i}" title="${esc(x.afirmacion || '')}">${i + 1}</button>`).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajos: <kbd>V</kbd> verdadero · <kbd>F</kbd> falso · <kbd>P</kbd> pasa. Pulsa un número para volver a esa afirmación.</p>';
    } else if (mod === 'ordena') {
      const R = [], pos = {}; items.forEach((it, i) => { const g = String(it.ronda || '').trim(); if (!(g in pos)) { pos[g] = R.length; R.push([]); } if (R[pos[g]].length < 8) R[pos[g]].push(i); });
      const g = R[m.r] || [];
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px;border-color:var(--oro)"><div class="ayuda">${R.length > 1 ? `Ronda ${m.r + 1} de ${R.length} · ` : ''}${m.fase === 'ordenando' ? `colocadas ${m.prop.length} de ${g.length}` : m.fase === 'comprobado' ? `comprobado: ${m.res.filter(x => x === 1).length} de ${g.length} bien` : 'solución en pantalla'}</div>
        <div class="ayuda" style="margin-top:4px">Orden correcto: ${g.map((i, p) => `<b>${p + 1}.</b> ${esc(items[i].texto || '')} <span style="opacity:.7">(${esc(items[i].dato || '')})</span>`).join(' · ')}</div></div>
        <div class="ayuda" style="margin-bottom:4px">Pulsa las tarjetas en el orden que diga el concursante (otra vez para quitarla):</div>
        <div class="opcs">${(m.baraja[m.r] || []).map((i, k) => { const p = m.prop.indexOf(i); return `<button data-it="colocar" data-i="${i}" class="${p >= 0 ? 'on' : ''}" ${m.fase !== 'ordenando' ? 'disabled' : ''}><b>${p >= 0 ? p + 1 : String.fromCharCode(65 + k)}</b> ${esc(items[i].texto || '')}</button>`; }).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajos: <kbd>A</kbd>…<kbd>H</kbd> colocar la tarjeta con esa letra · <kbd>Retroceso</kbd> quitar la última · <kbd>Intro</kbd> comprobar · <kbd>S</kbd> solución</p>';
    } else if (mod === 'escalera') {
      const r = ctx.reglas, P = String(r.premios || '').split(/[,;\n]/).map(x => Number(String(x).replace(/[^\d.-]/g, ''))).filter(x => isFinite(x) && String(x) !== ''), n = Math.min(items.length, P.length || items.length), q = items[m.nivel] || {};
      const fmt = v => (r.prefijo || '') + Number(v || 0).toLocaleString('es-ES') + (r.sufijo || '');
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px;border-color:var(--oro)"><div class="ayuda">Escalón ${m.nivel + 1} de ${n} · por ${esc(fmt(P[m.nivel]))}${m.fin ? ` · <b>${m.fin === 'gana' ? 'ESCALERA COMPLETA' : m.fin === 'planta' ? 'SE HA PLANTADO' : 'HA FALLADO'}: ${esc(fmt(m.ganado))}</b> <button class="peq" data-acc2="deshacerFin">volver atrás</button>` : ''}</div><b>${esc(q.pregunta || '')}</b></div>
        <div class="opcs">${['a', 'b', 'c', 'd'].filter(k => (q[k] || '').trim()).map(k => `<button data-elegir="${k}" class="${k === q.correcta ? 'ok' : ''} ${m.elegida === k ? 'on' : ''}" ${m.quitadas.includes(k) || !['pregunta', 'elegida'].includes(m.fase) || m.fin ? 'disabled' : ''}><b>${k.toUpperCase()}</b> ${esc(q[k])}${k === q.correcta ? ' ✓' : ''}</button>`).join('')}</div>
        <p class="ayuda">En verde la correcta (solo la ve realización). Comodines usados: ${m.usados.length ? m.usados.map(k => `${{ c50: '50 %', publico: 'público', llamada: 'llamada' }[k]} <button class="peq" data-devc="${k}" title="Devolver el comodín">↺</button>`).join(' ') : 'ninguno'}</p>`;
      if (!compacto) html += `<div class="botonera">${Array.from({ length: n }, (_, i) => `<button class="peq ${i === m.nivel ? 'on' : ''}" data-it="ir" data-i="${i}" title="${esc((items[i] || {}).pregunta || '')}">${i + 1}</button>`).join('')}</div><p class="atajos">Atajos: <kbd>A</kbd>…<kbd>D</kbd> elegir · <kbd>Intro</kbd> mostrar / revelar / subir · <kbd>5</kbd> 50 % · <kbd>P</kbd> público · <kbd>L</kbd> llamada</p>`;
    } else if (mod === 'ahorcado') {
      const it = items[m.idx] || {}, norm = ch => ch.toUpperCase().replace('Ñ', '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace('\u0001', 'Ñ');
      const en = new Set([...(it.palabra || '')].map(norm)), max = Math.max(1, Math.min(12, Number(ctx.reglas.fallos) || 7));
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px"><div class="ayuda">Palabra ${m.idx + 1} de ${items.length}${it.categoria ? ' · ' + esc(it.categoria) : ''} · fallos ${m.fallos} de ${max}${m.fallos ? ' <button class="peq" data-acc2="quitarFallo">quitar un fallo</button>' : ''}${m.fase !== 'jugando' ? ` · <b>${m.fase === 'resuelto' ? 'RESUELTA' : 'PERDIDA'}</b>` : ''}</div><b style="letter-spacing:2px">${esc(it.palabra || '')}</b></div>
        <div class="teclado">${'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('').map(l => `<button data-l="${l}" class="${m.usadas.includes(l) ? (en.has(l) ? 'si' : 'no') : ''}" ${m.usadas.includes(l) || m.fase !== 'jugando' ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajo: pulsa la letra en el teclado del ordenador · <kbd>Intro</kbd> resuelve.</p>';
    } else if (mod === 'duelo') {
      const it = items[m.idx] || {}, js = ctx.episodio.jugadores || [], nom = k => esc((js[m.js[k]] || {}).nombre || '?');
      html += `<div class="tarj" style="padding:10px;margin-bottom:8px;border-color:var(--oro)"><div class="ayuda">${m.perdedor >= 0 ? `<b>GANA ${nom(1 - m.perdedor)}</b>` : m.corriendo ? `Responde <b>${nom(m.turno)}</b>` : m.empezado ? 'En pausa' : `Empieza <b>${nom(m.turno)}</b>`} · pregunta ${m.idx + 1} de ${items.length}</div><b>${esc(it.pregunta || '')}</b><div style="color:var(--ok);margin-top:4px">Respuesta: <b>${esc(it.respuesta || '')}</b></div></div>`;
      if (!m.empezado && js.length > 2) html += `<div class="fila" style="margin-bottom:8px"><span class="ayuda">Se enfrentan:</span>${[0, 1].map(k => `<select data-dupar="${k}">${js.map((j, i) => `<option value="${i}" ${m.js[k] === i ? 'selected' : ''}>${esc(j.nombre || '')}</option>`).join('')}</select>`).join('<span>contra</span>')}</div>`;
      if (!m.corriendo) html += `<div class="fila" style="margin-bottom:8px"><span class="ayuda">Corregir tiempos:</span>${[0, 1].map(k => `${nom(k)} <input data-duseg="${k}" type="number" min="0" step="0.5" value="${m.t[k]}" style="width:80px">`).join(' ')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajos: <kbd>Espacio</kbd> empezar / pausa · <kbd>Intro</kbd> acierto · <kbd>P</kbd> pasa</p>';
    } else if (mod === 'parejas') {
      const n = Math.min(12, items.length), cols = 2 * n <= 16 ? 4 : 2 * n <= 20 ? 5 : 6, cara = k => { const x = items[Math.floor(k / 2)] || {}; return k % 2 ? (String(x.b || '').trim() || x.a) : x.a; };
      html += `<div class="ayuda" style="margin-bottom:6px">${m.hechas.length} de ${n} parejas · ${m.intentos} intentos${m.fin ? ' · COMPLETADO' : ''}. Pulsa una carta para levantarla (tú ves lo que hay debajo).</div>
        <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px">${(m.orden || []).map((k, p) => { const hecha = m.hechas.includes(Math.floor(k / 2)), ab = m.abiertas.includes(p);
          return `<button data-it="voltear" data-i="${p}" ${hecha || m.fin ? 'disabled' : ''} style="min-height:52px;${hecha ? 'background:var(--ok);border-color:var(--ok);color:#fff' : ab ? 'border-color:var(--amb);box-shadow:0 0 0 2px var(--amb)' : ''}"><b style="opacity:.6">${p + 1}</b> ${esc(cara(k) || '')}</button>`; }).join('')}</div>`;
      if (!compacto) html += '<p class="atajos">Atajo: <kbd>Espacio</kbd> tapa las dos cartas levantadas.</p>';
    }
    const X = (window.PL_CTL || {})[mod]; if (X) html += X.html({ m, e, items, ctx, js: ctx.episodio.jugadores || [], compacto, esc });
    cont.innerHTML = html;
    if (X && X.bind) X.bind(cont, accion, { m, e, items, ctx, $, $$ });
    $$('[data-acc]', cont).forEach(b => b.onclick = () => b.dataset.acc === 'reiniciar' ? (compacto ? enviar({ m: 'reiniciar' }) : confirmar('¿Reiniciar el concurso? Se tapa todo (se puede deshacer).', 'Reiniciar').then(ok => ok && enviar({ m: 'reiniciar' }))) : accion(b.dataset.acc));
    $$('[data-it]', cont).forEach(b => b.onclick = () => accion(b.dataset.it, { i: Number(b.dataset.i) }));
    $$('[data-elegir]', cont).forEach(b => b.onclick = () => accion('elegir', { k: b.dataset.elegir }));
    $$('[data-ir]', cont).forEach(b => b.onclick = () => accion('ir', { i: Number(b.dataset.ir) }));
    $$('[data-l]', cont).forEach(b => b.onclick = () => accion('letra', { l: b.dataset.l }));
    $$('[data-acc2]', cont).forEach(b => b.onclick = () => accion(b.dataset.acc2));
    $$('[data-dev]', cont).forEach(b => b.onclick = () => accion('devolver', { i: Number(b.dataset.dev) }));
    $$('[data-devc]', cont).forEach(b => b.onclick = () => accion('devolverComodin', { k: b.dataset.devc }));
    $$('[data-dupar]', cont).forEach(sl => sl.onchange = () => { const v = $$('[data-dupar]', cont).map(x => Number(x.value)); accion('pareja', { a: v[0], b: v[1] }); });
    $$('[data-duseg]', cont).forEach(i => i.onchange = () => accion('segundos', { k: Number(i.dataset.duseg), v: Number(i.value) }));
    const fijar = k => { const i = $(`[data-cifj="${k}"]`, cont); if (i && i.value.trim() !== '') { accion('apuesta', { j: k, v: i.value }); i.blur(); } };
    $$('[data-cifok]', cont).forEach(b => b.onclick = () => fijar(Number(b.dataset.cifok)));
    $$('[data-cifj]', cont).forEach(i => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); fijar(Number(i.dataset.cifj)); const sig = $(`[data-cifj="${Number(i.dataset.cifj) + 1}"]`, cont); if (sig) sig.focus(); } });
  }

  // Paneles del directo: cada operador elige cuáles ve, en qué columna y cuáles plegados (se guarda en este equipo)
  const PANELES = [
    { k: 'mod', t: 'Concurso', col: 0, html: '<div class="tarj"><h2 id="dModT">Concurso</h2><div id="dMod"></div></div>' },
    { k: 'pul', t: 'Pulsadores', col: 0, html: '<div class="tarj" id="dPul"></div>' },
    { k: 'vot', t: 'Votación del público', col: 0, html: '<div class="tarj" id="dVot"></div>' },
    { k: 'esc', t: 'Escaleta del programa', col: 0, html: '<div class="tarj" id="dEscEd"></div>' },
    { k: 'cha', t: 'Chat en directo', col: 0, html: '<div class="tarj" id="dChat"></div>' },
    { k: 'jue', t: 'Juegos del chat', col: 0, html: '<div class="tarj" id="dJue"></div>' },
    { k: 'obs', t: 'OBS', col: 0, html: '<div class="tarj" id="dObs"></div>' },
    { k: 'mon', t: 'Salida', col: 1, html: '<div class="tarj"><h2>Salida</h2><div class="monitor"><span class="rot">SALIDA</span><div class="prev"><iframe src="/salida/principal?preview=1&mute=1"></iframe></div></div><p class="ayuda" style="margin:6px 0 0">Copia de la salida (sin sonido). Lo que se ve aquí es lo que sale en vMix.</p></div>' },
    { k: 'com', t: 'Escena, marcador y cronómetro', col: 1, html: '<div class="tarj" id="dCom"></div>' },
    { k: 'gra', t: 'Clasificación y piezas', col: 1, html: '<div class="tarj" id="dGra"></div>' },
    { k: 'son', t: 'Música y efectos', col: 1, html: '<div class="tarj" id="dSon"></div>' },
    { k: 'tra', t: 'Transiciones', col: 1, html: '<div class="tarj" id="dTra"></div>' },
    { k: 'chk', t: 'Comprobaciones', col: 1, html: '<div class="tarj"><h2>Comprobaciones</h2><ul class="check ayuda" id="dChk"></ul></div>' }
  ];
  PAGINAS.directo = m => {
    FIRMAS = {};
    const D = PREFS.directo, vis = PANELES.filter(x => !D.ocultos.includes(x.k)), una = Number(D.columnas) === 1;
    const caja = x => `<section class="panel ${D.plegados.includes(x.k) ? 'plegado' : ''}" data-panel="${x.k}"><div class="pctl"><button class="pbtn pl" data-pl="${x.k}" title="Plegar / desplegar">${I('plegar')}</button><button class="pbtn" data-oc="${x.k}" title="Ocultar este panel (se recupera en «Vista»)">${I('ocultar')}</button></div>${x.html}</section>`;
    const col = c => vis.filter(x => una || (D.intercambiar ? 1 - x.col : x.col) === c).map(caja).join('');
    m.innerHTML = `<div id="dAvisoRed"></div><div class="vivo-cab" id="vCab"></div><div id="dEsc"></div><div class="dgrid ${una ? 'una' : ''} ${D.grande ? 'grande' : ''}"><div>${col(0)}</div>${una ? '' : `<div>${col(1)}</div>`}</div>`;
    $$('[data-pl]', m).forEach(b => b.onclick = () => { const k = b.dataset.pl, i = D.plegados.indexOf(k); if (i >= 0) D.plegados.splice(i, 1); else D.plegados.push(k); guardarPrefs(); b.closest('.panel').classList.toggle('plegado'); });
    $$('[data-oc]', m).forEach(b => b.onclick = () => { D.ocultos.push(b.dataset.oc); guardarPrefs(); ir('directo'); toast('Panel oculto: recupéralo en «Vista»'); });
    pintaDirecto(); pintaBarra(); avisoRed();
  };
  /* 3.16.1 · Con la red local abierta y sin PIN, cualquier móvil de la wifi (concursantes, público) puede abrir el
     control. Se avisa de forma fija en el Directo hasta que se ponga un PIN. */
  async function avisoRed() {
    try { INFO = await api('/api/info'); } catch (e) { return; }
    const c = $('#dAvisoRed'); if (!c) return;
    c.innerHTML = INFO.red && !INFO.pinRequerido ? `<div class="aviso-red" role="alert"><b>Red local sin PIN.</b> <span>Cualquier móvil conectado a esta wifi puede abrir el control y manejar el programa.</span><button class="peq oro" id="dPonPin">Poner un PIN</button></div>` : '';
    const b = $('#dPonPin'); if (b) b.onclick = () => ir('salidas');
  }
  function vistaDirecto() {
    const D = PREFS.directo;
    modal('Vista del directo', `<p class="ayuda">Elige qué paneles ves y cómo se reparten. Se guarda en este equipo: el realizador, el de grafismo y la tablet pueden tener cada uno su vista.</p>
      <div class="vista-lista">${PANELES.map(x => `<label><input type="checkbox" data-vp="${x.k}" ${D.ocultos.includes(x.k) ? '' : 'checked'}> <span class="crece">${esc(x.t)}</span><span class="ayuda">${x.col ? 'derecha' : 'izquierda'}</span></label>`).join('')}</div>
      <div class="fila" style="margin-top:12px"><span>Columnas</span><div class="seg"><button data-co="2" class="${Number(D.columnas) !== 1 ? 'on' : ''}">Dos</button><button data-co="1" class="${Number(D.columnas) === 1 ? 'on' : ''}">Una</button></div>
      <label class="ch" style="margin:0 0 0 12px"><input type="checkbox" id="vInt" ${D.intercambiar ? 'checked' : ''}> Salida a la izquierda</label></div>
      <label class="ch" style="margin-top:10px"><input type="checkbox" id="vGra" ${D.grande ? 'checked' : ''}> Botones grandes (64 px) en Concurso, Pulsadores y Marcador: para pantalla táctil o para acertar a la primera con prisa</label>
      <div class="fila" style="margin-top:12px"><span class="ayuda crece">Vistas rápidas:</span><button data-pre="todo">Todo</button><button data-pre="realiza">Realización</button><button data-pre="grafismo">Solo concurso</button><button data-pre="tablet">Tablet</button></div>`, c => {
      const aplica = () => { guardarPrefs(); ir('directo'); };
      $$('[data-vp]', c).forEach(x => x.onchange = () => { D.ocultos = $$('[data-vp]', c).filter(y => !y.checked).map(y => y.dataset.vp); aplica(); });
      $$('[data-co]', c).forEach(b => b.onclick = () => { D.columnas = Number(b.dataset.co); $$('[data-co]', c).forEach(y => y.classList.toggle('on', y === b)); aplica(); });
      $('#vInt', c).onchange = e => { D.intercambiar = e.target.checked; aplica(); };
      $('#vGra', c).onchange = e => { D.grande = e.target.checked; aplica(); }; // 3.17 (PL-041)
      const PRE = { todo: { ocultos: [], columnas: 2 }, realiza: { ocultos: ['esc', 'chk'], columnas: 2 }, grafismo: { ocultos: ['pul', 'vot', 'esc', 'chk'], columnas: 2 }, tablet: { ocultos: ['mon', 'esc', 'chk', 'vot'], columnas: 1, grande: true } };
      $$('[data-pre]', c).forEach(b => b.onclick = () => { Object.assign(D, PRE[b.dataset.pre], { plegados: [] }); cerrarModal(); aplica(); });
    });
  }
  // Cada panel se repinta solo si ha cambiado lo que enseña (antes se rehacían todos en cada acción)
  let FIRMAS = {}, CTX_VER = 0;
  const cambia = (k, firma) => { const f = JSON.stringify(firma); if (FIRMAS[k] === f) return false; FIRMAS[k] = f; return true; };
  function pintaDirecto() {
    if (PAGINA !== 'directo' || !$('#vCab')) return;
    const { ctx, estado: e } = LIVE;
    if (cambia('cab', [!!e, e && e.ensayo, INFO.directo, (P ? P.episodios : []).map(x => x.id + x.nombre)])) {
    const opts = (P ? P.episodios : []).map(x => `<option value="${x.id}" ${INFO.directo === x.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('');
    $('#vCab').className = 'vivo-cab' + (e && e.ensayo ? ' ensayo' : '');
    $('#vCab').innerHTML = `${e ? '<i class="luz"></i>' : ''}<h1 style="margin:0">${e ? (e.ensayo ? 'ENSAYO' : 'EN DIRECTO') : 'Directo'}</h1><span class="crece" style="flex:1"></span><select id="dEp"><option value="">— Elegir episodio —</option>${opts}</select><button class="rosa" id="dCar">Cargar</button><button id="dUndo" ${e ? '' : 'disabled'} title="Ctrl+Z">${I('deshacer')} Deshacer <span class="kb">Ctrl Z</span></button><button id="dRedo" ${e ? '' : 'disabled'} title="Ctrl+Y">↷ Rehacer <span class="kb">Ctrl Y</span></button><button id="dVista" title="Elegir paneles y columnas">${I('vista')} Vista</button>`;
    $('#dVista').onclick = vistaDirecto;
    $('#dCar').onclick = async () => { const id = $('#dEp').value; if (!id) return; if (e && INFO.directo && INFO.directo !== id && !(await confirmar('Hay otro episodio en directo. ¿Cambiar?', 'Cambiar'))) return; await guardarYa(); await cargarDirecto(id); };
    $('#dUndo').onclick = () => enviarVivo({ m: 'deshacer' });
    if ($('#dRedo')) $('#dRedo').onclick = () => enviarVivo({ m: 'rehacer' }); // 3.17 (PL-019)
    }
    if ($('#dObs') && cambia('obs', [OBS])) pintaObsDirecto();
    if (cambia('esc', [CTX_VER, INFO.directo, P && P.ajustes.escaleta, P && P.ajustes.programa, (P ? P.episodios : []).map(x => x.id + x.nombre)])) pintaEscaleta();
    if (!e || !ctx || !ctx.plantilla) { if ($('#dMod')) $('#dMod').innerHTML = '<p class="ayuda">Elige un episodio arriba y pulsa <b>Cargar</b>. Si el programa se cerró a mitad, al cargar se recupera donde estaba.</p>'; if ($('#dCom')) $('#dCom').innerHTML = ''; pintaChecks(); return; }
    if ($('#dModT')) $('#dModT').textContent = (MODS[ctx.plantilla.modulo] || {}).nombre || 'Concurso';
    if ($('#dMod') && !escribiendoEn($('#dMod')) && cambia('mod', [CTX_VER, e.mod, LIVE.acciones, e.marcador, e.votacion])) { controlesModulo($('#dMod'), LIVE, enviarVivo, false); if (UI.refoco) { const x = document.getElementById(UI.refoco); UI.refoco = null; if (x) x.focus(); } }
    if (cambia('pul', [CTX_VER, e.pulsador, CONEX.pulsadores, P && P.ajustes.teclasPulsador])) pintaPulsadores();
    if (cambia('vot', [CTX_VER, e.votacion])) pintaVotacion();
    if (cambia('cha', [CHAT.lista.length, CHAT.info])) pintaChat();
    if ($('#dJue') && !escribiendoEn($('#dJue')) && cambia('jue', [CTX_VER, e.chat && e.chat.sorteo, e.chat && e.chat.apuesta, e.chat && e.chat.superv, e.chat && e.chat.meta])) pintaJuegosChat();
    if (cambia('gra', [CTX_VER, e.clasificacion, e.piezas, e.torneo, (e.marcador || {}).puntos])) pintaGrafismo();
    if (cambia('son', [e.audio, P && P.recursos.length])) pintaSonido();
    if ($('#dTra') && cambia('tra', [CTX_VER, e.transicion, e.sinAnimar, e.ensayo, (P && P.transiciones || []).map(t => t.id + t.nombre)])) pintaTransiciones();
    if (!$('#dCom') || escribiendoEn($('#dCom'))) { pintaChecks(); return; }
    if (!cambia('com', [CTX_VER, e.escena, e.diseno, e.rotulos, e.marcador, e.desempate, e.crono, e.ensayo, e.guias])) { pintaChecks(); return; }
    const js = ctx.episodio.jugadores || [], r = e.rotulos, coms = String((ctx.plantilla.escena || {}).comodines || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
    $('#dCom').innerHTML = `<h2 style="margin-top:0">Escena</h2>
      <div class="botonera"><button class="oro" id="cPres" title="Animación de entrada">${I('estrella')} Presentar</button>${[['juego', 'Concurso'], ['portada', 'Solo letrero'], ['vacia', 'Vacía']].map(([k, l]) => `<button data-esc="${k}" class="${e.escena === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="botonera" style="margin-top:6px">${[['completo', 'Pantalla completa'], ['dividido', 'Pantalla dividida']].map(([k, l]) => `<button data-dis="${k}" class="${e.diseno === k ? 'on' : ''}">${l}</button>`).join('')}<button id="cGui" class="${e.guias ? 'on' : ''}">Guías</button><button id="cEns" class="${e.ensayo ? 'on' : ''}" title="En ensayo no se mandan órdenes a vMix">Ensayo</button></div>
      ${e.diseno === 'dividido' ? `<h2>Rótulos</h2>${['invitado', 'presentador'].map(k => `<div class="fila" style="margin-bottom:6px"><input class="crece" data-rn="${k}" value="${esc(r[k].nombre || '')}" placeholder="Nombre"><input class="crece" data-rd="${k}" value="${esc(r[k].detalle || '')}" placeholder="Detalle"><button class="peq ${r[k].visible !== false ? 'on' : ''}" data-rv="${k}">${r[k].visible !== false ? 'Visible' : 'Oculto'}</button></div>`).join('')}` : ''}
      ${js.length ? `<h2>Marcador <button class="peq ${e.marcador.visible ? 'on' : ''}" id="cMar">${e.marcador.visible ? 'Visible' : 'Oculto'}</button> <button class="peq ${e.desempate && e.desempate.activo ? 'on oro' : ''}" id="cDes" title="Solo pueden pulsar los empatados en cabeza">${e.desempate && e.desempate.activo ? '✕ Terminar desempate' : I('espadas') + ' Desempate'}</button></h2><div class="marc">${js.map((j, i) => { const ap = (e.marcador.apuestas || [])[i], usados = (e.marcador.comodines || [])[i] || [];
        return `<div class="j ${e.marcador.turno === i ? 'turno' : ''}" style="flex-wrap:wrap"><i style="width:12px;height:12px;border-radius:50%;background:${esc(j.color)}"></i><span class="nm" data-nm="${i}" title="Doble clic para cambiar el nombre">${esc(j.nombre)}${e.desempate && e.desempate.activo && e.desempate.jugadores.includes(i) ? ' ' + I('espadas') : ''}</span><button class="peq" data-tu="${i}">${e.marcador.turno === i ? I('estrella') + ' Turno' : 'Turno'}</button><button class="peq" data-pu="${i}" data-d="-50">−50</button><button class="peq" data-pu="${i}" data-d="50">+50</button><button class="pt" data-ed="${i}" title="Cambiar los puntos de ${esc(j.nombre)} (clic, escribe y pulsa Intro)">${e.marcador.puntos[i] || 0}</button>
        <div class="fila" style="width:100%;gap:4px;margin:2px 0 4px 18px">${coms.map(c => `<button class="peq ${usados.includes(c) ? '' : 'oro'}" data-com="${i}" data-n="${esc(c)}" title="${usados.includes(c) ? 'Ya usado (clic para devolverlo)' : 'Usar comodín'}">${usados.includes(c) ? '<s>' + esc(c) + '</s>' : esc(c)}</button>`).join('')}
        ${ap !== null && ap !== undefined ? `<span class="tag" style="background:var(--oro);color:#2a1300">Apuesta ${ap}</span><button class="peq" data-apok="${i}">✓ Gana</button><button class="peq" data-apko="${i}">✗ Pierde</button><button class="peq" data-apx="${i}">quitar</button>` : `<input type="number" min="0" placeholder="Apuesta" data-apin="${i}" style="width:90px;padding:3px 6px"><button class="peq" data-apset="${i}">Apostar</button>`}</div></div>`; }).join('')}</div>` : ''}
      <h2>Cronómetro <button class="peq ${e.crono.visible ? 'on' : ''}" id="cCrV">${e.crono.visible ? 'Visible' : 'Oculto'}</button></h2>
      <div class="botonera"><button class="rosa" id="cCrI" ${e.crono.corriendo ? 'disabled' : ''}>▶ Iniciar</button><button id="cCrP" ${e.crono.corriendo ? '' : 'disabled'}>⏸ Pausa</button><input type="number" id="cCrS" value="${e.crono.total}" style="width:80px"><button id="cCrR">↺ Poner</button><span id="cCrT" style="font-size:20px;font-weight:800;margin-left:6px"></span></div>`;
    const S = $('#dCom');
    $('#cPres').onclick = () => enviarVivo({ m: 'presentar' });
    $$('[data-esc]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'escena', v: b.dataset.esc }));
    $$('[data-dis]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'diseno', v: b.dataset.dis }));
    $('#cGui').onclick = () => enviarVivo({ m: 'guias', v: !e.guias }); $('#cEns').onclick = () => enviarVivo({ m: 'ensayo', v: !e.ensayo });
    $$('[data-rn],[data-rd]', S).forEach(i => i.onchange = () => { const k = i.dataset.rn || i.dataset.rd; enviarVivo({ m: 'rotulo', k, [i.dataset.rn ? 'nombre' : 'detalle']: i.value }); });
    $$('[data-rv]', S).forEach(b => b.onclick = () => { const k = b.dataset.rv; enviarVivo({ m: 'rotulo', k, visible: r[k].visible === false }); });
    if ($('#cMar')) $('#cMar').onclick = () => enviarVivo({ m: 'marcador', v: !e.marcador.visible });
    $$('[data-tu]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'turno', j: e.marcador.turno === Number(b.dataset.tu) ? -1 : Number(b.dataset.tu) }));
    $$('[data-pu]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'puntos', j: Number(b.dataset.pu), delta: Number(b.dataset.d) }));
    if ($('#cDes')) $('#cDes').onclick = () => { if (e.desempate && e.desempate.activo) enviarVivo({ m: 'desempate', a: 'terminar' }); else { const mx = Math.max(...e.marcador.puntos), n = e.marcador.puntos.filter(x => x === mx).length; if (n < 2) return toast('No hay empate en cabeza', true); enviarVivo({ m: 'desempate', a: 'iniciar' }); } };
    $$('[data-com]', S).forEach(b => b.onclick = () => { const j = Number(b.dataset.com), n = b.dataset.n, usado = ((e.marcador.comodines || [])[j] || []).includes(n); if (usado) { confirmar(`¿Devolver el comodín «${n}» a ${js[j].nombre}?`, 'Devolver').then(ok => ok && enviarVivo({ m: 'comodin', j, nombre: n, devolver: true })); } else enviarVivo({ m: 'comodin', j, nombre: n }); });
    $$('[data-apset]', S).forEach(b => b.onclick = () => { const j = b.dataset.apset, v = $(`[data-apin="${j}"]`, S).value; if (v === '') return toast('Escribe la apuesta', true); enviarVivo({ m: 'apuesta', j: Number(j), v: Number(v) }); });
    $$('[data-apin]', S).forEach(i => i.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $(`[data-apset="${i.dataset.apin}"]`, S).click(); } });
    $$('[data-apok]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'resolverApuesta', j: Number(b.dataset.apok), ok: true }));
    $$('[data-apko]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'resolverApuesta', j: Number(b.dataset.apko), ok: false }));
    $$('[data-apx]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'apuesta', j: Number(b.dataset.apx), v: null }));
    // 3.17 (PL-043): los puntos se editan en el sitio (sin prompt, que congela el panel); Intro guarda, Escape cancela
    $$('[data-ed]', S).forEach(b => b.onclick = () => editarEnLinea(b, String(e.marcador.puntos[b.dataset.ed] || 0), 'number', v => { if (v.trim() !== '' && Number.isFinite(Number(v))) enviarVivo({ m: 'setPuntos', j: Number(b.dataset.ed), v: Number(v) }); }));
    // 3.17 (PL-039): doble clic en el nombre para cambiarlo en directo (se guarda en el concurso y sale al momento)
    $$('[data-nm]', S).forEach(b => b.ondblclick = () => editarEnLinea(b, js[b.dataset.nm].nombre || '', 'text', v => { const ep = P && P.episodios.find(x => x.id === INFO.directo), k = Number(b.dataset.nm); if (!v.trim() || !ep || !ep.jugadores || !ep.jugadores[k]) return; ep.jugadores[k].nombre = v.trim().slice(0, 40); cambiado(true); }));
    $('#cCrV').onclick = () => enviarVivo({ m: 'crono', a: 'visible', v: !e.crono.visible });
    $('#cCrI').onclick = () => enviarVivo({ m: 'crono', a: 'iniciar' }); $('#cCrP').onclick = () => enviarVivo({ m: 'crono', a: 'pausar' });
    $('#cCrR').onclick = () => enviarVivo({ m: 'crono', a: 'reiniciar', segundos: Number($('#cCrS').value) || 30 });
    pintaChecks();
  }
  // No repintar mientras alguien escribe en esa tarjeta (llegan votos cada 300 ms): se repinta al salir del campo
  function escribiendoEn(cont) {
    const a = document.activeElement; if (!cont || !a || !cont.contains(a) || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) return false;
    if (a.dataset.vivo && !a.value && a.id) { UI.refoco = a.id; return false; } // campo de respuesta rápida vacío: se repinta y vuelve a tener el cursor
    if (!a.dataset.repinta) { a.dataset.repinta = '1'; a.addEventListener('blur', () => setTimeout(pintaDirecto, 50), { once: true }); }
    return true;
  }
  /* ---------- pulsadores ---------- */
  function pintaPulsadores() {
    const c = $('#dPul'), { ctx, estado: e } = LIVE; if (!c || !e) return;
    const js = ctx.episodio.jugadores || [], Pu = e.pulsador || {}, con = CONEX.pulsadores || [], teclas = (P && P.ajustes.teclasPulsador) || {};
    if (!js.length) { c.innerHTML = '<h2 style="margin-top:0">Pulsadores</h2><p class="ayuda">Añade jugadores en Concursos para usar pulsadores.</p>'; return; }
    const nom = j => esc((js[j] || {}).nombre || '?');
    const est = Pu.armado ? '<span class="tag vivo">ARMADOS</span>' : Pu.ganador >= 0 ? `<span class="tag" style="background:var(--oro);color:#2a1300">Primero: ${nom(Pu.ganador)}</span>` : '<span class="tag">Desarmados</span>';
    c.innerHTML = `<h2 style="margin-top:0">Pulsadores ${est}</h2>
      <div class="botonera"><button class="rosa" id="puA">${I('rayo')} Armar</button><button id="puD" ${Pu.armado ? '' : 'disabled'}>Desarmar</button><button id="puR" ${Pu.ganador >= 0 ? '' : 'disabled'} title="Tras un fallo: vuelve a armar sin quien ha fallado">✗ Fallo: rearmar sin ${Pu.ganador >= 0 ? nom(Pu.ganador) : '…'}</button><button id="puZ">↺ Todos otra vez</button></div>
      ${Pu.excluidos && Pu.excluidos.length ? `<p class="ayuda">Fuera en esta pregunta: ${Pu.excluidos.map(nom).join(', ')}</p>` : ''}
      ${Object.entries(Pu.bloqueo || {}).filter(([, t]) => t > LIVE_CON.ahora()).length ? `<p class="ayuda" style="color:var(--pgm)">Castigados por adelantarse: ${Object.entries(Pu.bloqueo).filter(([, t]) => t > LIVE_CON.ahora()).map(([j]) => nom(+j)).join(', ')}</p>` : ''}
      ${Pu.limite > LIVE_CON.ahora() ? `<p class="ayuda">⏱ Responde ${nom(Pu.ganador)}: <b id="puLim"></b></p>` : ''}
      ${Pu.orden && Pu.orden.length ? `<ol style="margin:8px 0 0;padding-left:22px">${Pu.orden.map((o, k) => `<li><b>${nom(o.j)}</b> ${k === 0 ? '· primero' : o.tarde ? '· después de decidir' : `· +${(o.ms / 1000).toFixed(3)} s`}</li>`).join('')}</ol>` : ''}
      <div class="fila" style="margin-top:10px;gap:6px">${js.map((j, i) => { const n = con.filter(x => x.j === i).length, t = teclas[i]; return `<span class="tag" style="${n ? 'background:#12301f;color:#bff5d6' : ''}" title="${n ? 'Móvil conectado' : 'Sin móvil'}">${n ? I('movil') : '○'} ${esc(j.nombre)}${t ? ' · ' + esc(nombreTecla(t)) : ''}</span>`; }).join('')}</div>
      <div class="botonera" style="margin-top:8px"><button class="peq" id="puEnl">${I('movil')} Enlaces para móviles</button><button class="peq" id="puTec">${I('teclado')} Teclas y mandos USB</button></div>`;
    $('#puA').onclick = () => enviarVivo({ m: 'pulsador', a: 'armar' }); $('#puD').onclick = () => enviarVivo({ m: 'pulsador', a: 'desarmar' });
    $('#puR').onclick = () => enviarVivo({ m: 'pulsador', a: 'rearmarSin' }); $('#puZ').onclick = () => enviarVivo({ m: 'pulsador', a: 'reiniciar' });
    $('#puEnl').onclick = enlacesPulsador; $('#puTec').onclick = teclasPulsador;
  }
  async function enlacesPulsador() {
    const base = (LIVE.ctx.enlaces || {}).base || location.origin, r = await api('/api/pulsadores/enlaces?base=' + encodeURIComponent(base));
    modal('Enlaces de pulsador para móviles', `<p class="ayuda">Cada concursante abre <b>su</b> enlace en el móvil (o escanea su QR). Es personal: solo sirve para pulsar y no pide PIN. Los móviles tienen que estar en la misma red que este ordenador, o usa el enlace por internet de «Salidas y mezclador».</p>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">${r.enlaces.map(x => `<div class="rec" style="padding:10px;text-align:center"><b>${esc(x.nombre)}</b><img src="/api/qr?texto=${encodeURIComponent(x.url)}" style="width:100%;background:#fff;border-radius:8px;margin:8px 0"><div class="fila"><span class="url" style="font-size:11px">${esc(x.url)}</span><button class="peq" data-cp="${esc(x.url)}">Copiar</button></div></div>`).join('')}</div>
      <div class="fila" style="margin-top:12px"><button class="peq" id="puRen">Renovar enlaces</button><span class="ayuda crece">Si un QR se ha fotografiado o compartido de más: los enlaces de antes dejan de valer y hay que repartir los nuevos. Si alguien abre el mismo enlace en otro móvil, el anterior se desconecta y se avisa en el Directo.</span></div>`,
      c => { $$('[data-cp]', c).forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.cp).then(() => toast('Copiado')));
        $('#puRen', c).onclick = async () => { cerrarModal(); if (!(await confirmar('¿Renovar los enlaces de pulsador? Los móviles conectados ahora se desconectan y los QR repartidos dejan de valer.', 'Renovar'))) return enlacesPulsador(); const r = await api('/api/pulsadores/renovar', { method: 'POST', body: {} }); toast(`Enlaces renovados${r.desconectados ? ` (${r.desconectados} móvil(es) desconectado(s))` : ''}`); enlacesPulsador(); }; });
  }
  const nombreTecla = t => t.startsWith('gp:') ? `Mando ${Number(t.split(':')[1]) + 1} botón ${Number(t.split(':')[2]) + 1}` : t.replace(/^key:/, '').replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
  let aprendeTecla = null;
  function teclasPulsador() {
    const js = (LIVE.ctx.episodio.jugadores || []), T = () => P.ajustes.teclasPulsador = P.ajustes.teclasPulsador || {};
    const pinta = c => {
      c.innerHTML = `<p class="ayuda">Los pulsadores USB normalmente se comportan como un <b>teclado</b> (cada botón escribe una tecla) o como un <b>mando de juegos</b>. Pulsa «Asignar» y después el pulsador del concursante. Funcionan con la app abierta en este ordenador; tienen prioridad sobre los atajos de Directo.</p>
        <table class="t">${js.map((j, i) => `<tr><td><b>${esc(j.nombre)}</b></td><td>${T()[i] ? esc(nombreTecla(T()[i])) : '<span class="ayuda">sin asignar</span>'}</td><td><button class="peq ${aprendeTecla === i ? 'oro' : ''}" data-as="${i}">${aprendeTecla === i ? 'Pulsa ahora…' : 'Asignar'}</button>${T()[i] ? `<button class="peq" data-qt="${i}">✕</button>` : ''}</td></tr>`).join('')}</table>`;
      $$('[data-as]', c).forEach(b => b.onclick = () => { aprendeTecla = aprendeTecla === Number(b.dataset.as) ? null : Number(b.dataset.as); pinta(c); });
      $$('[data-qt]', c).forEach(b => b.onclick = () => { delete T()[b.dataset.qt]; cambiado(); pinta(c); });
    };
    modal('Teclas y mandos USB para pulsar', '', c => { teclasPulsador.repinta = () => pinta(c); pinta(c); });
  }
  function aprendida(codigo) {
    const T = P.ajustes.teclasPulsador = P.ajustes.teclasPulsador || {};
    Object.keys(T).forEach(k => { if (T[k] === codigo) delete T[k]; });
    T[aprendeTecla] = codigo; aprendeTecla = null; cambiado(); toast('Asignado: ' + nombreTecla(codigo)); if (teclasPulsador.repinta) teclasPulsador.repinta(); pintaPulsadores();
  }
  function pulsarTecla(codigo) {
    if (aprendeTecla !== null) { aprendida(codigo); return true; }
    const T = (P && P.ajustes.teclasPulsador) || {}, j = Object.keys(T).find(k => T[k] === codigo);
    if (j === undefined || !LIVE.estado) return false;
    enviarVivo({ m: 'pulsador', a: 'pulsar', j: Number(j), t: LIVE_CON.ahora() }); return true;
  }
  addEventListener('keydown', ev => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (pulsarTecla('key:' + ev.code)) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }, true);
  // Mandos de juegos y pulsadores USB que se presentan como mando: se leen 60 veces por segundo
  const gpAntes = {};
  (function leerMandos() {
    try {
      const T = (P && P.ajustes.teclasPulsador) || {}, hay = aprendeTecla !== null || Object.values(T).some(v => v.startsWith('gp:'));
      if (hay && navigator.getGamepads) for (const g of navigator.getGamepads()) { if (!g) continue; g.buttons.forEach((b, k) => { const id = `gp:${g.index}:${k}`, on = b.pressed; if (on && !gpAntes[id]) pulsarTecla(id); gpAntes[id] = on; }); }
    } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
    requestAnimationFrame(leerMandos);
  })();
  /* ---------- transiciones en el directo (3.14) ---------- */
  function pintaTransiciones() {
    const c = $('#dTra'), e = LIVE.estado; if (!c) return;
    if (MEZ === null) { MEZ = {}; api('/api/mezcladores').then(r => { MEZ = r; if ($('#dTra')) pintaTransiciones(); }).catch(() => { /* sin respuesta: se vuelve a intentar en el siguiente ciclo */ }); }
    const L = (P && P.transiciones) || [], T = e && e.transicion, sonando = T && T.estado === 'reproduciendo';
    c.innerHTML = `<h2 style="margin-top:0">Transiciones <button class="peq ${e && e.sinAnimar ? 'on oro' : ''}" id="trAn" title="Sin animaciones: las salidas saltan al final y los cortes del mezclador de las transiciones salen ya">${e && e.sinAnimar ? 'Sin animaciones' : 'Con animaciones'}</button></h2>
      ${T ? `<p class="ayuda" style="margin:0 0 8px">${sonando ? '▶ Sonando' : T.estado === 'cancelada' ? '✕ Cortada' : '✓ Terminada'}: <b>${esc(T.nombre || T.id)}</b>${T.origen === 'entrada' ? ' (entrada del concurso)' : T.origen === 'salida' ? ' (salida del concurso)' : ''} ${sonando ? '<button class="peq" id="trCan">Cortar</button>' : T.estado === 'terminada' ? '<button class="peq" id="trCan" title="Si se quedó puesta al acabar (por ejemplo, un fundido a negro), la quita de la salida">Quitar de la salida</button>' : ''}</p>` : ''}
      ${L.length ? `<div class="botonera">${L.map(t => `<button class="peq" data-trl="${esc(t.id)}">${esc(t.nombre)}</button>`).join('')}</div>` : '<p class="ayuda">Crea transiciones en la página <a href="#transiciones">Transiciones</a>.</p>'}
      ${e && e.ensayo ? '<p class="ayuda" style="margin:6px 0 0">En ensayo se ven, pero sus cortes del mezclador no se envían.</p>' : ''}
      ${MEZ ? `<p class="ayuda" style="margin:6px 0 0">${Object.entries(MEZ).filter(([, v]) => v.usado).map(([k, v]) => `<span class="${v.conectado === false ? 'te-mal' : ''}">${v.conectado === false ? '✕' : '●'} ${k === 'obs' ? 'OBS' : 'vMix'}: ${v.conectado === false ? 'no responde' : v.latenciaMs != null ? v.latenciaMs + ' ms' : 'sin medir'}</span>`).join(' · ')}</p>` : ''}
      ${(CONEX.salidas || []).filter(x => x.audio === 'suspended').map(x => `<p class="aviso te-mal" style="margin:6px 0 0">🔇 Salida «${esc(x.salida || '')}»: el navegador tiene el sonido bloqueado. Haz clic una vez en ella (en vMix u OBS, activa el audio de la fuente de navegador).</p>`).join('')}`;
    if (!e) return;
    $$('[data-trl]', c).forEach(b => b.onclick = () => enviarVivo({ m: 'transicion', a: 'lanzar', id: b.dataset.trl, origen: 'manual' }));
    const can = $('#trCan', c); if (can) can.onclick = () => enviarVivo({ m: 'transicion', a: 'cancelar' });
    $('#trAn', c).onclick = () => enviarVivo({ m: 'animar', v: !!e.sinAnimar });
  }
  /* ---------- votación del público ---------- */
  function pintaVotacion() {
    const c = $('#dVot'), { ctx, estado: e } = LIVE; if (!c || !e || escribiendoEn(c)) return;
    const V = e.votacion || {}, url = (ctx.enlaces || {}).votar || '', hay = V.opciones && V.opciones.length, tot = Math.max(1, V.total || 0);
    c.innerHTML = `<h2 style="margin-top:0">Votación del público ${V.abierta ? '<span class="tag vivo">ABIERTA</span>' : hay ? '<span class="tag">cerrada</span>' : ''}</h2>
      ${hay ? `<b>${esc(V.pregunta || '')}</b><div style="margin:6px 0">${V.opciones.map((o, i) => { const n = V.votos[i] || 0, pc = Math.round(100 * n / tot); return `<div class="fila" style="gap:8px;margin-bottom:3px"><span style="width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(o)}</span><div style="flex:1;height:12px;background:#0e0a12;border-radius:6px;overflow:hidden"><div style="height:100%;width:${V.total ? pc : 0}%;background:var(--neon)"></div></div><b style="width:70px;text-align:right">${n} · ${V.total ? pc : 0}%</b></div>`; }).join('')}</div>
        <div class="botonera"><button id="voC" ${V.abierta ? '' : 'disabled'}>Cerrar votación</button><button id="voM" class="${V.visible ? 'on' : ''}">${V.visible ? 'En pantalla' : 'Oculta'}</button><button id="voB">Borrar</button></div><p class="ayuda">${V.total || 0} votos · ${CONEX.votantes || 0} móviles mirando</p>` : ''}
      <details ${hay ? '' : 'open'} style="margin-top:8px"><summary style="cursor:pointer;color:var(--oro)">Nueva votación</summary>
        <label class="c" style="margin-top:6px">Pregunta<input id="voP" placeholder="¿Quién crees que ganará?"></label>
        <label class="c">Opciones (una por línea, hasta 8)<textarea id="voO" rows="4"></textarea></label>
        <div class="botonera"><button class="rosa" id="voA">Abrir votación</button>${ctx.plantilla.modulo === 'preguntas' ? '<button id="voQ">Con las opciones de la pregunta</button>' : ''}</div></details>
      <div class="fila" style="margin-top:8px"><span class="url" style="font-size:12px">${esc(url)}</span><button class="peq" id="voU">Copiar</button><button class="peq" id="voQR">QR</button></div>
      <p class="ayuda">El público vota en esa dirección. En pantalla sale el código QR mientras está abierta.</p>`;
    const id = x => $('#' + x, c);
    if (id('voC')) { id('voC').onclick = () => enviarVivo({ m: 'votacion', a: 'cerrar' }); id('voM').onclick = () => enviarVivo({ m: 'votacion', a: 'mostrar', v: !V.visible }); id('voB').onclick = () => enviarVivo({ m: 'votacion', a: 'borrar' }); }
    id('voA').onclick = () => { const ops = id('voO').value.split('\n').map(x => x.trim()).filter(Boolean); if (ops.length < 2) return toast('Pon al menos dos opciones', true); enviarVivo({ m: 'votacion', a: 'abrir', pregunta: id('voP').value, opciones: ops }); };
    if (id('voQ')) id('voQ').onclick = () => enviarVivo({ m: 'votacion', a: 'desdePregunta' });
    id('voU').onclick = () => navigator.clipboard.writeText(url).then(() => toast('Copiado'));
    id('voQR').onclick = () => modal('Votación del público', `<div style="text-align:center"><img src="/api/qr?texto=${encodeURIComponent(url)}" style="width:min(420px,80vw);background:#fff;border-radius:12px;padding:10px"><p style="font-size:20px">${esc(url)}</p></div>`);
  }

  /* escaleta: orden de los concursos del programa */
  const escaleta = () => { P.ajustes.escaleta = (P.ajustes.escaleta || []).filter(id => P.episodios.some(e => e.id === id)); return P.ajustes.escaleta; };
  async function pasoEscaleta(dir) { await guardarYa(); const r = await api('/atajo/escaleta/' + dir); if (r.error) toast(r.error, true); else { INFO.directo = r.episodio; toast(`Escaleta ${r.posicion} de ${r.total}` + (r.programa && r.programa.eliminados.length && dir === 'siguiente' ? ` · Se despiden: ${r.programa.eliminados.join(', ')}` : '')); } }
  function pintaEscaleta() {
    const cab = $('#dEsc'), ed = $('#dEscEd'); if (!cab || !P) return;
    const es = escaleta(), pos = es.indexOf(INFO.directo), nom = id => (P.episodios.find(e => e.id === id) || {}).nombre || '?';
    // Escaleta como en una galería de realización: lo hecho apagado, lo que está en el aire en rojo, lo siguiente en verde
    const prA = (P.programas || []).find(x => x.id === P.ajustes.programaActivo);
    cab.innerHTML = (es.length && prA ? `<div class="rd-prog">${I('lista')} <b>${esc(prA.nombre)}</b> <a href="#programas">Cambiar programa</a></div>` : '') + (es.length ? `<div class="rundown"><button class="rd-paso" id="eAnt" ${pos <= 0 ? 'disabled' : ''} title="Concurso anterior">◀<span>Anterior</span></button>
      <ol class="rd-pista">${es.map((id, i) => { const ep = P.episodios.find(e => e.id === id) || {}, pl = P.plantillas.find(x => x.id === ep.plantillaId), est = i < pos ? 'hecho' : i === pos ? 'aire' : i === pos + 1 || (pos < 0 && i === 0) ? 'sig' : '';
        return `<li class="rd-slot ${est}" title="${esc(nom(id))}"><i>${i + 1}</i><b>${esc(nom(id))}</b><small>${est === 'aire' ? 'En el aire' : est === 'sig' ? 'Siguiente' : est === 'hecho' ? 'Hecho' : esc(pl ? (MODS[pl.modulo] || {}).nombre || '' : '')}</small></li>`; }).join('')}</ol>
      <button class="rd-sig" id="eSig" ${pos >= es.length - 1 ? 'disabled' : ''} title="Atajo: Av Pág">${pos < 0 ? 'Empezar' : 'Siguiente'} ▶ <span class="kb">Av Pág</span></button></div>` : '');
    if ($('#eAnt')) { $('#eAnt').onclick = () => pasoEscaleta('anterior'); $('#eSig').onclick = () => pasoEscaleta(pos < 0 ? 'primero' : 'siguiente'); const a = cab.querySelector('.rd-slot.aire, .rd-slot.sig'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    if (!ed || escribiendoEn(ed)) return;
    const fuera = P.episodios.filter(e => !es.includes(e.id));
    ed.innerHTML = `<h2 style="margin-top:0">Escaleta del programa</h2><p class="ayuda">El orden de los concursos de la emisión. «Siguiente» carga el próximo (también desde el Stream Deck o el mando MIDI).</p>
      ${es.length > 1 ? '<p class="ayuda">Arrastra las filas para ordenarlas, o haz clic en el número para llevar un concurso a otra posición.</p>' : ''}
      ${es.map((id, i) => `<div class="fila esc-fila" draggable="true" data-pos="${i}" style="margin-bottom:4px"><button class="peq esc-num" data-mv="${i}" title="Mover a otra posición">${i + 1}</button><span class="crece">${esc(nom(id))}${i === pos ? ' <span class="tag vivo">EN DIRECTO</span>' : ''}</span><button class="peq" data-eu="${i}" ${i ? '' : 'disabled'}>▲</button><button class="peq" data-ed="${i}" ${i < es.length - 1 ? '' : 'disabled'}>▼</button><button class="peq" data-ex="${i}">✕</button></div>`).join('') || '<p class="ayuda">Vacía.</p>'}
      ${fuera.length ? `<div class="fila" style="margin-top:8px"><select id="eAdd" class="crece">${fuera.map(e => `<option value="${e.id}">${esc(e.nombre)}</option>`).join('')}</select><button class="peq" id="eAddB">＋ Añadir</button></div>` : ''}`;
    const prS = (P.programas || []).find(x => x.id === P.ajustes.programaActivo); // lo que se cambie aquí, se guarda también en el programa cargado
    if (prS) prS.concursos = es;
    $$('[data-eu]', ed).forEach(b => b.onclick = () => { const i = +b.dataset.eu;[es[i - 1], es[i]] = [es[i], es[i - 1]]; cambiado(); pintaEscaleta(); });
    $$('[data-ed]', ed).forEach(b => b.onclick = () => { const i = +b.dataset.ed;[es[i + 1], es[i]] = [es[i], es[i + 1]]; cambiado(); pintaEscaleta(); });
    $$('[data-ex]', ed).forEach(b => b.onclick = () => { es.splice(+b.dataset.ex, 1); cambiado(); pintaEscaleta(); });
    // 3.17 (PL-044): mover a una posición escrita, y arrastrar y soltar
    const mover = (de, a) => { a = Math.max(0, Math.min(es.length - 1, a)); if (de === a) return; const [x] = es.splice(de, 1); es.splice(a, 0, x); cambiado(); pintaEscaleta(); };
    $$('[data-mv]', ed).forEach(b => b.onclick = () => editarEnLinea(b, b.textContent, 'number', v => { if (Number.isFinite(Number(v)) && v.trim() !== '') mover(+b.dataset.mv, Math.round(Number(v)) - 1); }));
    let arr = null;
    $$('.esc-fila', ed).forEach(f => {
      f.ondragstart = ev => { arr = +f.dataset.pos; f.classList.add('arrastrando'); ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', String(arr)); } catch (e) { /* algunos navegadores no dejan */ } };
      f.ondragend = () => { f.classList.remove('arrastrando'); $$('.esc-fila', ed).forEach(x => x.classList.remove('soltar-aqui')); };
      f.ondragover = ev => { if (arr === null) return; ev.preventDefault(); $$('.esc-fila', ed).forEach(x => x.classList.toggle('soltar-aqui', x === f)); };
      f.ondrop = ev => { ev.preventDefault(); const de = arr; arr = null; if (de !== null) mover(de, +f.dataset.pos); };
    });
    if ($('#eAddB')) $('#eAddB').onclick = () => { es.push($('#eAdd').value); cambiado(); pintaEscaleta(); };
    pintaPrograma(ed, es, nom);
  }
  /* programa: los mismos jugadores a lo largo de la escaleta, con puntos y eliminatorias */
  function pintaPrograma(ed, es, nom) {
    const pr = P.ajustes.programa = P.ajustes.programa || { activo: false, jugadores: [], pasan: {}, puntos: 'arrastrar' }; pr.pasan = pr.pasan || {};
    const info = LIVE.ctx && LIVE.ctx.programa;
    const div = document.createElement('div'); div.style.cssText = 'margin-top:14px;padding-top:12px;border-top:1px solid var(--borde)';
    div.innerHTML = `<label class="fila" style="gap:8px"><input type="checkbox" id="prA" ${pr.activo ? 'checked' : ''}> <b>Mismos jugadores en todo el programa</b></label>
      <p class="ayuda">Los concursantes pasan de un concurso al siguiente con sus puntos, y tras cada uno pueden seguir solo los mejores. Se usan estos jugadores en lugar de los de cada episodio.</p>
      ${pr.activo ? `<div id="prJ"></div><button class="peq" id="prJA">＋ Jugador</button>
      <div class="fila" style="margin:10px 0"><label class="c">Tipo de torneo<select id="prT"><option value="liga">Liga: todos juegan y suman (se puede eliminar a los peores)</option><option value="eliminatorias">Eliminatorias: cuadro de partidos a dos</option></select></label></div>
      ${pr.tipo === 'eliminatorias' ? `<p class="ayuda">Cada concurso de la escaleta es un partido: juegan los dos del cuadro y pasa quien tenga más puntos al darle a «Siguiente». Si hay empate no se cierra: repite o elige el ganador abajo. Si los jugadores no son potencia de 2 (4, 8…), los primeros pasan la primera ronda sin jugar. El cuadro y el podio salen en pantalla desde «Clasificación y piezas».</p>
        ${info && info.cuadro ? `<div class="tarj" style="margin-top:10px;padding:10px"><b>Cuadro</b>${info.empate ? ' <span class="tag" style="background:var(--oro);color:#2a1300">EMPATE: elige ganador</span>' : ''}${info.campeon >= 0 ? ` · 🏆 <b>${esc(info.jugadores[info.campeon].nombre)}</b>` : ''}
          ${info.cuadro.map((R, r) => `<div class="ayuda" style="margin-top:6px;font-weight:700">${r === info.cuadro.length - 1 ? 'Final' : r === info.cuadro.length - 2 ? 'Semifinales' : 'Ronda ' + (r + 1)}</div>${R.map((M, m) => M.a === -1 && M.b === -1 ? '' : `<div class="fila" style="margin:3px 0;${info.actual && info.actual.r === r && info.actual.m === m ? 'outline:2px solid var(--oro);border-radius:6px;padding:2px' : ''}">${[M.a, M.b].map(i => i >= 0 ? `<button class="peq ${M.g === i ? 'oro' : ''}" data-gan="${r}-${m}/${i}" title="Marcar como ganador">${esc(info.jugadores[i].nombre)}</button>` : `<span class="ayuda">${i === -1 ? 'pasa sin jugar' : 'por decidir'}</span>`).join(' <span class="ayuda">contra</span> ')}${M.g >= 0 && M.a >= 0 && M.b >= 0 ? ` <button class="peq" data-gan="${r}-${m}/nadie" title="Deshacer el resultado">↺</button>` : ''}</div>`).join('')}`).join('')}
          <button class="peq" id="prR" style="margin-top:6px">↺ Empezar el torneo de nuevo</button></div>` : ''}` : `
      <div class="fila" style="margin:10px 0"><label class="c">Puntos al pasar de concurso<select id="prP"><option value="arrastrar">Se suman (se llevan)</option><option value="cero">Cada concurso empieza de cero</option></select></label></div>
      <p class="ayuda" style="margin-bottom:4px">Tras cada concurso, ¿cuántos siguen? (vacío = todos)</p>
      ${es.map((id, i) => i < es.length - 1 ? `<div class="fila" style="margin-bottom:4px"><span class="crece">${i + 1}. ${esc(nom(id))}</span><label class="fila" style="gap:6px">pasan <input type="number" min="1" style="width:70px" data-pa="${id}" value="${pr.pasan[id] || ''}"></label></div>` : '').join('')}`}
      ${info && info.tipo !== 'eliminatorias' ? `<div class="tarj" style="margin-top:10px;padding:10px"><b>Clasificación del programa</b>${info.jugadores.map(j => `<div class="fila" style="${j.sigue ? '' : 'opacity:.45;text-decoration:line-through'}"><span style="width:12px;height:12px;border-radius:50%;background:${esc(j.color || '#888')}"></span><span class="crece">${esc(j.nombre)}</span><b>${j.puntos}</b></div>`).join('')}
        <button class="peq" id="prR" style="margin-top:6px">↺ Empezar el programa de nuevo</button></div>` : ''}` : ''}`;
    ed.appendChild(div);
    $('#prA', div).onchange = e => { pr.activo = e.target.checked; if (pr.activo && !pr.jugadores.length) { const ep = P.episodios.find(x => x.id === es[0]); pr.jugadores = clone((ep && ep.jugadores) || []).slice(0, 8); if (!pr.jugadores.length) pr.jugadores = [{ nombre: 'Jugador 1', color: '#ff3d63' }, { nombre: 'Jugador 2', color: '#3d6bff' }]; } cambiado(); pintaEscaleta(); };
    if (!pr.activo) return;
    const pintaJ = () => { $('#prJ', div).innerHTML = pr.jugadores.map((j, i) => `<div class="fila" style="margin-bottom:4px"><input type="color" value="${esc(j.color || '#ff3d63')}" data-pc="${i}"><input class="crece" value="${esc(j.nombre)}" data-pn="${i}"><input placeholder="Cámara vMix" style="width:120px" value="${esc(j.camara || '')}" data-pk="${i}"><button class="peq" data-px="${i}">${I('papelera')}</button></div>`).join('');
      $$('[data-pn]', div).forEach(x => x.oninput = () => { pr.jugadores[+x.dataset.pn].nombre = x.value; cambiado(); });
      $$('[data-pc]', div).forEach(x => x.oninput = () => { pr.jugadores[+x.dataset.pc].color = x.value; cambiado(); });
      $$('[data-pk]', div).forEach(x => x.oninput = () => { pr.jugadores[+x.dataset.pk].camara = x.value; cambiado(); });
      $$('[data-px]', div).forEach(x => x.onclick = () => { pr.jugadores.splice(+x.dataset.px, 1); cambiado(); pintaJ(); }); };
    pintaJ();
    $('#prJA', div).onclick = () => { pr.jugadores.push({ nombre: 'Jugador ' + (pr.jugadores.length + 1), color: ['#ff3d63', '#3d6bff', '#2f9e5f', '#f5b82e'][pr.jugadores.length % 4] }); cambiado(); pintaJ(); };
    $('#prT', div).value = pr.tipo || 'liga'; $('#prT', div).onchange = async e => { pr.tipo = e.target.value; cambiado(); await guardarYa(); pintaEscaleta(); };
    $$('[data-gan]', div).forEach(b => b.onclick = async () => { const r = await api('/atajo/programa/ganador/' + b.dataset.gan); if (r.error) toast(r.error, true); else { LIVE.ctx.programa = r.programa; pintaEscaleta(); } });
    if ($('#prP', div)) { $('#prP', div).value = pr.puntos || 'arrastrar'; $('#prP', div).onchange = e => { pr.puntos = e.target.value; cambiado(); }; }
    $$('[data-pa]', div).forEach(x => x.oninput = () => { const n = parseInt(x.value); if (n > 0) pr.pasan[x.dataset.pa] = n; else delete pr.pasan[x.dataset.pa]; cambiado(); });
    if ($('#prR', div)) $('#prR', div).onclick = async () => { if (!(await confirmar('¿Empezar el programa de nuevo? Vuelven todos los jugadores con 0 puntos.', 'Empezar de nuevo'))) return; await guardarYa(); await api('/atajo/programa/reiniciar'); toast('Programa reiniciado'); };
  }
  setInterval(() => { const l = $('#puLim'), P0 = LIVE.estado && LIVE.estado.pulsador; if (l && P0) l.textContent = Math.max(0, Math.ceil((P0.limite - LIVE_CON.ahora()) / 1000)) + ' s'; }, 200);
  setInterval(() => { const t = $('#cCrT'), c = LIVE.estado && LIVE.estado.crono; if (t && c) { const s = c.corriendo ? Math.max(0, (c.finEn - LIVE_CON.ahora()) / 1000) : c.restante; t.textContent = Math.ceil(s) + ' s'; } }, 200);
  function pintaChecks() {
    const el = $('#dChk'); if (!el) return; const e = LIVE.estado;
    const items = [[CONEX.salidas.length > 0, CONEX.salidas.length ? `Salida conectada (${CONEX.salidas.map(s => s.salida).join(', ')})` : 'Ninguna salida conectada: añade la entrada Web Browser en vMix'],
      [!!e, e ? 'Episodio cargado' : 'Ningún episodio cargado'], [!(e && e.ensayo), e && e.ensayo ? 'Modo ensayo activado: no se mandan órdenes al mezclador' : 'Modo directo'], [!(e && e.guias), e && e.guias ? 'Las guías están visibles en la salida' : 'Guías ocultas']];
    (LIVE.faltan || []).forEach(n => items.push([false, `Falta en el disco: ${n} (vuelve a subirlo en Recursos)`])); // 3.17 (PL-054)
    if (MIDI.mapeos() && !MIDI.entradas().length) items.push([false, 'El mando MIDI está desconectado']); // 3.17 (PL-062)
    el.innerHTML = items.map(([ok, t]) => `<li><span class="${ok ? 'bien' : 'mal'}">${ok ? '✓' : '✗'}</span> ${esc(t)}</li>`).join('');
  }
  addEventListener('keydown', ev => {
    if (document.body.classList.contains('bloqueado')) return;
    if (PAGINA === 'directo' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && (ev.key === 'PageDown' || ev.key === 'PageUp')) { ev.preventDefault(); pasoEscaleta(ev.key === 'PageDown' ? (escaleta().indexOf(INFO.directo) < 0 ? 'primero' : 'siguiente') : 'anterior'); return; }
    if (ev.key === 'F9' && LIVE.estado) { ev.preventDefault(); enviarVivo({ m: 'seguro' }); return; } // 3.17 (PL-056): en cualquier página
    if (PAGINA !== 'directo' || !LIVE.estado || !LIVE.ctx || !LIVE.ctx.plantilla) return;
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if ((ev.ctrlKey || ev.metaKey) && (ev.key.toLowerCase() === 'y' || (ev.shiftKey && ev.key.toLowerCase() === 'z'))) { ev.preventDefault(); enviarVivo({ m: 'rehacer' }); return; } // 3.17 (PL-019)
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); enviarVivo({ m: 'deshacer' }); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const mod = LIVE.ctx.plantilla.modulo, m = LIVE.estado.mod, k = ev.key.toUpperCase();
    const A = (a, args) => { enviarVivo({ m: 'mod', a, args: args || {} }); ev.preventDefault(); };
    if (mod === 'masomenos') { if (ev.key === 'ArrowUp') A('mas'); else if (ev.key === 'ArrowDown') A('menos'); else if (ev.key === 'Enter') A('revelar'); else if (ev.key === 'ArrowRight') A('siguiente'); return; }
    if (mod === 'revelado') { if (ev.key === ' ') A('descubrir'); else if (ev.key === 'Enter') A('resolver'); else if (ev.key === 'ArrowRight') A('siguiente'); else if (ev.key === 'ArrowLeft') A('anterior'); return; }
    if (mod === 'respuestas') { if (/^[1-8]$/.test(ev.key)) A('revelar', { i: Number(ev.key) - 1 }); else if (k === 'X') A('fallo'); else if (ev.key === 'Enter') A('mostrarPregunta'); return; }
    if (mod === 'rosco') { if (ev.key === 'Enter') A('acierto'); else if (ev.key === 'Delete' || k === 'F') A('fallo'); else if (k === 'P') A('pasa'); else if (ev.key === ' ') A('empezar'); return; }
    if (mod === 'tablero') { if (ev.key === 'Enter') A(m.fase === 'pregunta' ? 'mostrarRespuesta' : 'cerrar'); return; }
    if (mod === 'pistas') { if (ev.key === ' ') A('pista'); else if (ev.key === 'Enter') A('acierto'); else if (k === 'F') A('fallo'); else if (ev.key === 'ArrowRight') A('siguiente'); else if (ev.key === 'ArrowLeft') A('anterior'); return; }
    if (mod === 'vf') { if (k === 'V') A('verdadero'); else if (k === 'F') A('falso'); else if (k === 'P') A('pasar'); return; }
    if (mod === 'cifra') { if (ev.key === 'Enter') A('revelar'); else if (ev.key === 'ArrowRight') A('siguiente'); return; }
    if ((window.PL_KEYS || {})[mod]) { window.PL_KEYS[mod](ev, m, A, k); return; }
    if (mod === 'parejas') { if (ev.key === ' ') A('tapar'); return; }
    if (mod === 'ordena') {
      if (/^[A-H]$/.test(k)) { const bar = (m.baraja || [])[m.r] || [], i = bar[k.charCodeAt(0) - 65]; if (i !== undefined) A('colocar', { i }); return; }
      if (ev.key === 'Backspace') A('quitar'); else if (ev.key === 'Enter') A('comprobar'); else if (k === 'S') A('solucion'); return;
    }
    if (mod === 'escalera') {
      if (/^[A-D]$/.test(k)) A('elegir', { k: k.toLowerCase() }); else if (ev.key === '5') A('c50'); else if (k === 'P') A('publico'); else if (k === 'L') A('llamada');
      else if (ev.key === 'Enter') A(m.fase === 'oculta' ? 'mostrar' : m.fase === 'elegida' ? 'revelar' : 'subir'); return;
    }
    if (mod === 'ahorcado') { if (ev.key === 'Enter') A('resolver'); else if (/^[A-ZÑ]$/.test(k)) A('letra', { l: k }); return; }
    if (mod === 'duelo') { if (ev.key === ' ') A(m.corriendo ? 'pausar' : 'empezar'); else if (ev.key === 'Enter') A('acierto'); else if (k === 'P') A('pasar'); return; }
    if (mod === 'letras' && /^[A-ZÑ]$/.test(k)) { enviarVivo({ m: 'mod', a: 'letra', args: { l: k } }); ev.preventDefault(); }
    if (mod === 'paneles') {
      const items = LIVE.ctx.episodio.contenido.items || [], perm = m.perm || items.map((_, i) => i);
      if (/^[A-Z]$/.test(k)) { const bp = k.charCodeAt(0) - 65; if (bp < perm.length) { const i = perm[bp]; if (m.e[i] === 0) enviarVivo({ m: 'mod', a: 'iluminar', args: { i } }); } ev.preventDefault(); }
      const lit = m.e.indexOf(1);
      if (ev.key === 'Enter' && lit >= 0) { enviarVivo({ m: 'mod', a: 'revelar', args: { i: lit } }); ev.preventDefault(); }
      if (ev.key === 'Backspace' && lit >= 0) { enviarVivo({ m: 'mod', a: 'tapar', args: { i: lit } }); ev.preventDefault(); }
    }
  });

  /* ---------------- mando MIDI ---------------- */
  const MIDI = { acc: null, aprendiendo: null, cc: {}, repintar: null, entradas: () => MIDI.acc ? [...MIDI.acc.inputs.values()].filter(i => i.state !== 'disconnected').map(i => i.name) : [], mapeos: () => !!(P && ((P.ajustes || {}).midi || []).length) };
  /* 3.17 (PL-062): si el mando se desconecta (cable, pilas), el operador lo ve: chapa en rojo arriba, aviso fijo y
     una línea en Comprobaciones. Al volver a enchufarlo, todo vuelve solo. */
  function estadoMidi(cambio) {
    const b = $('#bMidi'); if (!b) return; const usa = MIDI.mapeos() && !!MIDI.acc, ent = MIDI.entradas();
    b.style.display = usa ? '' : 'none'; if (!usa) return avisoFijo('midi', '');
    ponChip('#bMidi', ent.length ? 'bien' : 'mal', ent.length ? 'MIDI ' + ent[0] : 'MIDI desconectado');
    avisoFijo('midi', ent.length ? '' : 'El mando MIDI se ha desconectado: sus botones no hacen nada hasta que vuelva. Revisa el cable USB.');
    if (cambio && cambio.port && cambio.port.type === 'input') toast(cambio.port.state === 'disconnected' ? `Mando MIDI desconectado: ${cambio.port.name}` : `Mando MIDI conectado: ${cambio.port.name}`, cambio.port.state === 'disconnected');
    if (typeof pintaChecks === 'function') try { pintaChecks(); } catch (e) { /* el Directo aún no está pintado */ }
  }
  async function iniciarMidi(avisar) {
    if (MIDI.acc) return true;
    if (!navigator.requestMIDIAccess) { if (avisar) toast('Este navegador no permite MIDI. Usa Chrome o Edge en este ordenador (localhost).', true); return false; }
    try { MIDI.acc = await navigator.requestMIDIAccess(); } catch (e) { if (avisar) toast('No se ha dado permiso para usar MIDI', true); return false; }
    const enganchar = () => MIDI.acc.inputs.forEach(i => i.onmidimessage = alMidi);
    enganchar(); MIDI.acc.onstatechange = ev => { enganchar(); estadoMidi(ev); if (MIDI.repintar && PAGINA === 'salidas') MIDI.repintar(); };
    estadoMidi(); return true;
  }
  function alMidi(e) {
    const [st, d1, d2] = e.data, tipo = st & 0xf0, ch = (st & 15) + 1; let clave = null;
    if (tipo === 0x90 && d2 > 0) clave = `nota ${d1} · c${ch}`;
    else if (tipo === 0xB0) { const k = ch + ':' + d1, antes = MIDI.cc[k] || 0; MIDI.cc[k] = d2; if (d2 >= 64 && antes < 64) clave = `CC ${d1} · c${ch}`; }
    if (!clave || !P) return;
    if (MIDI.aprendiendo) {
      P.ajustes.midi = (P.ajustes.midi || []).filter(x => x.clave !== clave && x.atajo !== MIDI.aprendiendo.atajo);
      P.ajustes.midi.push({ clave, atajo: MIDI.aprendiendo.atajo, nombre: MIDI.aprendiendo.nombre });
      toast(`«${MIDI.aprendiendo.nombre}» → ${clave}`); MIDI.aprendiendo = null; cambiado(); if (MIDI.repintar && PAGINA === 'salidas') MIDI.repintar(); return;
    }
    const m = (P.ajustes.midi || []).find(x => x.clave === clave);
    if (m) fetch('/atajo/' + m.atajo).then(r => r.json()).then(j => { if (j.error) toast(j.error, true); }).catch(() => toast('Sin conexión con el programa', true));
  }

  /* ---------------- conexión con el programa ---------------- */
  const LIVE_CON = EC.conectar({ rol: 'control' }, msg => {
    if (msg.t === 'completo' || msg.t === 'estado' || msg.t === 'conexiones') setTimeout(pintaBarra, 0);
    if (msg.t === 'completo' && msg.ctx && msg.ctx.version && INFO.version && msg.ctx.version !== INFO.version) avisoFijo('version', `PlatóLive se ha actualizado (${INFO.version} → ${msg.ctx.version}). Recarga esta pestaña para usar la versión nueva.`, [{ t: 'Recargar ahora', clase: 'oro', f: async () => { try { await guardarYa(); } catch (e) { /* se recarga igual */ } location.reload(); } }]); // 3.17 (PL-063)
    if (msg.t === 'completo') LIVE.faltan = msg.faltan || []; // 3.17 (PL-054)
    if (msg.t === 'completo') { CTX_VER++; LIVE.ctx = msg.ctx; LIVE.estado = msg.estado; LIVE.acciones = msg.acciones || []; INFO.directo = msg.ctx && msg.ctx.episodio ? msg.ctx.episodio.id : null; pintaDirecto(); }
    else if (msg.t === 'estado') { LIVE.estado = msg.estado; LIVE.acciones = msg.acciones || []; pintaDirecto(); }
    else if (msg.t === 'mezcladores') { MEZ = msg.mezcladores; if (PAGINA === 'directo') pintaTransiciones(); }
    else if (msg.t === 'conexiones') { CONEX = msg; pintaConex(); pintaChecks(); if (PAGINA === 'directo') { pintaPulsadores(); pintaVotacion(); pintaTransiciones(); } }
    else if (msg.t === 'aviso') toast(msg.texto, msg.error || msg.nivel === 'error');
    else if (msg.t === 'sugerencias') { SUGERENCIAS = msg.lista || []; if (PAGINA === 'directo') pintaSugerencias(); }
    else if (msg.t === 'chat') { CHAT.lista.push(msg.m); if (CHAT.lista.length > 60) CHAT.lista.shift(); if (PAGINA === 'directo') pintaChatLista(); if (msg.m && msg.m.acierta && PAGINA === 'salidas') setTimeout(pintaJuegoChat, 300); }
    else if (msg.t === 'obsEstado') { OBS = msg.obs; if (PAGINA === 'directo') pintaObsDirecto(); }
    else if (msg.t === 'twitchEstado') { TWITCH = Object.assign({}, TWITCH, msg.twitch); if (PAGINA === 'directo') pintaPrediccion(); if (PAGINA === 'salidas') pintaTwitch(); }
    else if (msg.t === 'chatEstado') { CHAT.info = msg.chat; if (PAGINA === 'directo') pintaChat(); if (PAGINA === 'salidas' && UI.pintaChatAj) UI.pintaChatAj(); }
    else if (msg.t === 'fuente') { const e = P && P.episodios.find(x => x.id === msg.episodio); if (e) { if (msg.items) e.contenido.items = msg.items; e.fuente = Object.assign(e.fuente || {}, msg.fuente); if (PAGINA === 'concursos' && UI.pintaFuente) UI.pintaFuente(e.id); } }
  }, ok => { ponChip('#conex', ok ? 'bien' : 'mal', ok ? 'Conectado' : 'Sin conexión'); });

  function pedirPin() {
    return new Promise(ok => {
      modal('PIN de acceso', `<p class="ayuda">Este programa tiene PIN para los equipos que no son el ordenador del programa. Pídeselo a quien lo maneja.</p><div class="fila"><input id="pinIn" type="password" inputmode="numeric" class="crece" placeholder="PIN" autofocus><button class="rosa" id="pinOk">Entrar</button></div>`, c => {
        $('#mcerrar').style.display = 'none';
        const enviar = async () => { const r = await fetch('/api/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('#pinIn', c).value }) }); if (r.ok) { $('#mcerrar').style.display = ''; cerrarModal(); ok(); } else toast('PIN incorrecto', true); };
        $('#pinOk', c).onclick = enviar; $('#pinIn', c).onkeydown = e => { if (e.key === 'Enter') enviar(); }; $('#pinIn', c).focus();
      });
    });
  }

  /* ---------------- barra de estado, bloqueo, preferencias y paleta de comandos ---------------- */
  function pintaBarra() {
    const e = LIVE.estado, hay = !!(e && LIVE.ctx && LIVE.ctx.episodio);
    const t = $('#bTally'); t.className = 'tally' + (hay ? (e.ensayo ? ' ensayo' : ' aire') : '');
    $('span', t).textContent = hay ? (e.ensayo ? 'ENSAYO' : 'EN DIRECTO') : 'SIN EMISIÓN';
    $('#bEp').textContent = hay ? LIVE.ctx.episodio.nombre : '';
    const ns = (CONEX.salidas || []).length; ponChip('#bSal', ns ? 'bien' : (hay ? 'mal' : ''), 'Salidas'); $('#bSal b').textContent = ns;
    const nm = (CONEX.pulsadores || []).length; $('#bMov').style.display = nm ? '' : 'none'; if (nm) { ponChip('#bMov', 'bien', 'Móviles'); $('#bMov b').textContent = nm; }
    const mon = $('.monitor'); if (mon) { mon.className = 'monitor' + (hay ? (e.ensayo ? ' ensayo' : ' aire') : ''); const r = $('.rot', mon); if (r) r.textContent = hay ? (e.ensayo ? 'ENSAYO' : 'PROGRAMA') : 'SALIDA'; }
    // 3.17 (PL-047): el mezclador siempre a la vista, con texto además del color
    const mz = Object.entries(MEZ || {}).filter(([, v]) => v && v.usado), bm = $('#bMez');
    if (bm) { bm.style.display = mz.length ? '' : 'none'; if (mz.length) { const mal = mz.filter(([, v]) => v.conectado === false); ponChip('#bMez', mal.length ? 'mal' : mz.some(([, v]) => v.latenciaMs != null) ? 'bien' : 'pend', mz.map(([k, v]) => `${k === 'obs' ? 'OBS' : 'vMix'} ${v.conectado === false ? 'sin respuesta' : v.latenciaMs != null ? Math.round(v.latenciaMs) + ' ms' : 'sin medir'}`).join(' · ')); } }
    // 3.17 (PL-056): modo seguro
    const seg = !!(e && e.seguro), bs = $('#bSeg'); if (bs) { bs.classList.toggle('on', seg); bs.textContent = 'MODO SEGURO'; bs.title = seg ? 'Estás en modo seguro: clic (o F9) para salir y volver a jugar' : 'Modo seguro: deja la salida limpia al momento (solo el fondo, sin sonido) y bloquea el juego hasta salir · F9'; bs.setAttribute('aria-pressed', seg ? 'true' : 'false'); }
    document.body.classList.toggle('modo-seguro', seg);
    avisoFijo('seguro', seg ? 'MODO SEGURO: la salida está limpia (solo el fondo, sin sonido) y el juego está bloqueado.' : '', Object.assign([{ t: 'Salir del modo seguro', clase: 'oro', f: () => enviarVivo({ m: 'seguro', v: false }) }], { cerrar: false }));
    // 3.17 (PL-063): pantallas abiertas con una versión anterior del programa
    const viejas = (CONEX.salidas || []).filter(x => x.vieja); avisoFijo('pantallasViejas', viejas.length ? `${viejas.length === 1 ? 'Una pantalla sigue' : viejas.length + ' pantallas siguen'} con la versión anterior de PlatóLive (${viejas.map(x => x.salida + ' ' + (x.version || '')).join(', ')}): recárgala en vMix u OBS.` : '');
  }
  $('#bSeg') && ($('#bSeg').onclick = () => { if (!LIVE.estado) return toast('No hay ningún concurso en directo', true); enviarVivo({ m: 'seguro' }); });
  $('#bMez') && ($('#bMez').onclick = () => ir('salidas'));
  function bloquear(v) {
    document.body.classList.toggle('bloqueado', v); $('#bLock').innerHTML = I(v ? 'candado' : 'abierto') + `<span>${v ? 'Bloqueado' : 'Bloquear'}</span>`; $('#bLock').classList.toggle('pend', v);
    toast(v ? 'Controles del directo bloqueados' : 'Controles desbloqueados');
  }
  function iniciarBarra() {
    const reloj = () => { const d = new Date(); $('#bReloj').textContent = d.toLocaleTimeString('es-ES', { hour12: false }); };
    reloj(); setInterval(reloj, 1000);
    $('#bLock').innerHTML = I('abierto') + '<span>Bloquear</span>'; $('#bLock').onclick = () => bloquear(!document.body.classList.contains('bloqueado'));
    $('#bUnlock').onclick = () => bloquear(false);
    $('#bPref').innerHTML = I('ajustes'); $('#bPref').onclick = abrirPrefs;
    $('#bBuscar').onclick = abrirPaleta;
    $('#bMini').innerHTML = I('menu'); $('#bMini').onclick = () => { PREFS.navMini = !PREFS.navMini; guardarPrefs(); };
    pintaBarra();
  }
  function abrirPrefs() {
    const seg = (k, ops) => `<div class="seg" data-seg="${k}">${ops.map(([v, l]) => `<button data-v="${v}" class="${String(PREFS[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    modal('Preferencias de la interfaz', `<p class="ayuda">Se guardan en este equipo: cada operador puede tener las suyas (no cambian el proyecto ni lo que sale en vMix).</p>
      <table class="t"><tr><td style="width:200px">Aspecto</td><td>${seg('tema', [['oscuro', 'Oscuro'], ['claro', 'Claro'], ['contraste', 'Alto contraste']])}</td></tr>
      <tr><td>Densidad</td><td>${seg('densidad', [['compacta', 'Compacta'], ['normal', 'Normal'], ['tactil', 'Pantalla táctil']])}<div class="ayuda" style="margin-top:4px">Compacta: más cosas a la vista en un solo monitor. Táctil: botones grandes para tablet o pantalla táctil.</div></td></tr>
      <tr><td>Tamaño de la interfaz</td><td class="fila"><input type="range" id="prEsc" min="0.8" max="1.4" step="0.05" value="${PREFS.escala || 1}" style="width:220px"><b id="prEscV">${Math.round((PREFS.escala || 1) * 100)} %</b><button class="peq" id="prEscR">100 %</button></td></tr>
      <tr><td>Menú lateral</td><td>${seg('navMini', [[false, 'Con nombres'], [true, 'Solo iconos']])}</td></tr>
      <tr><td>Teclas en los botones</td><td>${seg('teclasEnBotones', [[true, 'Mostrar'], [false, 'Ocultar']])}</td></tr></table>
      <div class="fila" style="margin-top:12px"><span class="crece ayuda">Atajos: <kbd>Ctrl K</kbd> buscar acción · <kbd>Ctrl L</kbd> bloquear · <kbd>Alt 1…9</kbd> páginas · <kbd>?</kbd> atajos del concurso</span><button id="prRes">Volver a lo de fábrica</button></div>`, c => {
      $$('[data-seg]', c).forEach(g => $$('button', g).forEach(b => b.onclick = () => { const k = g.dataset.seg, v = b.dataset.v; PREFS[k] = v === 'true' ? true : v === 'false' ? false : v; guardarPrefs(); $$('button', g).forEach(x => x.classList.toggle('on', x === b)); }));
      $('#prEsc', c).oninput = e => { PREFS.escala = Number(e.target.value); $('#prEscV', c).textContent = Math.round(PREFS.escala * 100) + ' %'; guardarPrefs(); };
      $('#prEscR', c).onclick = () => { PREFS.escala = 1; $('#prEsc', c).value = 1; $('#prEscV', c).textContent = '100 %'; guardarPrefs(); };
      $('#prRes', c).onclick = () => { PREFS = clone(PREF_DEF); guardarPrefs(); cerrarModal(); if (PAGINA === 'directo') ir('directo'); abrirPrefs(); };
    });
  }
  // Paleta de comandos: todo lo que se puede hacer, a dos teclas (Ctrl+K)
  function comandos() {
    const L = [], e = LIVE.estado, hay = !!(e && LIVE.ctx && LIVE.ctx.plantilla), v = a => () => enviarVivo(a);
    $$('nav a').forEach(a => L.push({ g: 'Ir a', t: $('span', a).textContent, k: 'Alt ' + $('.k', a).textContent, f: () => ir(a.dataset.p) }));
    if (hay) {
      (LIVE.acciones || []).forEach(b => L.push({ g: 'Concurso', t: b.label, off: b.activo === false, f: v({ m: 'mod', a: b.id, args: {} }) }));
      L.push({ g: 'Directo', t: 'Presentar (entrada)', f: v({ m: 'presentar' }) }, { g: 'Directo', t: 'Deshacer la última acción', k: 'Ctrl Z', f: v({ m: 'deshacer' }) },
        { g: 'Directo', t: 'Escena: concurso', f: v({ m: 'escena', v: 'juego' }) }, { g: 'Directo', t: 'Escena: solo letrero', f: v({ m: 'escena', v: 'portada' }) }, { g: 'Directo', t: 'Escena: vacía', f: v({ m: 'escena', v: 'vacia' }) },
        { g: 'Directo', t: 'Pantalla completa', f: v({ m: 'diseno', v: 'completo' }) }, { g: 'Directo', t: 'Pantalla dividida', f: v({ m: 'diseno', v: 'dividido' }) },
        { g: 'Directo', t: e.marcador.visible ? 'Ocultar el marcador' : 'Mostrar el marcador', f: v({ m: 'marcador', v: !e.marcador.visible }) },
        { g: 'Directo', t: e.crono.corriendo ? 'Pausar el cronómetro' : 'Iniciar el cronómetro', f: v({ m: 'crono', a: e.crono.corriendo ? 'pausar' : 'iniciar' }) },
        { g: 'Directo', t: e.crono.visible ? 'Ocultar el cronómetro' : 'Mostrar el cronómetro', f: v({ m: 'crono', a: 'visible', v: !e.crono.visible }) },
        { g: 'Directo', t: e.ensayo ? 'Salir del modo ensayo' : 'Pasar a modo ensayo', f: v({ m: 'ensayo', v: !e.ensayo }) },
        { g: 'Directo', t: e.guias ? 'Quitar las guías' : 'Poner las guías', f: v({ m: 'guias', v: !e.guias }) },
        { g: 'Pulsadores', t: 'Armar los pulsadores', f: v({ m: 'pulsador', a: 'armar' }) }, { g: 'Pulsadores', t: 'Desarmar los pulsadores', f: v({ m: 'pulsador', a: 'desarmar' }) },
        { g: 'Pulsadores', t: 'Todos otra vez', f: v({ m: 'pulsador', a: 'reiniciar' }) },
        { g: 'Grafismo', t: e.clasificacion && e.clasificacion.visible ? 'Quitar la clasificación' : 'Mostrar la clasificación', f: v({ m: 'clasificacion', v: !(e.clasificacion && e.clasificacion.visible), modo: 'ronda' }) });
      if (LIVE.ctx.programa) L.push({ g: 'Grafismo', t: 'Clasificación del programa', f: v({ m: 'clasificacion', v: true, modo: 'programa' }) });
      (((LIVE.ctx.plantilla.escena || {}).piezas) || []).forEach(pz => L.push({ g: 'Piezas', t: (piezaVisible(pz) ? 'Quitar ' : 'Poner ') + pz.nombre, f: v({ m: 'pieza', id: pz.id }) }));
      (LIVE.ctx.episodio.jugadores || []).forEach((j, i) => L.push({ g: 'Marcador', t: 'Turno para ' + j.nombre, f: v({ m: 'turno', j: i }) }));
    }
    L.push({ g: 'Escaleta', t: 'Siguiente concurso', k: 'Av Pág', f: () => pasoEscaleta(escaleta().indexOf(INFO.directo) < 0 ? 'primero' : 'siguiente') }, { g: 'Escaleta', t: 'Concurso anterior', k: 'Re Pág', f: () => pasoEscaleta('anterior') });
    (P ? P.episodios : []).forEach(x => L.push({ g: 'Cargar', t: x.nombre, f: async () => { if (hay && INFO.directo && INFO.directo !== x.id && !confirm('Hay otro episodio en directo. ¿Cambiar?')) return; await guardarYa(); await cargarDirecto(x.id); } }));
    L.push({ g: 'Interfaz', t: document.body.classList.contains('bloqueado') ? 'Desbloquear los controles' : 'Bloquear los controles', k: 'Ctrl L', f: () => bloquear(!document.body.classList.contains('bloqueado')) },
      { g: 'Interfaz', t: 'Aspecto oscuro', f: () => { PREFS.tema = 'oscuro'; guardarPrefs(); } }, { g: 'Interfaz', t: 'Aspecto claro', f: () => { PREFS.tema = 'claro'; guardarPrefs(); } }, { g: 'Interfaz', t: 'Alto contraste', f: () => { PREFS.tema = 'contraste'; guardarPrefs(); } },
      { g: 'Interfaz', t: 'Densidad compacta', f: () => { PREFS.densidad = 'compacta'; guardarPrefs(); } }, { g: 'Interfaz', t: 'Densidad normal', f: () => { PREFS.densidad = 'normal'; guardarPrefs(); } }, { g: 'Interfaz', t: 'Botones para pantalla táctil', f: () => { PREFS.densidad = 'tactil'; guardarPrefs(); } },
      { g: 'Interfaz', t: 'Preferencias…', f: abrirPrefs }, { g: 'Interfaz', t: 'Atajos de teclado', k: '?', f: () => verAtajos() });
    return L;
  }
  let PAL = { lista: [], sel: 0 };
  const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function abrirPaleta() {
    if (!$('#paleta').classList.contains('oculto')) return cerrarPaleta();
    const todos = comandos(), inp = $('#palIn');
    const pinta = () => {
      const q = norm(inp.value).split(/\s+/).filter(Boolean), tr = x => window.T ? window.T(x) : x;
      PAL.lista = todos.filter(c => { const h = norm(tr(c.g) + ' ' + tr(c.t) + ' ' + c.g + ' ' + c.t); return q.every(w => h.includes(w)); }).slice(0, 60); PAL.sel = Math.min(PAL.sel, Math.max(0, PAL.lista.length - 1));
      $('#palL').innerHTML = PAL.lista.length ? PAL.lista.map((c, i) => `<li class="${i === PAL.sel ? 'sel' : ''}${c.off ? ' off' : ''}" data-i="${i}"><span class="g">${esc(c.g)}</span><span>${esc(c.t)}</span>${c.off ? '<small>ahora no disponible</small>' : c.k ? `<small><kbd>${esc(c.k)}</kbd></small>` : ''}</li>`).join('') : '<li class="ayuda">Nada coincide</li>';
      $$('#palL li[data-i]').forEach(li => { li.onmousemove = () => { if (PAL.sel !== +li.dataset.i) { PAL.sel = +li.dataset.i; $$('#palL li').forEach(x => x.classList.toggle('sel', x === li)); } }; li.onclick = () => ejecutar(+li.dataset.i); });
      const s = $('#palL li.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
    };
    const ejecutar = i => { const c = PAL.lista[i]; if (!c || c.off) return; cerrarPaleta(); if (document.body.classList.contains('bloqueado') && c.g !== 'Interfaz' && c.g !== 'Ir a') return toast('Los controles están bloqueados (Ctrl+L para desbloquear)', true); c.f(); };
    inp.value = ''; PAL.sel = 0; $('#paleta').classList.remove('oculto'); inp.focus(); pinta();
    inp.oninput = () => { PAL.sel = 0; pinta(); };
    inp.onkeydown = ev => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); PAL.sel = Math.min(PAL.lista.length - 1, PAL.sel + 1); pinta(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); PAL.sel = Math.max(0, PAL.sel - 1); pinta(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); ejecutar(PAL.sel); }
      else if (ev.key === 'Escape') { ev.preventDefault(); cerrarPaleta(); }
    };
  }
  function cerrarPaleta() { $('#paleta').classList.add('oculto'); }
  $('#paleta').onclick = e => { if (e.target.id === 'paleta') cerrarPaleta(); };
  addEventListener('keydown', ev => {
    const k = ev.key.toLowerCase();
    if ((ev.ctrlKey || ev.metaKey) && k === 'k') { ev.preventDefault(); abrirPaleta(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'l') { ev.preventDefault(); bloquear(!document.body.classList.contains('bloqueado')); return; }
    if (ev.altKey && /^[1-9]$/.test(ev.key) && !SOLO_DIRECTO) { const a = $$('nav a')[Number(ev.key) - 1]; if (a) { ev.preventDefault(); ir(a.dataset.p); } return; }
    if (ev.key === 'Escape' && !$('#modal').classList.contains('oculto') && $('#mcerrar').style.display !== 'none') cerrarModal();
  }, true);

  /* ================= 3.0: licencia, chat en directo, IA, clasificación y piezas ================= */
  function pintaEdicion() {
    const L = INFO.licencia || {}, el = $('#bEdi'); if (!el) return;
    el.textContent = L.edicion === 'prueba' ? `Prueba · ${L.diasPrueba} d` : L.nombre || ''; el.className = 'edi' + (L.pro && L.edicion !== 'prueba' ? ' pro' : '');
    el.title = L.edicion === 'gratis' ? 'Edición Gratis: marca de agua en la salida y sin chat, IA, pantalla del recinto ni piezas propias' : L.titular ? 'Licencia de ' + L.titular : '';
  }
  async function tarjetasPro() {
    const lc = $('#licCard'); if (!lc) return;
    const pintaLic = async () => {
      const L = await api('/api/licencia'); INFO.licencia = L; pintaEdicion();
      lc.innerHTML = `<h2 style="margin-top:0">Licencia</h2>
        <div class="lic ${L.pro && L.edicion !== 'prueba' ? 'pro' : ''}"><div class="crece"><b>PlatóLive ${esc(L.nombre)}</b><div class="ayuda">${L.edicion === 'prueba' ? `Te quedan ${L.diasPrueba} días de prueba con todas las funciones.` : L.edicion === 'gratis' ? 'Todo funciona, con una marca de agua discreta en la salida. Chat en directo, IA, pantalla del recinto y piezas propias son Pro.' : `${L.titular ? esc(L.titular) + ' · ' : ''}${L.caduca ? 'válida hasta el ' + new Date(L.caduca).toLocaleDateString() : 'sin caducidad'}`}</div>${L.error ? `<div class="ayuda" style="color:var(--pgm)">${esc(L.error)}</div>` : ''}</div></div>
        <div class="fila"><input id="licIn" class="crece" placeholder="PL1-…" autocomplete="off"><button class="rosa" id="licOk">Activar</button>${L.pro && L.edicion !== 'prueba' ? '<button id="licQ">Quitar</button>' : ''}</div>
        <p class="ayuda">La clave se comprueba en este ordenador, sin internet. Compra o renueva tu licencia en la web de PlatóLive.</p>`;
      $('#licOk', lc).onclick = async () => { const r = await api('/api/licencia', { method: 'POST', body: { clave: $('#licIn', lc).value } }); if (r.error) return toast(r.error, true); toast('Licencia activada: ' + r.nombre); pintaLic(); };
      if ($('#licQ', lc)) $('#licQ', lc).onclick = async () => { if (!confirm('¿Quitar la licencia de este ordenador?')) return; await api('/api/licencia', { method: 'POST', body: { clave: '' } }); pintaLic(); };
    };
    pintaLic();
    const cc = $('#chatCard');
    const pintaChatAj = async () => {
      const r = await api('/api/chat'), a = r.ajustes || {}; CHAT.info = r;
      const est = x => x.conectado ? '<span class="tag vivo">conectado</span>' : x.activo ? '<span class="tag">conectando…</span>' : '';
      cc.innerHTML = `<h2 style="margin-top:0">Chat en directo (Twitch, YouTube y Kick)</h2>
        <p class="ayuda">Leer el chat de Twitch y de Kick es gratis en todas las ediciones. YouTube necesita Pro. Se pueden conectar los tres a la vez.</p>
        <p class="ayuda">El público vota escribiendo <b>A</b>, <b>B</b>, <b>C</b>… (o 1, 2, 3) en el chat mientras la votación está abierta. Cada persona cuenta una vez, igual que en el móvil. Los mensajes pueden salir en pantalla con la pieza «Chat» del editor visual.</p>
        <h3>Twitch ${est(r.twitch)}</h3><div class="fila"><input id="chTw" class="crece" placeholder="Nombre del canal" value="${esc(a.canal || '')}"><button class="rosa" id="chTwB">${r.twitch.activo ? 'Desconectar' : 'Conectar'}</button></div>${r.twitch.error ? `<p class="ayuda" style="color:var(--pgm)">${esc(r.twitch.error)}</p>` : ''}
        <h3>YouTube ${est(r.youtube)}</h3><div class="fila"><input id="chYt" class="crece" placeholder="Dirección del directo (youtube.com/watch?v=… o /live/…)" value="${esc(a.video || '')}"><button class="rosa" id="chYtB">${r.youtube.activo ? 'Desconectar' : 'Conectar'}</button></div>
        <div class="fila" style="margin-top:6px"><input id="chYk" class="crece" type="password" placeholder="Clave de la API de YouTube Data v3" value="${esc(a.ytClave || '')}"></div>${r.youtube.error ? `<p class="ayuda" style="color:var(--pgm)">${esc(r.youtube.error)}</p>` : ''}
        <h3>Kick ${est(r.kick || {})}</h3><div class="fila"><input id="chKi" class="crece" placeholder="Nombre del canal de Kick" value="${esc(a.kick || '')}"><input id="chKs" placeholder="Nº de sala (si hace falta)" value="${esc(a.kickSala || '')}" style="width:190px"><button class="rosa" id="chKiB">${(r.kick || {}).activo ? 'Desconectar' : 'Conectar'}</button></div>${(r.kick || {}).error ? `<p class="ayuda" style="color:var(--pgm)">${esc(r.kick.error)}</p>` : ''}
        <p class="ayuda">La clave de YouTube se crea gratis en Google Cloud Console (APIs → YouTube Data API v3 → Credenciales).</p>
        <div class="fila"><label class="ch"><input type="checkbox" id="chVo" ${a.votos ? 'checked' : ''}> Contar los votos del chat</label><label class="ch"><input type="checkbox" id="chPa" ${a.pantalla ? 'checked' : ''}> Mensajes en pantalla</label><span class="crece"></span><button class="peq" id="chPr">Mensaje de prueba</button></div>`;
      const post = async b => { const x = await api('/api/chat', { method: 'POST', body: b }); if (x.error) toast(x.error, true); pintaChatAj(); };
      $('#chTwB', cc).onclick = () => post(r.twitch.activo ? { accion: 'pararTwitch' } : { accion: 'twitch', canal: $('#chTw', cc).value });
      $('#chYtB', cc).onclick = () => post(r.youtube.activo ? { accion: 'pararYoutube' } : { accion: 'youtube', video: $('#chYt', cc).value, ytClave: $('#chYk', cc).value });
      $('#chKiB', cc).onclick = () => post((r.kick || {}).activo ? { accion: 'pararKick' } : { accion: 'kick', canal: $('#chKi', cc).value, sala: $('#chKs', cc).value });
      $('#chVo', cc).onchange = e => post({ votos: e.target.checked }); $('#chPa', cc).onchange = e => post({ pantalla: e.target.checked });
      $('#chPr', cc).onclick = () => post({ accion: 'prueba', nombre: 'Prueba', texto: '¡Hola desde el chat! A' });
    };
    UI.pintaChatAj = pintaChatAj; pintaChatAj();
    pintaJuegoChat(); pintaTwitch(); pintaComunidad(); pintaObs();
    const ic = $('#iaCard'), ia = await api('/api/ia');
    ic.innerHTML = `<h2 style="margin-top:0">Inteligencia artificial <span class="tag">Pro</span></h2><p class="ayuda">Para «Concursos → Preguntas y jugadores → Generar con IA»: escribe preguntas, paneles o el rosco a partir de un tema o de un texto (un artículo, unos apuntes). Usa tu propia clave; el contenido se revisa antes de añadirlo.</p>
      <div class="fila"><select id="iaPr">${Object.entries(ia.proveedores).map(([k, v]) => `<option value="${k}" ${ia.proveedor === k ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select><input id="iaMo" class="crece" placeholder="Modelo (vacío: ${esc(ia.proveedores[ia.proveedor].modelo)})" value="${esc(ia.modelo)}"></div>
      <div class="fila" style="margin-top:6px"><input id="iaCl" class="crece" type="password" placeholder="Clave de API" value="${esc(ia.clave)}"><button class="rosa" id="iaGu">Guardar</button></div>`;
    $('#iaGu', ic).onclick = async () => { const r = await api('/api/ia', { method: 'POST', body: { proveedor: $('#iaPr', ic).value, modelo: $('#iaMo', ic).value, clave: $('#iaCl', ic).value } }); if (r.error) return toast(r.error, true); toast('Guardado'); };
  }
  // Generador con IA: pide tema, cantidad y nivel; enseña lo generado para elegir qué filas añadir
  function generarIA(modulo, d, añadir) {
    modal('Generar contenido con IA', `<p class="ayuda">Para «${esc(d.nombre)}». Revisa siempre los datos antes de emitir.</p>
      <label class="c">Tema<input id="gTe" placeholder="Cine de los 90, la historia de tu ciudad, fútbol…"></label>
      <div class="fila"><label class="c">Filas<input id="gN" type="number" min="1" max="40" value="${modulo === 'rosco' ? (window.IDIOMA === 'en' ? 26 : 27) : modulo === 'tablero' ? 25 : 8}" style="width:90px"></label><label class="c">Dificultad<select id="gNi"><option value="fácil">Fácil</option><option value="media" selected>Media</option><option value="difícil">Difícil</option></select></label><label class="c">Idioma<select id="gId"><option value="es">Español</option><option value="en" ${window.IDIOMA === 'en' ? 'selected' : ''}>English</option></select></label></div>
      <details><summary style="cursor:pointer;color:var(--oro)">Basar en un texto (opcional)</summary><textarea id="gTx" rows="6" placeholder="Pega aquí un artículo, una nota de prensa o unos apuntes: las preguntas saldrán solo de ahí." style="width:100%;margin-top:6px"></textarea></details>
      <div class="fila" style="margin-top:10px"><button class="rosa" id="gGo">${I('estrella')} Generar</button><span class="ayuda crece" id="gEst"></span></div><div id="gRes"></div>`, c => {
      $('#gTe', c).focus();
      $('#gGo', c).onclick = async () => {
        $('#gGo', c).disabled = true; $('#gEst', c).textContent = 'Escribiendo… (puede tardar un minuto)'; $('#gRes', c).innerHTML = '';
        const r = await api('/api/ia/generar', { method: 'POST', body: { modulo, tema: $('#gTe', c).value, n: Number($('#gN', c).value), nivel: $('#gNi', c).value, idioma: $('#gId', c).value, texto: $('#gTx', c).value } }).catch(e => ({ error: e.message }));
        $('#gGo', c).disabled = false; $('#gEst', c).textContent = '';
        if (r.error) { $('#gEst', c).textContent = r.error; return; }
        const cols = d.campos.filter(x => x.tipo !== 'imagen');
        $('#gRes', c).innerHTML = `<div class="ia-prev"><table class="t"><tr><th></th>${cols.map(x => `<th>${esc(x.label)}</th>`).join('')}</tr>${r.items.map((it, i) => `<tr><td><input type="checkbox" data-gi="${i}" checked></td>${cols.map(x => `<td>${esc(it[x.k])}</td>`).join('')}</tr>`).join('')}</table></div><div class="fila"><button class="rosa" id="gAdd">Añadir las marcadas</button><button id="gOtra">Generar otras</button></div>`;
        $('#gAdd', c).onclick = () => { const sel = $$('[data-gi]', c).filter(x => x.checked).map(x => r.items[+x.dataset.gi]); añadir(sel); cerrarModal(); toast(`${sel.length} filas añadidas`); };
        $('#gOtra', c).onclick = () => $('#gGo', c).click();
      };
    });
  }
  /* «El chat juega»: el chat adivina las respuestas y tiene su propio ranking */
  async function pintaJuegoChat() {
    const c = $('#jgCard'); if (!c) return;
    const r = await api('/api/chatjuego'), a = r.ajustes || {};
    c.innerHTML = `<h2 style="margin-top:0">El chat juega</h2>
      <p class="ayuda">El público escribe la respuesta en el chat. Si un mensaje coincide con la respuesta, te aparece en el Directo como «¿Acierto del chat?»: al darlo por bueno se resuelve la prueba, sale su nombre en pantalla y suma puntos en el ranking del chat. El programa nunca lo da por bueno solo. Los concursantes del plató no reciben esos puntos. Funciona en ${r.modulos ? r.modulos.length : 17} concursos de respuesta escrita (rosco, ahorcado, pistas, zoom, Top 10, 100 personas dijeron…).</p>
      <div class="fila"><label class="ch"><input type="checkbox" id="jgOn" ${a.adivina ? 'checked' : ''}> El chat puede adivinar</label><label class="ch"><input type="checkbox" id="jgTo" ${a.tolerante !== false ? 'checked' : ''}> Perdonar una errata en respuestas largas</label><label class="c">Puntos por acierto<input id="jgPt" type="number" min="0" max="1000" value="${Number(a.puntos) || 0}" style="width:90px"></label></div>
      <h3>Ranking del chat <span class="tag">${r.total} personas</span></h3>
      <div class="rk-tabla">${(r.top || []).slice(0, 10).map((x, i) => `<div><b>${i + 1}</b><span style="color:${esc(x.c || 'inherit')}">${esc(x.n)}</span><span class="ayuda">${x.a} ${x.a === 1 ? 'acierto' : 'aciertos'}</span><b>${x.p}</b></div>`).join('') || '<span class="ayuda">Todavía nadie ha acertado desde el chat.</span>'}</div>
      <div class="fila" style="margin-top:8px"><button class="peq" id="jgCsv">Exportar CSV</button><button class="peq" id="jgRe">Empezar temporada nueva</button><span class="crece"></span><button class="peq" id="jgPr">Probar un acierto</button></div>
      <p class="ayuda">Atajo para Stream Deck: <code>/atajo/rankingchat</code> enseña u oculta el ranking en pantalla.</p>`;
    const post = async b => { const x = await api('/api/chatjuego', { method: 'POST', body: b }); if (x.error) toast(x.error, true); pintaJuegoChat(); };
    $('#jgCsv', c).onclick = () => { location.href = '/api/chatjuego/ranking.csv'; };
    $('#jgOn', c).onchange = e => post({ adivina: e.target.checked }); $('#jgTo', c).onchange = e => post({ tolerante: e.target.checked });
    $('#jgPt', c).onchange = e => post({ puntos: Number(e.target.value) });
    $('#jgRe', c).onclick = () => { if (confirm('¿Borrar el ranking del chat y empezar de cero?')) post({ accion: 'reiniciarRanking' }); };
    $('#jgPr', c).onclick = async () => {
      const resp = prompt('Escribe la respuesta como lo haría alguien del chat (tiene que ser la correcta de la prueba que está en directo). Te aparecerá en el Directo para confirmarla:'); if (!resp) return;
      await api('/api/chat', { method: 'POST', body: { accion: 'prueba', nombre: 'Prueba', texto: resp } }); setTimeout(pintaJuegoChat, 400);
    };
  }
  /* Juegos del chat en el Directo: sorteo, apuesta con monedas, «Último en pie» y meta */
  const postCom = async b => { const x = await api('/api/comunidad', { method: 'POST', body: b }); if (x.error) toast(x.error, true); return x; };
  function pintaJuegosChat() {
    const c = $('#dJue'); if (!c) return; const e = LIVE.estado || {}, ch = e.chat || {}, So = ch.sorteo, A = ch.apuesta, V = ch.superv, M = ch.meta, ctx = LIVE.ctx || {};
    const esPreg = ctx.plantilla && ctx.plantilla.modulo === 'preguntas';
    const sorteo = So && So.abierto ? `<div class="fila"><span class="crece"><b>${esc(So.titulo)}</b> · <span class="tag vivo">${So.n} participantes</span></span><button class="peq" data-co="sorteo:cerrar">Cerrar</button><button class="peq rosa" data-co="sorteo:sacar">Sacar ganador</button></div>`
      : So && So.ganador ? `<div class="fila"><span class="crece">Gana <b>${esc(So.ganador.n)}</b></span><button class="peq" data-co="sorteo:sacar">Sacar otro</button><button class="peq" data-co="sorteo:ocultar">Quitar de pantalla</button></div>`
      : `<div class="fila"><input id="jSoT" class="crece" placeholder="Qué se sortea" maxlength="80"><input id="jSoC" type="number" min="0" placeholder="Coste" title="Monedas para entrar (0 = gratis)" style="width:90px"><label class="ch"><input type="checkbox" id="jSoS"> Solo subs</label><button class="peq rosa" data-co="sorteo:abrir">Abrir</button></div>`;
    const enMarcha = A && A.visible && !A.abierta && A.ganadora < 0;
    const apuesta = A && A.abierta ? `<div class="fila"><span class="crece"><b>${esc(A.titulo)}</b> · ${A.opciones.map(o => `${esc(o.t)} ${o.total}`).join(' · ')}</span><button class="peq rosa" data-co="apuesta:cerrar">Cerrar apuestas</button></div>`
      : enMarcha ? `<div class="fila"><span class="crece"><b>${esc(A.titulo)}</b> · bote ${A.bote}</span>${A.opciones.map((o, i) => `<button class="peq" data-co="apuesta:resolver:${i}">Gana «${esc(o.t)}»</button>`).join('')}<button class="peq" data-co="apuesta:cancelar">Cancelar</button></div>`
      : A && A.visible ? `<div class="fila"><span class="crece">Ganó <b>${esc((A.opciones[A.ganadora] || {}).t || '')}</b></span><button class="peq" data-co="apuesta:ocultar">Quitar de pantalla</button></div>`
      : `<div class="fila"><input id="jApT" class="crece" placeholder="¿Lo acertará?" maxlength="80"><input id="jApO" placeholder="Sí, No" style="width:150px" title="Opciones separadas por comas (2 a 4)"><button class="peq rosa" data-co="apuesta:abrir">Abrir</button></div>`;
    const fase = V ? V.fase : 'off';
    const ultimo = !esPreg && fase === 'off' ? '<p class="ayuda">Carga un episodio de «Preguntas con opciones» para jugarlo.</p>'
      : fase === 'off' ? `<div class="fila"><span class="crece ayuda">El chat se apunta y responde A, B, C o D. Quien falla queda fuera al revelar la respuesta.</span><button class="peq rosa" data-co="superv:inscripcion">Abrir inscripción</button></div>`
      : fase === 'inscripcion' ? `<div class="fila"><span class="crece"><span class="tag vivo">${V.vivos} apuntados</span></span><button class="peq rosa" data-co="superv:empezar">Empezar</button><button class="peq" data-co="superv:ocultar">Cancelar</button></div>`
      : fase === 'jugando' ? `<div class="fila"><span class="crece">Quedan <b>${V.vivos}</b> de ${V.total} · ronda ${V.ronda + 1} · ${V.respondido} han respondido</span><button class="peq" data-co="superv:terminar">Terminar</button></div>`
      : `<div class="fila"><span class="crece">${V.ganador ? `Gana <b>${esc(V.ganador)}</b>` : `Quedan ${V.vivos}`}</span><button class="peq" data-co="superv:ocultar">Quitar de pantalla</button></div>`;
    const meta = `<div class="fila"><label class="ch crece"><input type="checkbox" id="jMeV" ${M && M.visible ? 'checked' : ''}> ${esc((M && M.titulo) || 'Meta')} ${M ? `<b>${M.actual} / ${M.objetivo}</b>` : ''}</label><button class="peq" data-co="meta:-1">−1</button><button class="peq" data-co="meta:1">+1</button></div>`;
    c.innerHTML = `<h2 style="margin-top:0">Juegos del chat</h2><h3>Sorteo</h3>${sorteo}<h3>Apuesta con monedas</h3>${apuesta}<h3>Último en pie</h3>${ultimo}<h3>Meta</h3>${meta}<p class="ayuda" style="margin-top:8px">Se configuran en <a href="#salidas">Salidas y mezclador → Comunidad del chat</a>.</p>`;
    c.onclick = async ev => {
      const b = ev.target.closest('[data-co]'); if (!b) return; const [q, a, i] = b.dataset.co.split(':');
      if (q === 'sorteo') return postCom({ accion: 'sorteo', a, titulo: ($('#jSoT', c) || {}).value || 'Sorteo', coste: Number(($('#jSoC', c) || {}).value) || 0, soloSubs: !!($('#jSoS', c) || {}).checked });
      if (q === 'apuesta') return postCom({ accion: 'apuesta', a, i: Number(i), titulo: ($('#jApT', c) || {}).value || '¿Lo acertará?', opciones: String(($('#jApO', c) || {}).value || 'Sí, No').split(',') });
      if (q === 'superv') return postCom({ accion: 'superv', a });
      if (q === 'meta') return api('/atajo/meta/sumar/' + a);
    };
    const mv = $('#jMeV', c); if (mv) mv.onchange = () => api('/atajo/meta/' + (mv.checked ? 'on' : 'off'));
  }
  /* Comunidad del chat (ajustes): monedas, comandos, tienda, mensajes programados y meta */
  function editorLista(cont, filas, cols, nueva) {
    const fila = (r, i) => `<div class="fila cm-fila">${cols.map(([k, ph, w, tipo, lista]) => `<input data-k="${k}" ${lista ? `list="${lista}"` : ''} ${tipo === 'n' ? 'type="number" min="0"' : ''} placeholder="${esc(ph)}" title="${esc(ph)}" value="${esc(r[k] ?? '')}" ${w ? `style="width:${w}px"` : 'class="crece"'}>`).join('')}<button class="peq" data-quita title="Quitar">${I('papelera')}</button></div>`;
    cont.innerHTML = `<div class="cm-l">${filas.map(fila).join('')}</div><button class="peq" data-anade>${I('mas')} Añadir</button>`;
    cont.onclick = e => { if (e.target.closest('[data-quita]')) e.target.closest('.cm-fila').remove(); if (e.target.closest('[data-anade]')) $('.cm-l', cont).insertAdjacentHTML('beforeend', fila(nueva, 0)); };
    return () => $$('.cm-fila', cont).map(f => Object.fromEntries(cols.map(([k, , , tipo]) => { const v = $(`[data-k="${k}"]`, f).value; return [k, tipo === 'n' ? Number(v) || 0 : v]; })));
  }
  async function pintaComunidad() {
    const c = $('#comCard'); if (!c) return;
    const r = await api('/api/comunidad'), a = r.ajustes, M = a.meta || {};
    const num = (k, t, w = 80) => `<label class="c">${t}<input type="number" min="0" data-a="${k}" value="${Number(a[k]) || 0}" style="width:${w}px"></label>`;
    c.innerHTML = `<h2 style="margin-top:0">Comunidad del chat</h2>
      <p class="ayuda">Lo que hacen los bots de Twitch (monedas, comandos, tienda, sorteos, apuestas y metas), pero dentro del concurso y a la vez en Twitch, YouTube y Kick. Si conectas tu cuenta de Twitch, PlatóLive contesta en el chat de Twitch. Las respuestas para YouTube y Kick se ven en el panel del chat del Directo.</p>
      <div class="fila"><label class="c">Nombre de la moneda<input data-a="moneda" value="${esc(a.moneda)}" style="width:140px"></label><label class="c">Prefijo<input data-a="prefijo" value="${esc(a.prefijo)}" style="width:60px"></label><label class="ch"><input type="checkbox" data-a="responder" ${a.responder ? 'checked' : ''}> Contestar en el chat</label></div>
      <h3>Cómo se ganan</h3><div class="fila" style="flex-wrap:wrap">${num('porMensaje', 'Por escribir')}${num('cadaSeg', 'Cada (s)')}${num('porVoto', 'Por votar')}${num('porAcierto', 'Por acertar')}${num('porSub', 'Por suscribirse')}${num('porBit', 'Por bit')}${num('porSeguir', 'Por seguir')}${num('inicial', 'Al llegar')}</div>
      <h3>Comandos propios</h3><p class="ayuda">Comandos con respuesta fija, como en los bots. <code>{usuario}</code> y <code>{monedas}</code> se cambian solos. Los fijos son ${esc(a.prefijo)}monedas, ${esc(a.prefijo)}top, ${esc(a.prefijo)}tienda, ${esc(a.prefijo)}participar, ${esc(a.prefijo)}apostar y ${esc(a.prefijo)}jugar. Los moderadores tienen además ${esc(a.prefijo)}dar usuario 100.</p><div id="cmC"></div>
      <h3>Tienda</h3><p class="ayuda">El chat gasta monedas en cosas que pasan en el plató. Cada fila lleva el comando, el nombre que sale en pantalla, el coste, la acción y la espera en segundos entre canjes. La acción es una orden de atajo: <code>sfx/aplausos</code>, <code>crono/pausar</code>, <code>comodin/0/50%3A50</code>, <code>alerta/Hola</code>…</p><div id="cmT"></div>
      <h3>Mensajes programados</h3><p class="ayuda">Se escriben en el chat de Twitch cada X minutos, solo si el chat se ha movido desde el anterior.</p><div id="cmP"></div>
      <h3>Meta</h3><div class="fila" style="flex-wrap:wrap"><label class="ch"><input type="checkbox" id="cmMa" ${M.activa ? 'checked' : ''}> En pantalla</label><select id="cmMt">${[['subs', 'Suscripciones'], ['bits', 'Bits'], ['seguidores', 'Seguidores'], ['raids', 'Raids'], ['manual', 'A mano']].map(([k, t]) => `<option value="${k}" ${M.tipo === k ? 'selected' : ''}>${t}</option>`).join('')}</select><input id="cmMn" class="crece" value="${esc(M.titulo || '')}" placeholder="Título"><label class="c">Llevamos<input id="cmMc" type="number" min="0" value="${Number(M.actual) || 0}" style="width:90px"></label><label class="c">Objetivo<input id="cmMo" type="number" min="1" value="${Number(M.objetivo) || 1}" style="width:90px"></label></div>
      <div class="fila" style="margin-top:10px"><button class="rosa" id="cmGu">Guardar</button></div>
      <h3>Quién tiene más ${esc(a.moneda)} <span class="tag">${r.total} personas</span></h3>
      <div class="rk-tabla">${r.top.slice(0, 10).map((x, i) => `<div><b>${i + 1}</b><span style="color:${esc(x.c || 'inherit')}">${esc(x.n)}</span><span class="ayuda">${esc(x.k.split(':')[0])}</span><b>${x.m}</b></div>`).join('') || '<span class="ayuda">Aún nadie tiene monedas.</span>'}</div>
      <div class="fila" style="margin-top:8px"><button class="peq" id="cmCsv">Exportar CSV</button><button class="peq" id="cmRe">Poner todas a cero</button></div>`;
    const leeC = editorLista($('#cmC', c), a.comandos || [], [['cmd', 'comando', 130], ['texto', 'Respuesta']], { cmd: '', texto: '' });
    const leeT = editorLista($('#cmT', c), a.tienda || [], [['cmd', 'comando', 110], ['nombre', 'Nombre en pantalla'], ['coste', 'Coste', 80, 'n'], ['hacer', 'Acción (sfx/aplausos)'], ['espera', 'Espera s', 80, 'n']], { cmd: '', nombre: '', coste: 50, hacer: 'sfx/aplausos', espera: 20 });
    const leeP = editorLista($('#cmP', c), a.programados || [], [['texto', 'Mensaje'], ['minutos', 'Minutos', 80, 'n']], { texto: '', minutos: 15 });
    $('#cmGu', c).onclick = async () => {
      const aj = {}; $$('[data-a]', c).forEach(i => aj[i.dataset.a] = i.type === 'checkbox' ? i.checked : i.value);
      Object.assign(aj, { comandos: leeC(), tienda: leeT(), programados: leeP(), meta: { activa: $('#cmMa', c).checked, tipo: $('#cmMt', c).value, titulo: $('#cmMn', c).value, actual: Number($('#cmMc', c).value), objetivo: Number($('#cmMo', c).value) } });
      const x = await postCom({ ajustes: aj }); if (!x.error) { toast('Guardado'); pintaComunidad(); }
    };
    $('#cmCsv', c).onclick = () => { location.href = '/api/comunidad/monedas.csv'; };
    $('#cmRe', c).onclick = async () => { if (confirm('¿Poner a cero las monedas de todo el mundo?')) { await postCom({ accion: 'reiniciarMonedas' }); pintaComunidad(); } };
  }
  /* Mezclador del proyecto: vmix, obs, ambos o ninguno (los proyectos de antes son de vMix) */
  const mezcladorP = () => { const x = P && P.ajustes && P.ajustes.mezclador; return ['vmix', 'obs', 'ambos', 'ninguno'].includes(x) ? x : 'vmix'; };
  const usaVmix = () => ['vmix', 'ambos'].includes(mezcladorP()), usaObs = () => ['obs', 'ambos'].includes(mezcladorP());
  /* OBS Studio */
  let OBS = null;
  const EVENTOS_AUTO = [['pulsado', 'Alguien pulsa'], ['acierto', 'Acierto'], ['fallo', 'Fallo'], ['correcta', 'Respuesta correcta revelada'], ['cambio', 'Siguiente prueba'], ['tiempoFin', 'Se acaba el tiempo'], ['chatAcierta', 'Acierta alguien del chat'], ['alerta', 'Aviso de Twitch (bits, subs, raid…)'], ['votacionAbierta', 'Se abre una votación'], ['votacionCerrada', 'Se cierra una votación'], ['sorteoGanador', 'Sale el ganador del sorteo'], ['apuestaResuelta', 'Se resuelve una apuesta'], ['supervGanan', 'Hay último en pie'], ['metaLograda', 'Se consigue la meta'], ['rankingChatEntra', 'Entra el ranking del chat'], ['clasificacionEntra', 'Entra la clasificación']];
  const postObs = async b => { const x = await api('/api/obs', { method: 'POST', body: b }); if (x.error) toast(x.error, true); else OBS = x; return x; };
  async function pintaObs() {
    const c = $('#obsCard'); if (!c) return;
    const o = OBS = await api('/api/obs');
    c.innerHTML = `<h2 style="margin-top:0">OBS Studio ${o.conectado ? `<span class="tag vivo">conectado${o.version ? ' · ' + esc(o.version) : ''}</span>` : ''}</h2>
      <p class="ayuda">PlatóLive cambia escenas de OBS, muestra u oculta fuentes, guarda repeticiones y añade sus salidas como fuentes de navegador en un clic. En OBS: <b>Herramientas → Ajustes del servidor WebSocket</b>, marca «Activar servidor WebSocket» y copia la contraseña.</p>
      <div class="fila"><input id="obH" value="${esc(o.host)}" placeholder="127.0.0.1" style="width:150px" title="Ordenador de OBS"><input id="obP" type="number" value="${o.puerto}" style="width:90px" title="Puerto"><input id="obC" type="password" class="crece" placeholder="${o.hayClave ? 'Contraseña guardada' : 'Contraseña del servidor WebSocket'}" autocomplete="off"><button class="rosa" id="obB">${o.auto ? 'Desconectar' : 'Conectar'}</button></div>
      ${o.error && !o.conectado ? `<p class="ayuda" style="color:var(--pgm)">${esc(o.error)}</p>` : ''}
      ${o.conectado ? `<h3>Añadir PlatóLive a OBS</h3><div class="fila" style="flex-wrap:wrap"><select id="obE">${o.escenas.map(n => `<option ${n === o.escena ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><label class="ch"><input type="checkbox" id="obSc" checked> Grafismo transparente (encima del juego o la cámara)</label><label class="ch"><input type="checkbox" id="obSp"> Concurso completo (con fondo)</label><button class="peq rosa" id="obA">Añadir a la escena</button></div>
        <p class="ayuda">Crea fuentes de navegador de 1920×1080 con el audio por OBS. Si ya existen, solo las actualiza.</p>` : ''}
      <h3>Automatizaciones</h3><p class="ayuda">Cuando pasa algo en el concurso o en el chat, PlatóLive ejecuta una orden de atajo: <code>obs/escena/Cámara</code>, <code>obs/fuente/*/Confeti/on</code> (<code>*</code> es la escena actual), <code>obs/repeticion</code>, <code>obs/grabar/on</code>, <code>sfx/aplausos</code>… El retardo va en milisegundos. En modo ensayo no se disparan.</p>
      <datalist id="evLista">${EVENTOS_AUTO.map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</datalist>
      <div id="obR"></div><div class="fila" style="margin-top:6px"><button class="peq rosa" id="obG">Guardar automatizaciones</button><span class="crece"></span><input id="obT" placeholder="obs/escena/Cámara" style="width:220px"><button class="peq" id="obPr">Probar orden</button></div>`;
    const leeR = editorLista($('#obR', c), o.automatizaciones || [], [['evento', 'Cuando (evento)', 220, '', 'evLista'], ['hacer', 'Orden (obs/escena/Cámara)'], ['retardo', 'Retardo ms', 100, 'n']], { evento: 'acierto', hacer: 'obs/escena/', retardo: 0 });
    $('#obB', c).onclick = async () => { const b = o.auto ? { accion: 'desconectar' } : { accion: 'conectar', host: $('#obH', c).value, puerto: Number($('#obP', c).value), clave: $('#obC', c).value || null }; await postObs(b); pintaObs(); };
    if ($('#obA', c)) $('#obA', c).onclick = async () => { const sal = []; if ($('#obSc', c).checked) sal.push('capa'); if ($('#obSp', c).checked) sal.push('principal'); if (!sal.length) return toast('Elige al menos una salida', true); const x = await postObs({ accion: 'anadir', escena: $('#obE', c).value, salidas: sal }); if (!x.error) toast('Añadido a OBS: ' + x.hechas.join(', ')); };
    $('#obG', c).onclick = async () => { const x = await postObs({ automatizaciones: leeR() }); if (!x.error) toast('Automatizaciones guardadas'); };
    $('#obPr', c).onclick = async () => { const ord = $('#obT', c).value.trim(); if (!ord) return; const x = /^\/?(atajo\/)?obs\//.test(ord) ? await postObs({ accion: 'orden', orden: ord }) : await api('/atajo/' + ord.replace(/^\/?(atajo\/)?/, '')); if (!x.error) toast('Hecho'); else toast(x.error, true); };
  }
  function pintaObsDirecto() {
    const c = $('#dObs'); if (!c) return;
    const tj = c.closest('[data-panel]') || c; tj.style.display = usaObs() ? '' : 'none'; if (!usaObs()) return;
    if (!OBS) { api('/api/obs').then(o => { OBS = o; pintaObsDirecto(); }).catch(() => { /* sin respuesta: se vuelve a intentar en el siguiente ciclo */ }); return; }
    const o = OBS;
    c.innerHTML = !o.conectado ? `<h2 style="margin-top:0">OBS</h2><p class="ayuda">${o.auto ? esc(o.error || 'Conectando con OBS…') : 'Conecta OBS en <a href="#salidas">Salidas y mezclador → OBS Studio</a> para cambiar escenas desde aquí.'}</p>`
      : `<h2 style="margin-top:0">OBS <span class="tag vivo">${esc(o.escena)}</span></h2><div class="obs-esc">${o.escenas.map(n => `<button class="peq${n === o.escena ? ' on' : ''}" data-esc="${esc(n)}">${esc(n)}</button>`).join('')}</div>
        <div class="fila" style="margin-top:8px"><button class="peq" data-or="repeticion">Guardar repetición</button><button class="peq" data-or="grabar/on">Grabar</button><button class="peq" data-or="grabar/off">Parar grabación</button></div>`;
    c.onclick = async e => {
      const b = e.target.closest('[data-esc],[data-or]'); if (!b) return;
      const ord = b.dataset.esc !== undefined ? 'escena/' + encodeURIComponent(b.dataset.esc) : b.dataset.or;
      const x = await api('/atajo/obs/' + ord); if (x.error) toast(x.error, true);
    };
  }
  /* Cuenta de Twitch del streamer: encuestas, predicciones, puntos de canal, bits, subs y raids */
  const TW_CUANDO = { recompensa: 'Canjean una recompensa de puntos de canal', bits: 'Mandan bits', sub: 'Alguien se suscribe', regalo: 'Regalan suscripciones', raid: 'Llega una raid' };
  async function pintaTwitch() {
    const c = $('#twCard'); if (!c) return;
    const t = await api('/api/twitch'); TWITCH = t;
    const reglas = t.reglas || [];
    c.innerHTML = `<h2 style="margin-top:0">Cuenta de Twitch <span class="tag">Pro</span> ${t.conectado ? `<span class="tag vivo">${esc(t.login)}</span>` : ''}${t.conectado && t.eventos ? ' <span class="tag vivo">eventos</span>' : ''}</h2>
      <p class="ayuda">Con tu cuenta conectada, PlatóLive abre encuestas nativas de Twitch a la vez que sus votaciones, lanza predicciones con puntos de canal («¿Acertará?») y reacciona a puntos de canal, bits, suscripciones y raids.</p>
      ${t.conectado ? `<div class="fila"><span class="crece">Conectado como <b>${esc(t.login)}</b></span><button id="twDes">Desconectar</button></div>` : `
      <details ${t.clientId ? '' : 'open'}><summary style="cursor:pointer;color:var(--oro)">Cómo se conecta (una vez, 3 minutos)</summary><ol class="ayuda" style="margin:6px 0 10px 18px;padding:0">
        <li>Entra en <b>dev.twitch.tv/console</b> y crea una aplicación (categoría «Broadcaster Suite»).</li>
        <li>En «OAuth Redirect URLs» pega <code>${esc(t.vuelta)}</code>.</li>
        <li>Copia el <b>Client ID</b> aquí abajo y pulsa «Conectar». Se abrirá Twitch para dar permiso.</li></ol></details>
      <div class="fila"><input id="twId" class="crece" placeholder="Client ID de tu aplicación de Twitch" value="${esc(t.clientId || '')}" autocomplete="off"><button class="rosa" id="twCon">Conectar</button></div>`}
      ${t.error ? `<p class="ayuda" style="color:var(--pgm)">${esc(t.error)}</p>` : ''}
      <div class="fila" style="margin-top:8px"><label class="ch"><input type="checkbox" id="twEn" ${t.encuestas ? 'checked' : ''}> Encuesta de Twitch con cada votación (hasta 5 opciones; sus votos se suman)</label><label class="ch"><input type="checkbox" id="twAv" ${t.avisos ? 'checked' : ''}> Avisos en pantalla</label></div>
      <h3>Reglas</h3><p class="ayuda">Qué hace el programa cuando pasa algo en Twitch. La acción usa la misma orden que los atajos de Stream Deck, por ejemplo <code>sfx/aplausos</code>, <code>crono/iniciar</code>, <code>comodin/0/50%3A50</code> o <code>rankingchat</code>.</p>
      <div id="twRg">${reglas.map((r, i) => filaRegla(r, i)).join('')}</div>
      <div class="fila" style="margin-top:6px"><button class="peq" id="twAdd">${I('mas')} Añadir regla</button><button class="peq rosa" id="twGu">Guardar reglas</button><span class="crece"></span><select id="twPt">${Object.entries(TW_CUANDO).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select><button class="peq" id="twPr">Probar aviso</button></div>`;
    const post = async b => { const x = await api('/api/twitch', { method: 'POST', body: b }); if (x.error) { toast(x.error, true); return x; } pintaTwitch(); return x; };
    if ($('#twCon', c)) $('#twCon', c).onclick = async () => { const x = await api('/api/twitch', { method: 'POST', body: { clientId: $('#twId', c).value, accion: 'conectar' } }); if (x.error) return toast(x.error, true); window.open(x.url, '_blank'); toast('Da permiso en la pestaña de Twitch y vuelve aquí'); };
    if ($('#twDes', c)) $('#twDes', c).onclick = () => post({ accion: 'desconectar' });
    $('#twEn', c).onchange = e => post({ encuestas: e.target.checked }); $('#twAv', c).onchange = e => post({ avisos: e.target.checked });
    const leerReglas = () => $$('.tw-regla', c).map(f => ({ cuando: $('[data-r=cuando]', f).value, nombre: $('[data-r=nombre]', f).value, min: Number($('[data-r=min]', f).value) || 0, hacer: $('[data-r=hacer]', f).value })).filter(r => r.hacer.trim());
    $('#twAdd', c).onclick = () => { $('#twRg', c).insertAdjacentHTML('beforeend', filaRegla({ cuando: 'recompensa', nombre: '', min: 0, hacer: 'sfx/aplausos' }, $$('.tw-regla', c).length)); };
    $('#twRg', c).onclick = e => { const b = e.target.closest('[data-quita]'); if (b) b.closest('.tw-regla').remove(); };
    $('#twGu', c).onclick = async () => { const x = await post({ reglas: leerReglas() }); if (!x.error) toast('Reglas guardadas'); };
    $('#twPr', c).onclick = () => post({ accion: 'probarAviso', tipo: $('#twPt', c).value });
  }
  function filaRegla(r, i) {
    return `<div class="fila tw-regla"><select data-r="cuando">${Object.entries(TW_CUANDO).map(([k, v]) => `<option value="${k}" ${r.cuando === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
      <input data-r="nombre" placeholder="Nombre de la recompensa (vacío: cualquiera)" value="${esc(r.nombre || '')}" class="crece"><input data-r="min" type="number" min="0" placeholder="Mínimo" title="Bits, subs o espectadores mínimos" value="${r.min || ''}" style="width:90px">
      <input data-r="hacer" placeholder="Acción (sfx/aplausos)" value="${esc(r.hacer || '')}" class="crece"><button class="peq" data-quita="${i}" title="Quitar">${I('papelera')}</button></div>`;
  }
  // Predicción de Twitch desde el Directo
  let TWITCH = null;
  function pintaPrediccion() {
    const c = $('#dPred'); if (!c) return;
    const t = TWITCH; if (!t || !t.conectado) { c.innerHTML = ''; c.hidden = true; return; } c.hidden = false;
    const P = t.prediccion, M = LIVE.estado && LIVE.estado.marcador, jug = (LIVE.ctx && LIVE.ctx.episodio ? LIVE.ctx.episodio.jugadores || [] : []), nt = M && M.turno >= 0 && jug[M.turno] ? jug[M.turno].nombre : '';
    c.innerHTML = P ? `<div class="fila"><span class="crece"><b>Predicción</b> · ${esc(P.titulo)} <span class="tag">${P.estado === 'LOCKED' ? 'cerrada' : 'abierta'}</span></span>
        ${P.estado === 'ACTIVE' ? '<button class="peq" data-pr="bloquear">Cerrar apuestas</button>' : ''}${P.resultados.map((r, i) => `<button class="peq" data-pr="resolver" data-i="${i}">Gana «${esc(r)}»</button>`).join('')}<button class="peq" data-pr="cancelar">Cancelar</button></div>`
      : `<div class="fila"><input id="dPrT" class="crece" maxlength="45" value="${esc(nt ? `¿Acertará ${nt}?` : '¿Lo acertará?')}"><button class="peq" data-pr="abrir">Abrir predicción</button></div>`;
    c.onclick = async e => {
      const b = e.target.closest('[data-pr]'); if (!b) return;
      const body = { accion: 'prediccion', a: b.dataset.pr, i: Number(b.dataset.i) }; if (body.a === 'abrir') body.titulo = $('#dPrT', c).value;
      const x = await api('/api/twitch', { method: 'POST', body }); if (x.error) return toast(x.error, true); TWITCH = x; pintaPrediccion();
    };
  }
  /* chat en el directo */
  function pintaChat() {
    const c = $('#dChat'); if (!c) return; const I2 = CHAT.info || { twitch: {}, youtube: {} }, V = LIVE.estado && LIVE.estado.votacion;
    const est = (n, x) => x.activo ? `<span class="tag ${x.conectado ? 'vivo' : ''}">${n}${x.conectado ? '' : ' …'}</span>` : '';
    if (!c.dataset.hecho) {
      c.dataset.hecho = '1';
      c.innerHTML = `<h2 style="margin-top:0">Chat en directo <span id="dChE"></span></h2><p class="ayuda" id="dChA"></p>
        <div class="fila"><button class="peq" id="dChR">Ranking del chat</button><button class="peq" id="dChJ">El chat juega…</button></div><div id="dPred" hidden></div><div id="dSug"></div><div class="chatlista" id="dChL"></div>`;
      $('#dChJ', c).onclick = () => ir('salidas');
      $('#dChR', c).onclick = () => api('/api/chatjuego', { method: 'POST', body: { accion: 'ranking', v: !(LIVE.estado && LIVE.estado.chat && LIVE.estado.chat.ranking) } });
      if (!TWITCH) api('/api/twitch').then(t => { TWITCH = t; pintaPrediccion(); }).catch(() => { /* sin respuesta: se vuelve a intentar en el siguiente ciclo */ });
    }
    const rk = LIVE.estado && LIVE.estado.chat && LIVE.estado.chat.ranking; $('#dChR', c).classList.toggle('on', !!rk); $('#dChR', c).textContent = rk ? 'Quitar ranking del chat' : 'Ranking del chat';
    pintaPrediccion();
    $('#dChE', c).innerHTML = est('Twitch', I2.twitch || {}) + ' ' + est('YouTube', I2.youtube || {}) + ' ' + est('Kick', I2.kick || {});
    $('#dChA', c).innerHTML = (I2.twitch || {}).activo || (I2.youtube || {}).activo || (I2.kick || {}).activo ? (V && V.abierta ? 'Votación abierta: el chat vota con A, B, C… o 1, 2, 3.' : 'Abre una votación y el chat podrá votar.') : 'Sin conectar. Configúralo en <a href="#salidas">Salidas y mezclador → Chat en directo</a>.';
    pintaChatLista(); pintaSugerencias();
  }
  /* 3.16 · Solo sugerir: los mensajes del chat que parecen la respuesta esperan a que el operador los dé por buenos */
  function pintaSugerencias() {
    const c = $('#dSug'); if (!c) return; const L = SUGERENCIAS;
    c.innerHTML = L.length ? `<div class="sug"><div class="fila"><b>¿Acierto del chat?</b><span class="ayuda crece">Nada sale en pantalla hasta que lo confirmes.</span>${L.length > 1 ? '<button class="peq" data-sg="*">Descartar todas</button>' : ''}</div>` +
      L.slice().reverse().map(x => `<div class="sug-i"><span class="pl ${esc(x.plataforma)}">${esc(x.plataforma)}</span><b style="color:${esc(x.color || 'inherit')}">${esc(x.nombre)}</b> <span>${esc(x.texto)}</span> <span class="ayuda">→ ${esc(x.respuesta)}${x.puntos ? ` · +${x.puntos}` : ''}</span><span class="crece"></span><button class="peq oro" data-sg="${esc(x.id)}" data-ok="1">✓ Dar por buena</button><button class="peq" data-sg="${esc(x.id)}">✕</button></div>`).join('') + '</div>' : '';
    $$('[data-sg]', c).forEach(b => b.onclick = async () => { b.disabled = true; const r = await api('/api/chat/sugerencia', { method: 'POST', body: { id: b.dataset.sg, accion: b.dataset.ok ? 'confirmar' : 'descartar' } }); if (r.error) toast(r.error, true); if (r.lista) { SUGERENCIAS = r.lista; pintaSugerencias(); } });
  }
  function pintaChatLista() { const l = $('#dChL'); if (!l) return; const abajo = l.scrollTop + l.clientHeight >= l.scrollHeight - 20; l.innerHTML = CHAT.lista.slice(-40).map(m => `<div class="${m.voto >= 0 ? 'voto' : ''}${m.acierta ? ' acierta' : ''}"><span class="pl ${esc(m.plataforma)}">${esc(m.plataforma)}</span><b>${esc(m.nombre)}</b> ${esc(m.texto)}${m.voto >= 0 ? ` <span class="tag">voto ${String.fromCharCode(65 + m.voto)}</span>` : ''}${m.sugerida ? ' <span class="tag">¿acierto?</span>' : ''}${m.acierta ? ' <span class="tag vivo">¡acierto!</span>' : ''}</div>`).join('') || '<span class="ayuda">Aún no hay mensajes.</span>'; if (abajo) l.scrollTop = l.scrollHeight; }
  /* clasificación y piezas propias en el directo */
  const piezaVisible = pz => { const e = LIVE.estado; return e && e.piezas && pz.id in e.piezas ? !!e.piezas[pz.id] : pz.visible !== false; };
  function pintaGrafismo() {
    const c = $('#dGra'), { ctx, estado: e } = LIVE; if (!c || !e || !ctx || !ctx.plantilla) { if (c) c.innerHTML = ''; return; }
    const C = e.clasificacion || {}, pz = (ctx.plantilla.escena || {}).piezas || [], js = ctx.episodio.jugadores || [];
    c.innerHTML = `<h2 style="margin-top:0">Clasificación ${C.visible ? '<span class="tag vivo">EN PANTALLA</span>' : ''}</h2>
      ${js.length ? `<div class="botonera"><button class="${C.visible && C.modo !== 'programa' ? 'on oro' : 'oro'}" id="gClR">${I('estrella')} ${C.visible && C.modo !== 'programa' ? 'Quitar clasificación' : 'Clasificación de la ronda'}</button>${ctx.programa ? `<button class="${C.visible && C.modo === 'programa' ? 'on' : ''}" id="gClP">${C.visible && C.modo === 'programa' ? 'Quitar' : 'Del programa entero'}</button>` : ''}</div><p class="ayuda">Entra de último a primero, a pantalla completa. Si cambian los puntos con ella en pantalla, las filas se recolocan solas.</p>` : '<p class="ayuda">Este concurso no tiene jugadores.</p>'}
      <h2>Torneo</h2><div class="botonera">${ctx.programa && ctx.programa.tipo === 'eliminatorias' ? `<button class="${(e.torneo || {}).cuadro ? 'on oro' : ''}" id="gCu">🏆 ${(e.torneo || {}).cuadro ? 'Quitar cuadro' : 'Cuadro del torneo'}</button>` : ''}${js.length || ctx.programa ? `<button class="${(e.torneo || {}).podio ? 'on oro' : ''}" id="gPo">🥇 ${(e.torneo || {}).podio ? 'Quitar podio' : 'Podio'}</button>` : ''}</div>
      <p class="ayuda">${ctx.programa && ctx.programa.tipo === 'eliminatorias' ? 'El cuadro se actualiza solo al pasar de partido. El podio: campeón, finalista y un semifinalista.' : 'El podio enseña a los tres primeros (del programa entero si está activado).'}</p>
      <h2>Piezas propias</h2>${pz.length ? `<div class="botonera">${pz.map(x => `<button data-pz="${esc(x.id)}" class="${piezaVisible(x) ? 'on' : ''}">${I(piezaVisible(x) ? 'ojo' : 'ocultar')} ${esc(x.nombre || x.tipo)}</button>`).join('')}</div>` : `<p class="ayuda">Textos, logos, QR, reloj o el chat en pantalla: añádelos en <a href="#editor">Concursos → Ajustes y aspecto → Editor visual</a>.</p>`}
      ${ctx.licencia && !ctx.licencia.piezas && pz.some(x => x.tipo !== 'camara') ? '<p class="ayuda" style="color:var(--pgm)">Las piezas propias son de PlatóLive Pro: en la edición Gratis solo salen las cámaras.</p>' : ''}`;
    if ($('#gClR', c)) $('#gClR', c).onclick = () => enviarVivo({ m: 'clasificacion', v: !(C.visible && C.modo !== 'programa'), modo: 'ronda' });
    if ($('#gClP', c)) $('#gClP', c).onclick = () => enviarVivo({ m: 'clasificacion', v: !(C.visible && C.modo === 'programa'), modo: 'programa' });
    $$('[data-pz]', c).forEach(b => b.onclick = () => enviarVivo({ m: 'pieza', id: b.dataset.pz }));
    if ($('#gCu', c)) $('#gCu', c).onclick = () => enviarVivo({ m: 'cuadro' }); if ($('#gPo', c)) $('#gPo', c).onclick = () => enviarVivo({ m: 'podio' });
  }

  // Música de fondo (original, generada) o un audio importado, volumen de la salida y botonera de efectos
  const EFECTOS_BOTONERA = ['aplausos', 'fanfarria', 'redoble', 'ding', 'error', 'bocina', 'subida', 'whoosh', 'impacto', 'campanilla'];
  function pintaSonido() {
    const c = $('#dSon'), { estado: e } = LIVE; if (!c || !e) { if (c) c.innerHTML = ''; return; }
    const A = e.audio || { musica: '', volMusica: .5, general: 1, mudo: false };
    if (c.contains(document.activeElement) && document.activeElement.type === 'range') return; // no repintar mientras se arrastra
    const recs = (P && P.recursos || []).filter(r => r.tipo === 'audio');
    const pista = A.musica || '', nombre = pista.startsWith('synth:') ? (EC.LISTA_MUSICA[pista.slice(6)] || pista) : pista.startsWith('rec:') ? ((recs.find(r => 'rec:' + r.id === pista) || {}).nombre || 'Audio') : '';
    c.innerHTML = `<h2 style="margin-top:0">Música y efectos ${pista ? `<span class="tag vivo">♪ ${esc(nombre)}</span>` : ''}${A.mudo ? ' <span class="tag" style="background:var(--pgm);color:#fff">SILENCIO</span>' : ''}</h2>
      <div class="fila"><select id="soM" class="crece"><optgroup label="Músicas de PlatóLive (originales, sin derechos)">${Object.entries(EC.LISTA_MUSICA).map(([k, v]) => `<option value="synth:${k}" ${pista === 'synth:' + k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</optgroup>${recs.length ? `<optgroup label="Tus audios">${recs.map(r => `<option value="rec:${r.id}" ${pista === 'rec:' + r.id ? 'selected' : ''}>${esc(r.nombre)}</option>`).join('')}</optgroup>` : ''}</select>
        <button class="rosa" id="soP">▶ Poner</button><button id="soS" ${pista ? '' : 'disabled'}>■ Fundido y parar</button></div>
      <div class="fila" style="margin-top:8px"><label class="ayuda" style="width:90px">Música</label><input type="range" id="soV" min="0" max="1" step="0.05" value="${A.volMusica}" class="crece"><span class="ayuda" style="width:40px">${Math.round(A.volMusica * 100)}%</span></div>
      <div class="fila"><label class="ayuda" style="width:90px">General</label><input type="range" id="soG" min="0" max="1.5" step="0.05" value="${A.general}" class="crece"><span class="ayuda" style="width:40px">${Math.round(A.general * 100)}%</span><button class="peq ${A.mudo ? 'on' : ''}" id="soX">${A.mudo ? '🔇 Activar sonido' : '🔇 Silenciar'}</button></div>
      <h2>Efectos</h2><div class="botonera">${EFECTOS_BOTONERA.map(k => `<button class="peq" data-sfx="synth:${k}">${esc(EC.LISTA_SYNTH[k] || k)}</button>`).join('')}${recs.slice(0, 8).map(r => `<button class="peq" data-sfx="rec:${r.id}">♪ ${esc(r.nombre)}</button>`).join('')}</div>
      <p class="ayuda">Suenan en la salida (vMix u OBS), no en este ordenador. Importa tus audios en la <a href="#biblioteca">Biblioteca</a>.</p>`;
    $('#soP', c).onclick = () => enviarVivo({ m: 'audio', musica: $('#soM', c).value });
    $('#soS', c).onclick = () => enviarVivo({ m: 'audio', musica: '' });
    $('#soM', c).onchange = () => { if (pista) enviarVivo({ m: 'audio', musica: $('#soM', c).value }); };
    $('#soV', c).oninput = ev => { ev.target.nextElementSibling.textContent = Math.round(ev.target.value * 100) + '%'; clearTimeout(pintaSonido.t); pintaSonido.t = setTimeout(() => enviarVivo({ m: 'audio', volMusica: Number(ev.target.value) }), 120); };
    $('#soG', c).oninput = ev => { ev.target.nextElementSibling.textContent = Math.round(ev.target.value * 100) + '%'; clearTimeout(pintaSonido.t); pintaSonido.t = setTimeout(() => enviarVivo({ m: 'audio', general: Number(ev.target.value) }), 120); };
    $('#soV', c).onchange = $('#soG', c).onchange = ev => ev.target.blur();
    $('#soX', c).onclick = () => enviarVivo({ m: 'audio', mudo: !A.mudo });
    $$('[data-sfx]', c).forEach(b => b.onclick = () => enviarVivo({ m: 'sfx', nombre: b.dataset.sfx }));
  }

  /* ---------------- arranque ---------------- */
  (async () => {
    if (SOLO_DIRECTO) document.body.classList.add('solo-directo');
    aplicarPrefs(); iniciarBarra();
    $('#idioma').value = window.IDIOMA || 'es'; $('#idioma').onchange = async e => { await guardarYa().catch(() => { /* no es crítico: si falla, se sigue sin ello */ }); await api('/api/idioma', { method: 'POST', body: { idioma: e.target.value } }); location.reload(); };
    try {
      INFO = await api('/api/info');
      while (INFO.pinRequerido && !INFO.autorizado) { await pedirPin(); INFO = await api('/api/info'); }
      MODS = (await api('/api/modulos')).modulos;
      $('#ver').textContent = 'v' + INFO.version; pintaEdicion();
      api('/api/chat').then(r => { CHAT.info = r; CHAT.lista = (r.recientes || []).slice(); }).catch(() => { /* sin respuesta: se vuelve a intentar en el siguiente ciclo */ });
      if (INFO.proyecto) await recargarProyecto();
      if (P && (P.ajustes.midi || []).length) iniciarMidi(false);
      if (INFO.avisoArranque) avisoFijo('arranque', INFO.avisoArranque); // 3.17 (PL-051)
    } catch (e) { toast('No se pudo conectar con el programa: ' + e.message, true); }
    ir(SOLO_DIRECTO ? 'directo' : (location.hash.slice(1) in PAGINAS ? location.hash.slice(1) : 'inicio'));
  })();
  addEventListener('beforeunload', e => { if (tGuardar && $('#guardado').classList.contains('pend')) { guardar(); } });
})();
