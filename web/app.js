/* Estudio de Concursos — aplicación (editor + directo) */
(function () {
  'use strict';
  const { esc } = EC;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const SOLO_DIRECTO = location.pathname === '/control';
  const SESION = 'app' + Math.random().toString(36).slice(2);
  const uid = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clone = o => JSON.parse(JSON.stringify(o));
  const snd = EC.Sonidos();

  let P = null, MODS = {}, INFO = {}, PAGINA = '', LIVE = { ctx: null, estado: null, acciones: [] }, CONEX = { salidas: [], controles: 0 };
  const UI = { plantilla: null, episodio: null, demo: null };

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
  function cambiado(inmediato) { $('#guardado').textContent = '● Guardando…'; $('#guardado').className = 'pend'; clearTimeout(tGuardar); tGuardar = setTimeout(guardar, inmediato ? 0 : 700); }
  async function guardar() {
    if (guardando) { otraVez = true; return; } guardando = true;
    try { const r = await api('/api/proyecto', { method: 'PUT', body: P }); P.cambiado = r.cambiado; $('#guardado').textContent = '✓ Guardado'; $('#guardado').className = ''; }
    catch (e) { $('#guardado').textContent = '⚠ No se pudo guardar'; $('#guardado').className = 'mal'; toast('No se pudo guardar: ' + e.message, true); }
    guardando = false; if (otraVez) { otraVez = false; guardar(); }
  }
  async function recargarProyecto() { P = await api('/api/proyecto'); $('#proyNombre').textContent = P.nombre; }

  /* ---------------- selector de recurso ---------------- */
  function elegirRecurso(tipo, alElegir) {
    const pinta = c => {
      const lista = recs(tipo);
      c.innerHTML = `<div class="soltar" id="mSoltar">Arrastra aquí ${tipo === 'audio' ? 'sonidos' : tipo === 'video' ? 'vídeos' : 'imágenes'} o <u>haz clic para elegir</u></div>
        <div class="grid">${tipo === 'imagen' || !tipo ? '' : ''}<div class="rec pick" data-id=""><div class="vis">∅</div><div class="inf">Ninguno</div></div>` +
        lista.map(r => `<div class="rec pick" data-id="${r.id}"><div class="vis" style="${r.tipo === 'imagen' ? `background-image:url('/recursos/${encodeURI(r.archivo)}')` : ''}">${r.tipo === 'imagen' ? '' : r.tipo === 'audio' ? '🔊' : r.tipo === 'video' ? '🎬' : '📄'}</div><div class="inf">${esc(r.nombre)}</div></div>`).join('') + '</div>';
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
      if (d.tipo === 'bool') { const l = document.createElement('label'); l.className = 'ch'; l.innerHTML = `<input type="checkbox" ${v ? 'checked' : ''}> ${esc(d.label)}`; l.querySelector('input').onchange = e => { obj[d.k] = e.target.checked; alCambiar(); }; f.appendChild(l); return; }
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
    PAGINA = p; if (location.hash.slice(1) !== p) location.hash = p; $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.p === p));
    if (UI.demo) { UI.demo.cerrar(); UI.demo = null; } UI.alAjuste = null; UI.alMensajeEditor = null; document.onkeydown = null;
    const m = $('#pagina'); m.innerHTML = ''; m.scrollTop = 0;
    if (!P && p !== 'inicio') { m.innerHTML = '<div class="aviso">Abre o crea un proyecto en Inicio.</div>'; return; }
    PAGINAS[p](m);
  }
  $$('nav a').forEach(a => a.onclick = () => ir(a.dataset.p));
  addEventListener('message', e => { if (!e.data) return; if (e.data.t === 'ajuste' && UI.alAjuste && (PAGINA === 'plantillas' || PAGINA === 'editor')) UI.alAjuste(e.data); if (UI.alMensajeEditor && PAGINA === 'editor') UI.alMensajeEditor(e.data); });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h in PAGINAS && h !== PAGINA) ir(h); });

  /* ================= INICIO ================= */
  PAGINAS.inicio = async m => {
    const lp = await api('/api/proyectos');
    m.innerHTML = `<h1>Inicio</h1><p class="sub">Un <b>proyecto</b> es un programa o temporada. Dentro tienes <b>plantillas</b> (el tipo de concurso y su aspecto) y <b>episodios</b> (el contenido de cada emisión).</p>
      <div class="col2"><div>
        <div class="tarj"><h2 style="margin-top:0">Episodios de «${esc(P ? P.nombre : '')}»</h2><div id="eps" class="lista"></div>
          <div class="fila" style="margin-top:12px"><select id="nPl" class="crece"></select><button class="rosa" id="nEp">＋ Nuevo episodio</button></div></div>
        <div class="tarj"><h2 style="margin-top:0">Nueva plantilla</h2><p class="ayuda">Elige el tipo de concurso. Luego podrás cambiar textos, reglas, sonidos y aspecto.</p><div id="tipos" class="grid"></div></div>
      </div><div>
        <div class="tarj"><h2 style="margin-top:0">Proyectos</h2><div id="proys" class="lista"></div>
          <div class="fila" style="margin-top:10px"><input id="nProyN" class="crece" placeholder="Nombre del proyecto nuevo"><button id="nProy">Crear</button></div><label class="ch" style="margin-top:6px"><input type="checkbox" id="nProyE"> Con un concurso de ejemplo de cada tipo</label>
          <label class="c" style="margin-top:12px">Nombre del proyecto abierto<input id="pNom"></label>
          <div class="botonera"><a class="btn" id="pExp" href="/api/proyecto/exportar">⇩ Guardar proyecto entero (.estudio)</a><label class="btn" style="cursor:pointer">⇧ Abrir copia .estudio<input type="file" id="pImp" accept=".estudio,application/json" hidden></label><button id="pDel">🗑 Borrar proyecto</button></div>
          <p class="ayuda">El archivo .estudio lleva todo (plantillas, episodios, tema y archivos): sirve como copia de seguridad o para llevar el programa a otro ordenador.</p></div>
        <div class="tarj"><h2 style="margin-top:0">Copias automáticas</h2><p class="ayuda">Se guarda una copia cada día, antes de importar y antes de restaurar. Restaurar vuelve a esa versión de plantillas, episodios y tema (los archivos de la biblioteca no se tocan).</p>
          <div id="copias" class="lista" style="max-height:220px;overflow:auto"></div><button class="peq" id="cNow" style="margin-top:8px">＋ Hacer copia ahora</button></div>
        <div class="tarj"><h2 style="margin-top:0">Importar plantilla (.concurso)</h2><p class="ayuda">Un archivo exportado desde «Plantillas → Exportar» en este u otro ordenador. Trae sus archivos y, si los incluye, sus episodios.</p>
          <label class="ch"><input type="checkbox" id="impTema"> Aplicar también su tema a este proyecto (si lo trae)</label><input type="file" id="impCon" accept=".concurso,application/json"></div>
        <div class="tarj"><h2 style="margin-top:0">Importar «Antes o después»</h2><p class="ayuda">Selecciona a la vez el <code>config.js</code> y las fotos de la carpeta <code>fotos</code> de la app anterior (Concurso2026). Se crea una plantilla de paneles y un episodio con sus fotos, títulos y fechas.</p>
          <input type="file" id="impAod" accept=".js,.txt,image/*" multiple></div>
      </div></div>`;
    $('#proys').innerHTML = lp.proyectos.map(x => `<div class="it ${x.id === lp.actual ? 'sel' : ''}" data-id="${x.id}">📁 <span class="crece" style="flex:1">${esc(x.nombre)}</span><small>${new Date(x.cambiado || x.creado).toLocaleDateString()}</small></div>`).join('') || '<p class="ayuda">No hay proyectos.</p>';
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
      $('#copias').innerHTML = copias.map(c => `<div class="it" style="cursor:default">🕓 <span style="flex:1">${new Date(c.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })} <small>· ${mot[c.motivo] || c.motivo}</small></span><button class="peq" data-rest="${esc(c.archivo)}">Restaurar</button></div>`).join('') || '<p class="ayuda">Sin copias todavía.</p>';
      $$('[data-rest]').forEach(b => b.onclick = async () => { if (!confirm('¿Volver a esta copia? Lo actual se guarda antes como otra copia.')) return; await guardarYa(); await api('/api/copias/restaurar', { method: 'POST', body: { archivo: b.dataset.rest } }); await recargarProyecto(); toast('Copia restaurada'); ir('inicio'); });
    };
    pintaCopias(); $('#cNow').onclick = async () => { await guardarYa(); await api('/api/copias', { method: 'POST' }); toast('Copia hecha'); pintaCopias(); };
    $('#pNom').value = P.nombre; $('#pNom').oninput = e => { P.nombre = e.target.value; $('#proyNombre').textContent = P.nombre; cambiado(); };
    const pintaEps = () => {
      $('#nPl').innerHTML = P.plantillas.map(p => `<option value="${p.id}">${esc(p.nombre)} (${esc((MODS[p.modulo] || {}).nombre || p.modulo)})</option>`).join('') || '<option value="">Crea antes una plantilla →</option>';
      $('#eps').innerHTML = P.episodios.map(e => { const pl = P.plantillas.find(x => x.id === e.plantillaId); return `<div class="it" data-id="${e.id}">🎬 <span style="flex:1"><b>${esc(e.nombre)}</b><br><small>${esc(pl ? pl.nombre : 'sin plantilla')} · ${(e.contenido.items || []).length} elementos</small></span>${INFO.directo === e.id ? '<span class="tag vivo">EN DIRECTO</span>' : ''}<button class="peq" data-a="ed">Contenido</button><button class="peq" data-a="dup">Duplicar</button><button class="peq rosa" data-a="vivo">Al directo</button><button class="peq" data-a="del">🗑</button></div>`; }).join('') || '<p class="ayuda">Aún no hay episodios.</p>';
      $$('#eps .it').forEach(el => el.onclick = async ev => {
        const id = el.dataset.id, a = ev.target.dataset.a, e = P.episodios.find(x => x.id === id);
        if (a === 'dup') { const c = clone(e); c.id = uid('ep'); c.nombre += ' (copia)'; P.episodios.push(c); cambiado(); pintaEps(); }
        else if (a === 'del') { if (INFO.directo === id) return toast('No se puede borrar el episodio que está en directo', true); if (confirm(`¿Borrar el episodio «${e.nombre}»?`)) { P.episodios = P.episodios.filter(x => x.id !== id); cambiado(); pintaEps(); } }
        else if (a === 'vivo') { await guardarYa(); await cargarDirecto(id); ir('directo'); }
        else { UI.episodio = id; ir('contenido'); }
      });
    };
    pintaEps();
    $('#nEp').onclick = () => { const pl = P.plantillas.find(x => x.id === $('#nPl').value); if (!pl) return toast('Primero crea una plantilla', true); const e = nuevoEpisodio(pl); P.episodios.push(e); cambiado(); UI.episodio = e.id; ir('contenido'); };
    $('#tipos').innerHTML = Object.entries(MODS).map(([k, d]) => `<div class="rec pick" data-k="${k}" style="padding:12px"><b style="font-size:15px">${esc(d.nombre)}</b><p class="ayuda" style="margin:6px 0 0">${esc(d.descripcion)}</p></div>`).join('');
    $$('#tipos .pick').forEach(el => el.onclick = () => { const pl = nuevaPlantilla(el.dataset.k); P.plantillas.push(pl); cambiado(); UI.plantilla = pl.id; ir('plantillas'); });
    $('#impCon').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; toast('Importando ' + f.name + '…');
      try { await guardarYa(); const r = await fetch('/api/importar/concurso?tema=' + ($('#impTema').checked ? 1 : 0), { method: 'POST', body: f }); const j = await r.json(); if (!r.ok) throw new Error(j.error);
        await recargarProyecto(); toast(`Plantilla importada con ${j.episodios} episodio(s) y ${j.recursos} archivo(s)`); UI.plantilla = j.plantilla; ir('plantillas'); }
      catch (err) { toast('No se pudo importar: ' + err.message, true); e.target.value = ''; }
    };
    $('#impAod').onchange = async e => {
      const fs = [...e.target.files], cfg = fs.find(f => /\.(js|txt)$/i.test(f.name)); if (!cfg) return toast('Falta el archivo config.js', true);
      toast('Importando…');
      try {
        await guardarYa(); await subir(fs.filter(f => f !== cfg)); await guardarYa();
        const r = await fetch('/api/importar/antes-o-despues', { method: 'POST', body: cfg }); const j = await r.json(); if (!r.ok) throw new Error(j.error);
        await recargarProyecto(); toast(`Importado: ${j.fotos} fotos` + (j.sinImagen ? ` (${j.sinImagen} sin imagen: añádelas en Contenido)` : ''), !!j.sinImagen); UI.episodio = j.episodio; ir('contenido');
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
    UI.demo = EC.conectar({ rol: 'demo', demo: plantillaId, episodio: episodioId || '', sesion: SESION }, msg => {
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
        <div class="tarj"><div class="fila"><label class="c crece">Nombre de la plantilla<input id="plN"></label><button id="plDup">Duplicar</button><button id="plExp">⇪ Exportar</button><button id="plDel">🗑 Borrar</button></div>
          <p class="ayuda"><b>${esc(d.nombre)}</b>: ${esc(d.como || d.descripcion)}</p></div>
        <div class="tarj"><h2 style="margin-top:0">Escena</h2><div id="fEsc"></div>
          <h3>Pantalla dividida (ventanas)</h3><p class="ayuda">Sin foto la ventana queda transparente para poner debajo la cámara en vMix (huecos de 430×620 px en X 50 y X 1440, Y 250).</p><div id="fVen"></div></div>
        <div class="tarj"><h2 style="margin-top:0">Reglas</h2><div id="fReg"></div></div>
      </div><div>
        <div class="tarj" style="position:sticky;top:0;z-index:2"><div id="prev"></div></div>
        <div class="tarj"><h2 style="margin-top:0">Posición y tamaño</h2><p class="ayuda">Activa el ajuste y arrastra en la vista de arriba el letrero, el concurso, el marcador o el cronómetro. El círculo de la esquina cambia el tamaño. Se ajusta por separado para pantalla completa y dividida. Mantén Mayús para moverlo sin saltos de 10 px.</p>
          <div class="botonera"><button id="ajOn" class="${UI.editar ? 'on oro' : ''}">${UI.editar ? '✓ Ajustando' : '✥ Ajustar posiciones'}</button><button data-ajd="completo">Pantalla completa</button><button data-ajd="dividido">Pantalla dividida</button><button id="ajReset">Restablecer</button><button id="ajEd" class="rosa">🖼️ Editor visual</button></div></div>
        <div class="tarj"><h2 style="margin-top:0">Sonidos por momento</h2><table class="t" id="tSon"></table></div>
        <div class="tarj"><h2 style="margin-top:0">Acciones en vMix</h2><p class="ayuda">Cuando pase algo en el concurso, el programa puede mandar una orden a vMix (por ejemplo, un <i>Stinger</i> al ordenar o subir una cámara al acertar). No se envían en modo ensayo.</p><table class="t" id="tVmix"></table><button id="vAdd" class="peq" style="margin-top:8px">＋ Añadir acción</button></div>
      </div></div></div>`;
    $('#lpl').innerHTML = P.plantillas.map(p => `<div class="it ${p.id === pl.id ? 'sel' : ''}" data-id="${p.id}">🧩 <span style="flex:1">${esc(p.nombre)}<br><small>${esc((MODS[p.modulo] || {}).nombre || p.modulo)}</small></span></div>`).join('');
    $$('#lpl .it').forEach(el => el.onclick = () => { UI.plantilla = el.dataset.id; ir('plantillas'); });
    let tPrev = null; const cambio = () => { cambiado(); clearTimeout(tPrev); };
    $('#plN').value = pl.nombre; $('#plN').oninput = e => { pl.nombre = e.target.value; cambio(); };
    $('#plDup').onclick = () => { const c = clone(pl); c.id = uid('pl'); c.nombre += ' (copia)'; P.plantillas.push(c); cambiado(); UI.plantilla = c.id; ir('plantillas'); };
    $('#plExp').onclick = async () => {
      await guardarYa(); const neps = P.episodios.filter(e => e.plantillaId === pl.id).length;
      modal('Exportar «' + pl.nombre + '»', `<p class="ayuda">Crea un archivo <b>.concurso</b> con la plantilla y todas las imágenes, vídeos, sonidos y fuentes que usa. Se importa en otro ordenador desde Inicio.</p>
        <label class="ch"><input type="checkbox" id="xEp" ${neps ? 'checked' : 'disabled'}> Incluir sus episodios (${neps})</label><label class="ch"><input type="checkbox" id="xTe"> Incluir el tema (colores, fuentes, fondo)</label>
        <label class="c" style="margin-top:8px">Descripción (para la galería)<input id="xDe" placeholder="Para qué sirve, cómo se juega…"></label>
        <div class="fila" style="margin-top:8px"><a class="btn rosa" id="xGo">⇩ Descargar archivo</a><button id="xGal">🖼️ Guardar en mi galería</button></div><p class="ayuda">«Mi galería» está en todos tus proyectos de este ordenador (carpeta Proyectos/_galeria).</p>`, c => {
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
      { k: 'turnoAlPulsar', label: 'Dar el turno a quien pulsa primero', tipo: 'bool', def: true }
    ], pl.escena, cambio));
    const fv = $('#fVen');
    [['invitado', 'Ventana izquierda'], ['presentadores', 'Ventana derecha']].forEach(([k, t]) => {
      const v = pl.escena.ventanas[k] = pl.escena.ventanas[k] || {};
      const row = document.createElement('div'); row.className = 'fila'; row.style.marginBottom = '8px';
      row.innerHTML = `<label class="c crece" style="margin:0">${t} · etiqueta<input value="${esc(v.etiqueta || '')}"></label>`;
      row.querySelector('input').oninput = e => { v.etiqueta = e.target.value; cambio(); };
      row.appendChild(campoRecurso(v.foto, 'imagen', id => { v.foto = id; cambio(); })); fv.appendChild(row);
    });
    $('#fReg').appendChild(d.reglas.length ? formCampos(d.reglas, pl.reglas, cambio) : Object.assign(document.createElement('p'), { className: 'ayuda', textContent: 'Este concurso no tiene reglas configurables.' }));
    const tSon = $('#tSon'); tSon.innerHTML = '<tr><th>Momento</th><th>Sonido</th><th></th></tr>';
    const etiquetas = Object.assign({}, d.eventos, { suspense: 'Suspense (en bucle mientras se espera)', contador: 'Contador de la cifra (cada tic)' });
    Object.keys(d.sonidos).forEach(k => {
      const tr = document.createElement('tr'); tr.innerHTML = `<td>${esc(etiquetas[k] || k)}</td><td></td><td><button class="peq">▶</button></td>`;
      const sel = selectSonido(pl.sonidos[k] || d.sonidos[k], v => { if (v === d.sonidos[k]) delete pl.sonidos[k]; else pl.sonidos[k] = v; cambio(); });
      tr.children[1].appendChild(sel); tr.querySelector('button').onclick = () => probarSonido(sel.value); tSon.appendChild(tr);
    });
    const pintaVmix = () => {
      const t = $('#tVmix'); t.innerHTML = pl.vmix.length ? '<tr><th>Cuando</th><th>Función vMix</th><th>Input</th><th>Valor</th><th>Retardo ms</th><th></th></tr>' : '<tr><td class="ayuda">Ninguna acción.</td></tr>';
      pl.vmix.forEach((r, i) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td><select>${Object.entries(d.eventos).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></td><td><input type="text" list="fnVmix" placeholder="Stinger1"></td><td><input type="text" placeholder="nº, nombre o {camara}" title="{camara} = la cámara del jugador que pulsa o tiene el turno (se pone en Contenido → Jugadores)"></td><td><input type="text"></td><td><input type="number" style="width:80px"></td><td><button class="peq">🗑</button></td>`;
        const [s, fn, inp, val, ret] = $$('select,input', tr); s.value = r.evento; fn.value = r.funcion || ''; inp.value = r.input || ''; val.value = r.valor || ''; ret.value = r.retardo || 0;
        s.onchange = () => { r.evento = s.value; cambio(); }; fn.oninput = () => { r.funcion = fn.value.trim(); cambio(); }; inp.oninput = () => { r.input = inp.value; cambio(); }; val.oninput = () => { r.valor = val.value; cambio(); }; ret.oninput = () => { r.retardo = Number(ret.value) || 0; cambio(); };
        tr.querySelector('button').onclick = () => { pl.vmix.splice(i, 1); cambio(); pintaVmix(); }; t.appendChild(tr);
      });
    };
    if (!$('#fnVmix')) document.body.insertAdjacentHTML('beforeend', `<datalist id="fnVmix">${['Cut', 'Fade', 'Stinger1', 'Stinger2', 'Merge', 'OverlayInput1In', 'OverlayInput1Out', 'OverlayInput2In', 'OverlayInput2Out', 'PreviewInput', 'ActiveInput', 'Play', 'Pause', 'Restart', 'SetText', 'SetImage', 'StartRecording', 'ReplayMarkInOut'].map(x => `<option value="${x}">`).join('')}</datalist>`);
    pintaVmix();
    $('#vAdd').insertAdjacentHTML('afterend', ' <button id="vCam" class="peq" title="Cuando alguien pulsa primero, vMix corta a su cámara (se pone en Contenido → Jugadores)">＋ Cortar a la cámara de quien pulsa</button>');
    $('#vCam').onclick = () => { pl.vmix.push({ evento: 'pulsado', funcion: 'Cut', input: '{camara}', valor: '', retardo: 0 }); cambio(); pintaVmix(); };
    $('#vAdd').onclick = () => { pl.vmix.push({ evento: Object.keys(d.eventos)[0], funcion: 'Stinger1', input: '', valor: '', retardo: 0 }); cambio(); pintaVmix(); };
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
        <div class="tarj"><div class="fila"><label class="c crece">Nombre del episodio<input id="eN"></label><label class="c">Plantilla<select id="ePl"></select></label></div></div>
        <div class="tarj"><h2 style="margin-top:0">${esc(d.nombre)}</h2><p class="ayuda">${esc(d.ayudaContenido || '')}</p><table class="t" id="tIt"></table>
          <div class="fila" style="margin-top:10px"><button class="rosa" id="iAdd">＋ Añadir fila</button><button id="iPeg">📋 Pegar desde hoja de cálculo</button><button id="iCsv">⇩ CSV</button>${d.campos.some(c => c.tipo === 'imagen') ? '<div class="soltar" id="iDrop" style="flex:1;margin:0;padding:10px">Suelta aquí varias imágenes y se crea una fila por cada una</div>' : ''}</div></div>
        <div class="tarj"><h2 style="margin-top:0">Hoja enlazada <span class="ayuda" style="font-weight:400;font-size:13px">(opcional)</span></h2><p class="ayuda">Lleva el contenido en Google Sheets (o en un CSV) y el programa lo trae solo. En Google Sheets: Compartir → «Cualquier persona con el enlace» y pega aquí el enlace de la pestaña. La primera fila, con los títulos de las columnas: <b>${d.campos.map(c => esc(c.label)).join(' · ')}</b>. Las imágenes, por nombre de archivo de la biblioteca. Lo de la hoja sustituye a las filas de aquí.</p>
          <div class="fila"><label class="c crece">Enlace de la hoja o ruta de un CSV<input id="fuU" placeholder="https://docs.google.com/spreadsheets/d/…"></label><label class="c">Actualizar<select id="fuC"><option value="0">Solo a mano</option><option value="30">Cada 30 s</option><option value="60">Cada minuto</option><option value="300">Cada 5 minutos</option></select></label><button id="fuA">⟳ Actualizar ahora</button></div><div id="fuE" class="ayuda" style="margin-top:6px"></div></div>
        <div class="col2"><div class="tarj"><h2 style="margin-top:0">Rótulos (pantalla dividida)</h2><div id="fRot"></div></div>
          <div class="tarj"><h2 style="margin-top:0">Jugadores y tiempo</h2><div id="fJug"></div><button class="peq" id="jAdd">＋ Jugador</button><label class="c" style="margin-top:12px">Segundos del cronómetro<input type="number" id="cS" min="5" max="3600"></label></div></div>
        <div class="tarj"><h2 style="margin-top:0">Prueba</h2><div id="prev"></div></div>
      </div></div>`;
    $('#leps').innerHTML = P.episodios.map(e => `<div class="it ${e.id === ep.id ? 'sel' : ''}" data-id="${e.id}">🎬 <span style="flex:1">${esc(e.nombre)}</span>${INFO.directo === e.id ? '<span class="tag vivo">VIVO</span>' : ''}</div>`).join('');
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
          if (c.tipo === 'imagen') td.appendChild(campoRecurso(it[c.k], 'imagen', v => { it[c.k] = v; cambio(); }));
          else if (c.tipo === 'select') { const s = document.createElement('select'); s.innerHTML = c.opciones.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join(''); s.value = it[c.k] || c.opciones[0][0]; s.onchange = () => { it[c.k] = s.value; cambio(); }; td.appendChild(s); }
          else if (c.tipo === 'color') { const x = document.createElement('input'); x.type = 'color'; x.value = it[c.k] || '#ff3d63'; x.oninput = () => { it[c.k] = x.value; cambio(); }; td.appendChild(x); const b = document.createElement('button'); b.className = 'peq'; b.textContent = 'auto'; b.title = 'Color automático'; b.onclick = () => { delete it[c.k]; cambio(); }; td.appendChild(b); }
          else if (c.tipo === 'area') { const x = document.createElement('textarea'); x.rows = 5; x.style.width = '100%'; x.style.minWidth = '260px'; x.value = it[c.k] || ''; x.oninput = () => { it[c.k] = x.value; cambio(); }; td.appendChild(x); }
          else { const x = document.createElement('input'); x.type = c.tipo === 'numero' ? 'number' : 'text'; x.value = it[c.k] == null ? '' : it[c.k]; x.oninput = () => { it[c.k] = c.tipo === 'numero' ? Number(x.value) : x.value; cambio(); }; td.appendChild(x); }
          tr.appendChild(td);
        });
        const acc = document.createElement('td'); acc.style.whiteSpace = 'nowrap';
        acc.innerHTML = `<button class="peq" data-a="up" ${i ? '' : 'disabled'}>▲</button><button class="peq" data-a="down" ${i < items.length - 1 ? '' : 'disabled'}>▼</button><button class="peq" data-a="del">🗑</button>`;
        acc.onclick = e => { const a = e.target.dataset.a; if (!a) return; if (a === 'del') items.splice(i, 1); else { const j = a === 'up' ? i - 1 : i + 1;[items[i], items[j]] = [items[j], items[i]]; } cambio(); pintaItems(); };
        tr.appendChild(acc); t.appendChild(tr);
      });
    };
    pintaItems();
    $('#iPeg').onclick = () => pegarHoja(d, ep, () => { cambio(); pintaItems(); });
    $('#iCsv').onclick = () => {
      const q = v => { v = v == null ? '' : String(v); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      const filas = [d.campos.map(c => c.label)].concat(ep.contenido.items.map(it => d.campos.map(c => c.tipo === 'imagen' ? ((P.recursos.find(r => r.id === it[c.k]) || {}).nombre || '') : c.tipo === 'area' ? String(it[c.k] || '').split(/\r?\n/).filter(Boolean).join('; ') : it[c.k])));
      const blob = new Blob(['\ufeff' + filas.map(f => f.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (ep.nombre || 'contenido') + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    $('#iAdd').onclick = () => { const it = {}; d.campos.forEach(c => it[c.k] = c.tipo === 'select' ? c.opciones[0][0] : c.tipo === 'numero' ? 1 : ''); ep.contenido.items.push(it); cambio(); pintaItems(); };
    if ($('#iDrop')) zonaSubida($('#iDrop'), 'image/*', subidos => { const ci = d.campos.find(c => c.tipo === 'imagen').k, ct = d.campos.find(c => c.tipo === 'texto'); subidos.filter(r => r.tipo === 'imagen').forEach(r => { const it = {}; d.campos.forEach(c => it[c.k] = c.tipo === 'select' ? c.opciones[0][0] : ''); it[ci] = r.id; if (ct) it[ct.k] = r.nombre.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); ep.contenido.items.push(it); }); cambio(); pintaItems(); });
    const fr = $('#fRot');
    [['invitado', 'Invitado (izquierda)'], ['presentador', 'Presentadores (derecha)']].forEach(([k, t]) => {
      const r = ep.rotulos[k] = ep.rotulos[k] || {}; const h = document.createElement('div'); h.innerHTML = `<h3>${t}</h3>`; fr.appendChild(h);
      fr.appendChild(formCampos([{ k: 'nombre', label: 'Nombre', tipo: 'texto' }, { k: 'detalle', label: 'Detalle (cargo, profesión…)', tipo: 'texto' }], r, cambio));
    });
    const pintaJug = () => {
      const f = $('#fJug'); f.innerHTML = ep.jugadores.length ? '' : '<p class="ayuda">Sin marcador.</p>';
      ep.jugadores.forEach((j, i) => { const r = document.createElement('div'); r.className = 'fila'; r.style.marginBottom = '6px'; r.innerHTML = `<input type="color" value="${esc(j.color || '#ff3d63')}"><input class="crece" value="${esc(j.nombre || '')}"><input style="width:110px" placeholder="Cámara vMix" title="Número o nombre de la entrada de vMix con la cámara de este jugador (para {camara} en las acciones de vMix)" value="${esc(j.camara || '')}"><button class="peq">🗑</button>`; const [c, n, cam] = $$('input', r); c.oninput = () => { j.color = c.value; cambio(); }; n.oninput = () => { j.nombre = n.value; cambio(); }; cam.oninput = () => { j.camara = cam.value.trim(); cambio(); }; r.querySelector('button').onclick = () => { ep.jugadores.splice(i, 1); cambio(); pintaJug(); }; f.appendChild(r); });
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
        if (col.tipo === 'imagen') { const r = P.recursos.find(r => r.nombre.toLowerCase() === v.toLowerCase() || r.nombre.replace(/\.[^.]+$/, '').toLowerCase() === v.toLowerCase()); return r ? r.id : ''; }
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

  /* ================= TEMA ================= */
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
    ef.appendChild(formCampos([{ k: 'rendimiento', label: 'Modo ligero (para ordenadores justos: quita brillos y desenfoques)', tipo: 'bool' }], t, cambio));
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
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start">
        <div class="tarj" style="margin:0;padding:10px"><div id="edPrev"></div></div>
        <div class="tarj" style="margin:0"><h2 style="margin-top:0">Piezas</h2><div id="edLista"></div><div id="edProp" style="margin-top:12px"></div></div></div>`;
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
    function pinta() {
      $('#edLista').innerHTML = Object.keys(NOM).map(k => `<div class="it fila ${k === sel ? 'sel' : ''}" data-k="${k}" style="padding:8px 10px;border-radius:10px;cursor:pointer;${k === sel ? 'background:rgba(245,184,46,.15);outline:1px solid var(--oro)' : ''}">
        <span class="crece"><b>${esc(NOM[k])}</b>${piezas[k] ? '' : ' <span class="ayuda">(no está en este concurso)</span>'}</span>${VIS[k] ? `<label class="fila" style="gap:4px" title="Visible al empezar"><input type="checkbox" data-vis="${k}" ${pl.escena[VIS[k]] !== false ? 'checked' : ''}> 👁</label>` : ''}</div>`).join('');
      $$('#edLista [data-k]').forEach(el => el.onclick = e => { if (e.target.closest('label')) return; UI.edSel = sel = el.dataset.k; manda({ t: 'selec', k: sel }); pinta(); });
      $$('[data-vis]').forEach(x => x.onchange = () => { pl.escena[VIS[x.dataset.vis]] = x.checked; cambiado(); });
      const a = aj(sel), c = (piezas[sel] || {}).caja;
      $('#edProp').innerHTML = `<h2 style="margin:0 0 8px">${esc(NOM[sel])}</h2>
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
      <div class="fila" style="margin-bottom:12px"><span class="ayuda">Contenido de muestra en:</span><button class="peq" data-gi="es">Español</button><button class="peq" data-gi="en">English</button><button class="peq" data-gi="">Todos</button><span class="crece"></span></div>
      <div id="galG" class="grid" style="grid-template-columns:repeat(auto-fill,minmax(270px,1fr))"><p class="ayuda">Cargando…</p></div>`;
    $$('[data-gi]').forEach(b => { b.classList.toggle('oro', b.dataset.gi === UI.galIdioma); b.onclick = () => { UI.galIdioma = b.dataset.gi; ir('galeria'); }; });
    const r = await api('/api/galeria'), lista = r.plantillas.filter(x => !UI.galIdioma || !x.idioma || x.idioma === UI.galIdioma);
    const tarjeta = x => { const c = x.colores || {}; return `<div class="tarj gal" style="margin:0;display:flex;flex-direction:column;gap:6px">
      <div style="height:64px;border-radius:10px;background:linear-gradient(160deg,${esc(c.fondoArriba || '#111')},${esc(c.fondoAbajo || '#333')});position:relative;overflow:hidden;border:1px solid var(--borde)"><span style="position:absolute;left:12px;bottom:10px;font:800 15px Inter;color:${esc(c.texto || '#fff')};text-shadow:0 0 10px ${esc(c.neon || '#f36')}">${esc((MODS[x.modulo] || {}).nombre || x.modulo)}</span><span style="position:absolute;right:10px;top:10px;display:flex;gap:4px">${['neon', 'oro', 'acierto', 'fallo'].map(k => c[k] ? `<i style="width:12px;height:12px;border-radius:50%;background:${esc(c[k])}"></i>` : '').join('')}</span></div>
      <b style="font-size:16px">${esc(x.nombre)}${x.origen === 'propia' ? ' <span class="tag">tuya</span>' : ''}${x.idioma && !UI.galIdioma ? ` <span class="tag">${esc(x.idioma.toUpperCase())}</span>` : ''}</b><span class="ayuda" style="flex:1">${esc(x.descripcion || '')}</span>
      <span class="ayuda notr">${esc(x.tema || '')}${x.items ? ' · ' + x.items + ' ' + (x.items === 1 ? 'elemento' : 'elementos') : ''}${x.jugadores ? ' · ' + x.jugadores + ' ' + (x.jugadores === 1 ? 'jugador' : 'jugadores') : ''}</span>
      <div class="fila"><button class="peq" data-gv="${esc(x.archivo)}">▶ Ver</button><button class="peq rosa" data-gu="${esc(x.archivo)}">＋ Usar</button>${x.origen === 'propia' ? `<button class="peq" data-gb="${esc(x.archivo)}">🗑</button>` : ''}</div></div>`; };
    $('#galG').innerHTML = lista.map(tarjeta).join('') + `<div class="tarj" style="margin:0;border-style:dashed"><b>Tu galería</b><p class="ayuda">Guarda cualquier plantilla tuya desde Plantillas → «⇪ Exportar» → «Guardar en mi galería» y aparecerá aquí en todos tus proyectos. También puedes copiar archivos .concurso a la carpeta:</p><code style="font-size:12px;word-break:break-all">${esc(r.carpeta)}</code></div>`;
    const busca = a => r.plantillas.find(x => x.archivo === a);
    $$('[data-gv]').forEach(b => b.onclick = () => { const x = busca(b.dataset.gv);
      modal(x.nombre, `<p class="ayuda">${esc(x.descripcion || '')}</p><div id="galP"></div><div class="fila" style="margin-top:8px"><span class="crece"></span><button class="rosa" id="galU">＋ Usar en este proyecto</button></div>`, c => { vistaPrevia($('#galP', c), 'galeria:' + x.archivo, '', true); $('#galU', c).onclick = () => usar(x); }, true); });
    $$('[data-gu]').forEach(b => b.onclick = () => usar(busca(b.dataset.gu)));
    $$('[data-gb]').forEach(b => b.onclick = async () => { if (!confirm('¿Quitar esta plantilla de tu galería? Va a la papelera.')) return; await api('/api/galeria/borrar', { method: 'POST', body: { archivo: b.dataset.gb } }); ir('galeria'); });
    async function usar(x) {
      modal('Usar «' + x.nombre + '»', `<p class="ayuda">Se añade a este proyecto una plantilla nueva con su episodio de muestra${x.items ? '' : ''}. Luego cambia el contenido en Contenido.</p><label class="ch"><input type="checkbox" id="guT"> Aplicar también su aspecto (${esc(x.tema || '')}) a todo el proyecto</label><button class="rosa" id="guOk" style="margin-top:8px">＋ Añadir</button>`, c => {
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
        return `<div class="rec" data-id="${r.id}"><div class="vis" style="${r.tipo === 'imagen' ? `background-image:url('${u}')` : ''}">${r.tipo === 'video' ? `<video src="${u}" muted preload="metadata"></video>` : r.tipo === 'audio' ? '🔊' : r.tipo === 'fuente' ? '<span style="font-size:22px">Aa</span>' : r.tipo === 'imagen' ? '' : '📄'}</div>
        <div class="inf"><input value="${esc(r.nombre)}"><div class="fila" style="margin-top:5px;gap:4px"><small class="crece">${r.tipo} · ${r.tam < 1048576 ? Math.max(1, Math.round(r.tam / 1024)) + ' KB' : (r.tam / 1048576).toFixed(1) + ' MB'}${n ? ` · en uso (${n})` : ''}</small>${r.tipo === 'audio' ? '<button class="peq" data-a="play">▶</button>' : ''}<button class="peq" data-a="del">🗑</button></div></div></div>`; }).join('') || '<p class="ayuda">No hay archivos.</p>';
      $$('#bGrid .rec').forEach(el => {
        const id = el.dataset.id, r = P.recursos.find(x => x.id === id);
        el.querySelector('input').onchange = async e => { r.nombre = e.target.value; await api('/api/recursos/' + id, { method: 'PATCH', body: { nombre: r.nombre } }); };
        const v = el.querySelector('video'); if (v) { el.onmouseenter = () => v.play().catch(() => {}); el.onmouseleave = () => v.pause(); }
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
    m.innerHTML = `<h1>Salidas y vMix</h1><p class="sub">Qué poner en vMix y cómo comprobar que todo está conectado.</p>
      <div class="col2"><div>
        <div class="tarj"><h2 style="margin-top:0">Direcciones para vMix</h2>
          <p class="ayuda">En vMix: <b>Add Input → Web Browser</b>, pega la dirección, tamaño <b>1920×1080</b>. Usa la IP si vMix está en otro ordenador.</p>
          <h3>Concurso completo (con fondo)</h3><div class="fila"><span class="url">${base}/salida/principal</span><button class="peq" data-c="${base}/salida/principal">Copiar</button></div>
          <h3>Solo grafismo (fondo transparente)</h3><div class="fila"><span class="url">${base}/salida/capa</span><button class="peq" data-c="${base}/salida/capa">Copiar</button></div>
          <p class="ayuda">Para poner encima de cámaras o de otro fondo: en vMix ponla en una capa (Layers / Overlay).</p>
          <h3>Vista para presentadores (tablet o móvil)</h3><div class="fila"><span class="url">${base}/presentador</span><button class="peq" data-c="${base}/presentador">Copiar</button></div>
          <p class="ayuda">Solo lectura y letra grande: lo que hay en pantalla y la respuesta correcta, el marcador y el tiempo.</p>
          <h3>Panel de control remoto (tablet, móvil u otro PC)</h3><div class="fila"><span class="url">${base}/control</span><button class="peq" data-c="${base}/control">Copiar</button></div>
          ${(INFO.ips || []).length > 1 ? `<p class="ayuda">Otras IP de este equipo: ${INFO.ips.slice(1).join(', ')}</p>` : ''}
        </div>
        <div class="tarj"><h2 style="margin-top:0">Conectados ahora</h2><div id="sCon"></div></div>
        <div class="tarj"><h2 style="margin-top:0">PIN para otros equipos</h2>${INFO.local ? `<p class="ayuda">Con PIN, una tablet u otro ordenador de la red necesitan escribirlo para editar o controlar. Este ordenador y las salidas de vMix nunca lo piden. Vacío = sin PIN.</p><div class="fila"><input id="pinSet" class="crece" placeholder="Sin PIN" value="${esc(INFO.pin || '')}" maxlength="20"><button id="pinGu">Guardar</button></div>` : '<p class="ayuda">Solo se puede cambiar en el ordenador del programa.</p>'}</div>
        <div class="tarj"><h2 style="margin-top:0">Datos</h2><p class="ayuda">Proyectos guardados en:<br><code>${esc(INFO.datos)}</code><br>Versión ${esc(INFO.version)}</p></div>
      </div><div>
        <div class="tarj"><h2 style="margin-top:0">Conexión con vMix</h2><p class="ayuda">Activa en vMix <b>Settings → Web Controller</b> (sin contraseña). Puerto por defecto 8088.</p>
          <div class="fila"><label class="c crece">IP del ordenador de vMix<input id="vIp"></label><label class="c">Puerto<input id="vPu" type="number" style="width:90px"></label><button class="rosa" id="vTest">Probar</button></div>
          <div id="vRes"></div></div>
        <div class="tarj"><h2 style="margin-top:0">Concursantes y público por internet</h2><p class="ayuda">Para concursantes que entran por vMix Call desde casa y para que vote el público con datos móviles. Crea un enlace público temporal con Cloudflare (gratis, sin cuenta). Por ese enlace <b>solo</b> se abren el pulsador personal de cada jugador y la votación; el resto pide el PIN. Los enlaces de pulsador y el QR de la votación pasan a usar la dirección de internet.</p>
          <div class="fila"><button id="tunB"></button><span class="crece" id="tunE"></span></div></div>
        <div class="tarj"><h2 style="margin-top:0">Simulador de vMix</h2><p class="ayuda">Para ensayar sin vMix: el programa manda las órdenes a un vMix de mentira y aquí ves qué haría el de verdad (qué cámara sale, qué overlay entra). Al apagarlo vuelve la conexión real.</p>
          <div class="fila"><button id="simB"></button><span class="ayuda crece" id="simE"></span></div><div id="simL" style="max-height:300px;overflow:auto;margin-top:8px"></div></div>
      </div></div>
        <div class="tarj"><h2 style="margin-top:0">Stream Deck, Companion y mando MIDI</h2><p class="ayuda"><b>Lo mejor con Companion:</b> el módulo propio <b>Estudio de Concursos</b> (archivo <code>estudio-concursos-*.tgz</code>, junto al programa). En Companion: Modules → <b>Import module package</b>, y añade la conexión con la IP de este ordenador y el puerto ${location.port || 8770}. Trae botones ya hechos, el color de quien pulsa, el marcador y el cronómetro en las teclas. Sin módulo, cada botón puede ser una petición web: <b>Generic HTTP</b>, acción <b>GET</b> con la dirección. Sirve igual para cualquier mando que pueda abrir una URL. Con un mando <b>MIDI</b> (pads, teclado, APC, nanoKONTROL…) conectado a este ordenador, pulsa «Asignar» y luego el botón del mando.</p>
          <div class="fila" style="margin-bottom:8px"><span class="ayuda crece">${LIVE.ctx && LIVE.ctx.plantilla ? 'Botones para el episodio en directo: <b>' + esc(LIVE.ctx.episodio.nombre) + '</b>' : 'Carga un episodio en Directo para ver también los botones de su concurso.'}</span><button class="peq" id="atTodo">Copiar lista</button></div>
          <p class="ayuda" id="midiEst"></p><div id="atajos" style="max-height:460px;overflow:auto"></div></div>`;
    if ($('#pinGu')) $('#pinGu').onclick = async () => { await api('/api/ajustes/pin', { method: 'POST', body: { pin: $('#pinSet').value } }); toast($('#pinSet').value.trim() ? 'PIN guardado' : 'PIN quitado'); ir('salidas'); };
    $$('[data-c]', m).forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.c).then(() => toast('Copiado')).catch(() => toast('Selecciona y copia a mano', true)); });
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
        return `<tr><td>${esc(l)}</td><td><span class="url" style="display:block;font-size:11px">${esc(u)}</span></td><td><button class="peq" data-c="${esc(u)}">Copiar</button></td><td style="white-space:nowrap"><button class="peq ${apr ? 'oro' : m ? 'on' : ''}" data-midi="${esc(ruta(u))}" data-n="${esc(l)}" title="Asignar a un botón del mando MIDI">${apr ? 'Pulsa en el mando…' : m ? '🎹 ' + esc(m.clave) : '🎹 Asignar'}</button>${m ? `<button class="peq" data-quitar="${esc(ruta(u))}">✕</button>` : ''}</td></tr>`; }).join('') + '</table>';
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
    pintaTun();
    pintaSim(); clearInterval(pintaSim.t); pintaSim.t = setInterval(pintaSim, 1000);
    pintaConex();
  };
  function listaAtajos(base) {
    const A = base + '/atajo/', conPin = u => INFO.pin ? u + (u.includes('?') ? '&' : '?') + 'pin=' + encodeURIComponent(INFO.pin) : u, L = [['Comunes'], ['', 'Presentar (entrada)', A + 'presentar'], ['', 'Deshacer', A + 'deshacer'], ['', 'Escena: concurso', A + 'escena/juego'], ['', 'Escena: solo letrero', A + 'escena/portada'], ['', 'Escena: vacía', A + 'escena/vacia'],
      ['', 'Pantalla completa / dividida', A + 'diseno/alternar'], ['', 'Marcador visible / oculto', A + 'marcador/alternar'], ['', 'Cronómetro iniciar / pausar', A + 'crono/alternar'], ['', 'Cronómetro reiniciar a 30 s', A + 'crono/reiniciar/30'],
      ['', 'Cronómetro visible / oculto', A + 'crono/visible/alternar'], ['', 'Rótulo invitado', A + 'rotulo/invitado/alternar'], ['', 'Rótulo presentadores', A + 'rotulo/presentador/alternar'], ['', 'Guías', A + 'guias/alternar'], ['', 'Ensayo', A + 'ensayo/alternar'], ['', 'Estado (JSON, para mostrar puntos)', A + 'estado'], ['Escaleta'], ['', 'Siguiente concurso', A + 'escaleta/siguiente'], ['', 'Concurso anterior', A + 'escaleta/anterior'], ['', 'Primer concurso', A + 'escaleta/primero']];
    (LIVE.ctx && LIVE.ctx.episodio ? LIVE.ctx.episodio.jugadores || [] : []).forEach((j, i) => L.push(['', `Turno: ${j.nombre}`, A + 'turno/' + i], ['', `+100 a ${j.nombre}`, A + `puntos/${i}/100`], ['', `−100 a ${j.nombre}`, A + `puntos/${i}/-100`]));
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
    comunes: [['Ctrl + Z', 'Deshacer la última acción'], ['Av Pág / Re Pág', 'Siguiente / anterior concurso de la escaleta'], ['?', 'Ver los atajos']],
    paneles: [['A … H', 'Iluminar la casilla con esa letra'], ['Intro', 'Revelar la casilla iluminada'], ['Retroceso', 'Tapar la casilla iluminada']],
    letras: [['A … Z, Ñ', 'Pedir esa letra']],
    masomenos: [['↑ / ↓', 'El concursante dice más / menos'], ['Intro', 'Revelar la cifra'], ['→', 'Siguiente pareja']],
    revelado: [['Espacio', 'Descubrir una parte'], ['Intro', 'Resolver'], ['← / →', 'Imagen anterior / siguiente']],
    tablero: [['Intro', 'Mostrar respuesta / volver al tablero']],
    respuestas: [['1 … 8', 'Destapar esa respuesta'], ['X', 'Fallo (sale la X grande)'], ['Intro', 'Mostrar la pregunta']],
    rosco: [['Intro', 'Acierto'], ['F o Supr', 'Fallo'], ['P', 'Pasapalabra'], ['Espacio', 'Empezar o seguir el tiempo']]
  };
  const tablaAtajos = mods => '<table class="t">' + mods.flatMap(k => (ATAJOS[k] || []).map(([t, d]) => `<tr><td style="width:160px"><kbd>${esc(t)}</kbd></td><td>${esc(d)}</td><td class="ayuda">${k === 'comunes' ? 'Siempre' : esc((MODS[k] || {}).nombre || '')}</td></tr>`)).join('') + '</table>';
  PAGINAS.ayuda = m => {
    m.innerHTML = `<h1>Ayuda</h1><p class="sub">Estudio de Concursos ${esc(INFO.version || '')}. Guía rápida; el manual completo en PDF va junto al programa.</p>
      <div class="col2"><div>
        <div class="tarj"><h2 style="margin-top:0">Antes del programa</h2><ol class="check">
          <li><b>Plantillas:</b> el tipo de concurso, sus reglas, sonidos y aspecto. Prueba a la derecha sin tocar el directo.</li>
          <li><b>Contenido:</b> las fotos, preguntas o frases de cada episodio. Suelta varias fotos de golpe.</li>
          <li><b>Tema:</b> colores, letras, fondo y efectos de todo el programa.</li>
          <li><b>Salidas y vMix:</b> copia la dirección y añádela en vMix como <i>Web Browser</i> 1920×1080. Pulsa «Probar» para ver si vMix responde.</li>
          <li><b>Directo → Escaleta:</b> pon los concursos de la emisión en orden.</li>
          <li><b>Ensayo:</b> en Directo activa «Ensayo» para practicar sin mandar órdenes a vMix.</li></ol></div>
        <div class="tarj"><h2 style="margin-top:0">Durante el programa</h2><ol class="check">
          <li>Deja abierta la ventana negra del programa.</li>
          <li>Carga el episodio (o «Siguiente» en la escaleta) y pulsa <b>Presentar</b> para la entrada animada.</li>
          <li>Cualquier error se arregla con <b>Deshacer</b> (Ctrl + Z).</li>
          <li>Si el ordenador o el programa se cierran, al volver a cargar el episodio sigue donde estaba.</li>
          <li>Desde una tablet: <code>http://IP:8770/control</code>. Desde un Stream Deck o un mando MIDI: «Salidas y vMix».</li></ol></div>
        <div class="tarj"><h2 style="margin-top:0">Si algo falla</h2><ul class="check">
          <li><b>vMix no muestra nada:</b> mira en «Salidas y vMix → Conectados ahora». Si no sale, revisa la dirección y la IP, y que la ventana negra siga abierta. En vMix, clic derecho en la entrada → <i>Reload</i>.</li>
          <li><b>No se oye:</b> la entrada Web Browser de vMix tiene su propio canal de audio; súbelo en el mezclador.</li>
          <li><b>Va a tirones:</b> Tema → «Modo ligero» y, si hace falta, quita polvo y focos.</li>
          <li><b>He borrado algo:</b> Inicio → «Copias automáticas» → Restaurar.</li>
          <li><b>El programa no arranca porque el puerto está ocupado:</b> ya está abierto en otra ventana; se abre el navegador solo.</li>
          <li>El registro de errores está en <code>${esc(INFO.datos || 'Proyectos')}/registro.log</code>.</li></ul></div>
      </div><div>
        <div class="tarj"><h2 style="margin-top:0">Atajos de teclado (pestaña Directo)</h2>${tablaAtajos(Object.keys(ATAJOS))}</div>
        <div class="tarj"><h2 style="margin-top:0">Los concursos</h2>${Object.values(MODS).map(d => `<h3>${esc(d.nombre)} <small class="ayuda">· ${esc(d.como || '')}</small></h3><p class="ayuda" style="margin:0 0 6px">${esc(d.descripcion)}</p>`).join('')}</div>
      </div></div>`;
  };
  addEventListener('keydown', ev => {
    if (ev.key !== '?' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const mod = LIVE.ctx && LIVE.ctx.plantilla ? LIVE.ctx.plantilla.modulo : null;
    modal('Atajos de teclado', tablaAtajos(['comunes'].concat(mod && ATAJOS[mod] ? [mod] : Object.keys(ATAJOS).slice(1))));
  });

  /* ================= DIRECTO ================= */
  async function cargarDirecto(id) {
    const r = await api('/api/directo/cargar', { method: 'POST', body: { episodio: id } });
    INFO.directo = id; toast(r.recuperada ? 'Recuperada la partida donde se quedó' : 'Episodio cargado en directo');
  }
  const enviarVivo = a => { if (!LIVE_CON.enviar({ t: 'accion', a })) toast('Sin conexión con el programa', true); };

  /* botones del módulo (sirve para directo y para la prueba) */
  function controlesModulo(cont, st, enviar, compacto) {
    const ctx = st.ctx, e = st.estado;
    if (!ctx || !ctx.plantilla || !e) { cont.innerHTML = '<p class="ayuda">Sin partida.</p>'; return; }
    const mod = ctx.plantilla.modulo, d = ctx.modulo, items = ctx.episodio.contenido.items || [], m = e.mod;
    const accion = (a, args) => enviar({ m: 'mod', a, args: args || {} });
    let html = `<div class="botonera" style="margin-bottom:10px">${(st.acciones || []).map(b => `<button class="${b.estilo || ''}" data-acc="${b.id}" ${b.activo === false ? 'disabled' : ''}>${esc(b.label)}</button>`).join('')}<button data-acc="reiniciar">↺ Reiniciar</button></div>`;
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
      html += `<div class="botonera">${items.map((x, i) => `<button class="peq ${i === m.actual && !m.terminado ? 'on' : ''}" style="min-width:34px;${m.e[i] === 1 ? 'background:var(--ok);border-color:var(--ok)' : m.e[i] === 2 ? 'background:var(--mal);border-color:var(--mal)' : ''}" data-it="ir" data-i="${i}" title="Ir a esta letra">${esc((x.letra || '?').toUpperCase())}</button>`).join('')}</div>`;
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
    }
    cont.innerHTML = html;
    $$('[data-acc]', cont).forEach(b => b.onclick = () => b.dataset.acc === 'reiniciar' ? (compacto || confirm('¿Reiniciar el concurso? Se tapa todo (se puede deshacer).')) && enviar({ m: 'reiniciar' }) : accion(b.dataset.acc));
    $$('[data-it]', cont).forEach(b => b.onclick = () => accion(b.dataset.it, { i: Number(b.dataset.i) }));
    $$('[data-elegir]', cont).forEach(b => b.onclick = () => accion('elegir', { k: b.dataset.elegir }));
    $$('[data-ir]', cont).forEach(b => b.onclick = () => accion('ir', { i: Number(b.dataset.ir) }));
    $$('[data-l]', cont).forEach(b => b.onclick = () => accion('letra', { l: b.dataset.l }));
    $$('[data-acc2]', cont).forEach(b => b.onclick = () => accion(b.dataset.acc2));
    $$('[data-dev]', cont).forEach(b => b.onclick = () => accion('devolver', { i: Number(b.dataset.dev) }));
  }

  PAGINAS.directo = m => {
    m.innerHTML = `<div class="vivo-cab" id="vCab"></div><div id="dEsc"></div><div class="dgrid"><div>
        <div class="tarj"><div id="dMod"></div></div>
        <div class="tarj" id="dPul"></div>
        <div class="tarj" id="dVot"></div>
        <div class="tarj" id="dEscEd"></div>
      </div><div>
        <div class="tarj" style="padding:10px"><div class="prev"><iframe src="/salida/principal?preview=1&mute=1"></iframe></div><p class="ayuda" style="margin:6px 0 0">Copia de la salida (sin sonido). Lo que se ve aquí es lo que sale en vMix.</p></div>
        <div class="tarj" id="dCom"></div>
        <div class="tarj"><h2 style="margin-top:0">Comprobaciones</h2><ul class="check ayuda" id="dChk"></ul></div>
      </div></div>`;
    pintaDirecto();
  };
  function pintaDirecto() {
    if (PAGINA !== 'directo' || !$('#vCab')) return;
    const { ctx, estado: e } = LIVE;
    const opts = (P ? P.episodios : []).map(x => `<option value="${x.id}" ${INFO.directo === x.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('');
    $('#vCab').className = 'vivo-cab' + (e && e.ensayo ? ' ensayo' : '');
    $('#vCab').innerHTML = `${e ? '<i class="luz"></i>' : ''}<h1 style="margin:0">${e ? (e.ensayo ? 'ENSAYO' : 'EN DIRECTO') : 'Directo'}</h1><span class="crece" style="flex:1"></span><select id="dEp"><option value="">— Elegir episodio —</option>${opts}</select><button class="rosa" id="dCar">Cargar</button><button id="dUndo" ${e ? '' : 'disabled'} title="Ctrl+Z">↶ Deshacer</button>`;
    $('#dCar').onclick = async () => { const id = $('#dEp').value; if (!id) return; if (e && INFO.directo && INFO.directo !== id && !confirm('Hay otro episodio en directo. ¿Cambiar?')) return; await guardarYa(); await cargarDirecto(id); };
    $('#dUndo').onclick = () => enviarVivo({ m: 'deshacer' });
    pintaEscaleta();
    if (!e || !ctx || !ctx.plantilla) { $('#dMod').innerHTML = '<p class="ayuda">Elige un episodio arriba y pulsa <b>Cargar</b>. Si el programa se cerró a mitad, al cargar se recupera donde estaba.</p>'; $('#dCom').innerHTML = ''; pintaChecks(); return; }
    controlesModulo($('#dMod'), LIVE, enviarVivo, false);
    pintaPulsadores(); pintaVotacion();
    if (escribiendoEn($('#dCom'))) return;
    const js = ctx.episodio.jugadores || [], r = e.rotulos, coms = String((ctx.plantilla.escena || {}).comodines || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
    $('#dCom').innerHTML = `<h2 style="margin-top:0">Escena</h2>
      <div class="botonera"><button class="oro" id="cPres" title="Animación de entrada">✨ Presentar</button>${[['juego', 'Concurso'], ['portada', 'Solo letrero'], ['vacia', 'Vacía']].map(([k, l]) => `<button data-esc="${k}" class="${e.escena === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="botonera" style="margin-top:6px">${[['completo', 'Pantalla completa'], ['dividido', 'Pantalla dividida']].map(([k, l]) => `<button data-dis="${k}" class="${e.diseno === k ? 'on' : ''}">${l}</button>`).join('')}<button id="cGui" class="${e.guias ? 'on' : ''}">Guías</button><button id="cEns" class="${e.ensayo ? 'on' : ''}" title="En ensayo no se mandan órdenes a vMix">Ensayo</button></div>
      ${e.diseno === 'dividido' ? `<h2>Rótulos</h2>${['invitado', 'presentador'].map(k => `<div class="fila" style="margin-bottom:6px"><input class="crece" data-rn="${k}" value="${esc(r[k].nombre || '')}" placeholder="Nombre"><input class="crece" data-rd="${k}" value="${esc(r[k].detalle || '')}" placeholder="Detalle"><button class="peq ${r[k].visible !== false ? 'on' : ''}" data-rv="${k}">${r[k].visible !== false ? 'Visible' : 'Oculto'}</button></div>`).join('')}` : ''}
      ${js.length ? `<h2>Marcador <button class="peq ${e.marcador.visible ? 'on' : ''}" id="cMar">${e.marcador.visible ? 'Visible' : 'Oculto'}</button> <button class="peq ${e.desempate && e.desempate.activo ? 'on oro' : ''}" id="cDes" title="Solo pueden pulsar los empatados en cabeza">${e.desempate && e.desempate.activo ? '✕ Terminar desempate' : '⚔ Desempate'}</button></h2><div class="marc">${js.map((j, i) => { const ap = (e.marcador.apuestas || [])[i], usados = (e.marcador.comodines || [])[i] || [];
        return `<div class="j ${e.marcador.turno === i ? 'turno' : ''}" style="flex-wrap:wrap"><i style="width:12px;height:12px;border-radius:50%;background:${esc(j.color)}"></i><span class="nm">${esc(j.nombre)}${e.desempate && e.desempate.activo && e.desempate.jugadores.includes(i) ? ' ⚔' : ''}</span><button class="peq" data-tu="${i}">${e.marcador.turno === i ? '★ Turno' : 'Turno'}</button><button class="peq" data-pu="${i}" data-d="-50">−50</button><button class="peq" data-pu="${i}" data-d="50">+50</button><span class="pt">${e.marcador.puntos[i] || 0}</span><button class="peq" data-ed="${i}">✎</button>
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
    $$('[data-com]', S).forEach(b => b.onclick = () => { const j = Number(b.dataset.com), n = b.dataset.n, usado = ((e.marcador.comodines || [])[j] || []).includes(n); if (usado) { if (confirm(`¿Devolver el comodín «${n}» a ${js[j].nombre}?`)) enviarVivo({ m: 'comodin', j, nombre: n, devolver: true }); } else enviarVivo({ m: 'comodin', j, nombre: n }); });
    $$('[data-apset]', S).forEach(b => b.onclick = () => { const j = b.dataset.apset, v = $(`[data-apin="${j}"]`, S).value; if (v === '') return toast('Escribe la apuesta', true); enviarVivo({ m: 'apuesta', j: Number(j), v: Number(v) }); });
    $$('[data-apin]', S).forEach(i => i.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $(`[data-apset="${i.dataset.apin}"]`, S).click(); } });
    $$('[data-apok]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'resolverApuesta', j: Number(b.dataset.apok), ok: true }));
    $$('[data-apko]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'resolverApuesta', j: Number(b.dataset.apko), ok: false }));
    $$('[data-apx]', S).forEach(b => b.onclick = () => enviarVivo({ m: 'apuesta', j: Number(b.dataset.apx), v: null }));
    $$('[data-ed]', S).forEach(b => b.onclick = () => { const v = prompt('Puntos de ' + js[b.dataset.ed].nombre, e.marcador.puntos[b.dataset.ed] || 0); if (v !== null && !isNaN(Number(v))) enviarVivo({ m: 'setPuntos', j: Number(b.dataset.ed), v: Number(v) }); });
    $('#cCrV').onclick = () => enviarVivo({ m: 'crono', a: 'visible', v: !e.crono.visible });
    $('#cCrI').onclick = () => enviarVivo({ m: 'crono', a: 'iniciar' }); $('#cCrP').onclick = () => enviarVivo({ m: 'crono', a: 'pausar' });
    $('#cCrR').onclick = () => enviarVivo({ m: 'crono', a: 'reiniciar', segundos: Number($('#cCrS').value) || 30 });
    pintaChecks();
  }
  // No repintar mientras alguien escribe en esa tarjeta (llegan votos cada 300 ms): se repinta al salir del campo
  function escribiendoEn(cont) {
    const a = document.activeElement; if (!cont || !a || !cont.contains(a) || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) return false;
    if (!a.dataset.repinta) { a.dataset.repinta = '1'; a.addEventListener('blur', () => setTimeout(pintaDirecto, 50), { once: true }); }
    return true;
  }
  /* ---------- pulsadores ---------- */
  function pintaPulsadores() {
    const c = $('#dPul'), { ctx, estado: e } = LIVE; if (!c || !e) return;
    const js = ctx.episodio.jugadores || [], Pu = e.pulsador || {}, con = CONEX.pulsadores || [], teclas = (P && P.ajustes.teclasPulsador) || {};
    if (!js.length) { c.innerHTML = '<h2 style="margin-top:0">Pulsadores</h2><p class="ayuda">Añade jugadores en Contenido para usar pulsadores.</p>'; return; }
    const nom = j => esc((js[j] || {}).nombre || '?');
    const est = Pu.armado ? '<span class="tag vivo">ARMADOS</span>' : Pu.ganador >= 0 ? `<span class="tag" style="background:var(--oro);color:#2a1300">Primero: ${nom(Pu.ganador)}</span>` : '<span class="tag">Desarmados</span>';
    c.innerHTML = `<h2 style="margin-top:0">Pulsadores ${est}</h2>
      <div class="botonera"><button class="rosa" id="puA">⚡ Armar</button><button id="puD" ${Pu.armado ? '' : 'disabled'}>Desarmar</button><button id="puR" ${Pu.ganador >= 0 ? '' : 'disabled'} title="Tras un fallo: vuelve a armar sin quien ha fallado">✗ Fallo: rearmar sin ${Pu.ganador >= 0 ? nom(Pu.ganador) : '…'}</button><button id="puZ">↺ Todos otra vez</button></div>
      ${Pu.excluidos && Pu.excluidos.length ? `<p class="ayuda">Fuera en esta pregunta: ${Pu.excluidos.map(nom).join(', ')}</p>` : ''}
      ${Pu.orden && Pu.orden.length ? `<ol style="margin:8px 0 0;padding-left:22px">${Pu.orden.map((o, k) => `<li><b>${nom(o.j)}</b> ${k === 0 ? '· primero' : o.tarde ? '· después de decidir' : `· +${(o.ms / 1000).toFixed(3)} s`}</li>`).join('')}</ol>` : ''}
      <div class="fila" style="margin-top:10px;gap:6px">${js.map((j, i) => { const n = con.filter(x => x.j === i).length, t = teclas[i]; return `<span class="tag" style="${n ? 'background:#12301f;color:#bff5d6' : ''}" title="${n ? 'Móvil conectado' : 'Sin móvil'}">${n ? '📱' : '○'} ${esc(j.nombre)}${t ? ' · ' + esc(nombreTecla(t)) : ''}</span>`; }).join('')}</div>
      <div class="botonera" style="margin-top:8px"><button class="peq" id="puEnl">📱 Enlaces para móviles</button><button class="peq" id="puTec">⌨ Teclas y mandos USB</button></div>`;
    $('#puA').onclick = () => enviarVivo({ m: 'pulsador', a: 'armar' }); $('#puD').onclick = () => enviarVivo({ m: 'pulsador', a: 'desarmar' });
    $('#puR').onclick = () => enviarVivo({ m: 'pulsador', a: 'rearmarSin' }); $('#puZ').onclick = () => enviarVivo({ m: 'pulsador', a: 'reiniciar' });
    $('#puEnl').onclick = enlacesPulsador; $('#puTec').onclick = teclasPulsador;
  }
  async function enlacesPulsador() {
    const base = (LIVE.ctx.enlaces || {}).base || location.origin, r = await api('/api/pulsadores/enlaces?base=' + encodeURIComponent(base));
    modal('Enlaces de pulsador para móviles', `<p class="ayuda">Cada concursante abre <b>su</b> enlace en el móvil (o escanea su QR). Es personal: solo sirve para pulsar y no pide PIN. Los móviles tienen que estar en la misma red que este ordenador, o usa el enlace por internet de «Salidas y vMix».</p>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">${r.enlaces.map(x => `<div class="rec" style="padding:10px;text-align:center"><b>${esc(x.nombre)}</b><img src="/api/qr?texto=${encodeURIComponent(x.url)}" style="width:100%;background:#fff;border-radius:8px;margin:8px 0"><div class="fila"><span class="url" style="font-size:11px">${esc(x.url)}</span><button class="peq" data-cp="${esc(x.url)}">Copiar</button></div></div>`).join('')}</div>`,
      c => $$('[data-cp]', c).forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.cp).then(() => toast('Copiado'))));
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
    } catch (e) {}
    requestAnimationFrame(leerMandos);
  })();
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
    cab.innerHTML = es.length ? `<div class="tarj fila" style="padding:8px 12px;gap:6px"><b style="color:var(--oro)">ESCALETA</b><button class="peq" id="eAnt" ${pos <= 0 ? 'disabled' : ''}>◀ Anterior</button>
      <div class="fila crece" style="gap:4px;overflow:auto;flex-wrap:nowrap">${es.map((id, i) => `<span class="tag ${i === pos ? 'vivo' : ''}" style="padding:5px 10px;${i < pos ? 'opacity:.45' : ''}">${i + 1}. ${esc(nom(id))}</span>`).join('')}</div>
      <button class="rosa" id="eSig" ${pos >= es.length - 1 ? 'disabled' : ''} title="Atajo: Re Pág">${pos < 0 ? 'Empezar ▶' : 'Siguiente ▶'}</button></div>` : '';
    if ($('#eAnt')) { $('#eAnt').onclick = () => pasoEscaleta('anterior'); $('#eSig').onclick = () => pasoEscaleta(pos < 0 ? 'primero' : 'siguiente'); }
    if (!ed || escribiendoEn(ed)) return;
    const fuera = P.episodios.filter(e => !es.includes(e.id));
    ed.innerHTML = `<h2 style="margin-top:0">Escaleta del programa</h2><p class="ayuda">El orden de los concursos de la emisión. «Siguiente» carga el próximo (también desde el Stream Deck o el mando MIDI).</p>
      ${es.map((id, i) => `<div class="fila" style="margin-bottom:4px"><b style="width:22px">${i + 1}</b><span class="crece">${esc(nom(id))}${i === pos ? ' <span class="tag vivo">EN DIRECTO</span>' : ''}</span><button class="peq" data-eu="${i}" ${i ? '' : 'disabled'}>▲</button><button class="peq" data-ed="${i}" ${i < es.length - 1 ? '' : 'disabled'}>▼</button><button class="peq" data-ex="${i}">✕</button></div>`).join('') || '<p class="ayuda">Vacía.</p>'}
      ${fuera.length ? `<div class="fila" style="margin-top:8px"><select id="eAdd" class="crece">${fuera.map(e => `<option value="${e.id}">${esc(e.nombre)}</option>`).join('')}</select><button class="peq" id="eAddB">＋ Añadir</button></div>` : ''}`;
    $$('[data-eu]', ed).forEach(b => b.onclick = () => { const i = +b.dataset.eu;[es[i - 1], es[i]] = [es[i], es[i - 1]]; cambiado(); pintaEscaleta(); });
    $$('[data-ed]', ed).forEach(b => b.onclick = () => { const i = +b.dataset.ed;[es[i + 1], es[i]] = [es[i], es[i + 1]]; cambiado(); pintaEscaleta(); });
    $$('[data-ex]', ed).forEach(b => b.onclick = () => { es.splice(+b.dataset.ex, 1); cambiado(); pintaEscaleta(); });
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
      <div class="fila" style="margin:10px 0"><label class="c">Puntos al pasar de concurso<select id="prP"><option value="arrastrar">Se suman (se llevan)</option><option value="cero">Cada concurso empieza de cero</option></select></label></div>
      <p class="ayuda" style="margin-bottom:4px">Tras cada concurso, ¿cuántos siguen? (vacío = todos)</p>
      ${es.map((id, i) => i < es.length - 1 ? `<div class="fila" style="margin-bottom:4px"><span class="crece">${i + 1}. ${esc(nom(id))}</span><label class="fila" style="gap:6px">pasan <input type="number" min="1" style="width:70px" data-pa="${id}" value="${pr.pasan[id] || ''}"></label></div>` : '').join('')}
      ${info ? `<div class="tarj" style="margin-top:10px;padding:10px"><b>Clasificación del programa</b>${info.jugadores.map(j => `<div class="fila" style="${j.sigue ? '' : 'opacity:.45;text-decoration:line-through'}"><span style="width:12px;height:12px;border-radius:50%;background:${esc(j.color || '#888')}"></span><span class="crece">${esc(j.nombre)}</span><b>${j.puntos}</b></div>`).join('')}
        <button class="peq" id="prR" style="margin-top:6px">↺ Empezar el programa de nuevo</button></div>` : ''}` : ''}`;
    ed.appendChild(div);
    $('#prA', div).onchange = e => { pr.activo = e.target.checked; if (pr.activo && !pr.jugadores.length) { const ep = P.episodios.find(x => x.id === es[0]); pr.jugadores = clone((ep && ep.jugadores) || []).slice(0, 8); if (!pr.jugadores.length) pr.jugadores = [{ nombre: 'Jugador 1', color: '#ff3d63' }, { nombre: 'Jugador 2', color: '#3d6bff' }]; } cambiado(); pintaEscaleta(); };
    if (!pr.activo) return;
    const pintaJ = () => { $('#prJ', div).innerHTML = pr.jugadores.map((j, i) => `<div class="fila" style="margin-bottom:4px"><input type="color" value="${esc(j.color || '#ff3d63')}" data-pc="${i}"><input class="crece" value="${esc(j.nombre)}" data-pn="${i}"><input placeholder="Cámara vMix" style="width:120px" value="${esc(j.camara || '')}" data-pk="${i}"><button class="peq" data-px="${i}">🗑</button></div>`).join('');
      $$('[data-pn]', div).forEach(x => x.oninput = () => { pr.jugadores[+x.dataset.pn].nombre = x.value; cambiado(); });
      $$('[data-pc]', div).forEach(x => x.oninput = () => { pr.jugadores[+x.dataset.pc].color = x.value; cambiado(); });
      $$('[data-pk]', div).forEach(x => x.oninput = () => { pr.jugadores[+x.dataset.pk].camara = x.value; cambiado(); });
      $$('[data-px]', div).forEach(x => x.onclick = () => { pr.jugadores.splice(+x.dataset.px, 1); cambiado(); pintaJ(); }); };
    pintaJ();
    $('#prJA', div).onclick = () => { pr.jugadores.push({ nombre: 'Jugador ' + (pr.jugadores.length + 1), color: ['#ff3d63', '#3d6bff', '#2f9e5f', '#f5b82e'][pr.jugadores.length % 4] }); cambiado(); pintaJ(); };
    $('#prP', div).value = pr.puntos || 'arrastrar'; $('#prP', div).onchange = e => { pr.puntos = e.target.value; cambiado(); };
    $$('[data-pa]', div).forEach(x => x.oninput = () => { const n = parseInt(x.value); if (n > 0) pr.pasan[x.dataset.pa] = n; else delete pr.pasan[x.dataset.pa]; cambiado(); });
    if ($('#prR', div)) $('#prR', div).onclick = async () => { if (!confirm('¿Empezar el programa de nuevo? Vuelven todos los jugadores con 0 puntos.')) return; await guardarYa(); await api('/atajo/programa/reiniciar'); toast('Programa reiniciado'); };
  }
  setInterval(() => { const t = $('#cCrT'), c = LIVE.estado && LIVE.estado.crono; if (t && c) { const s = c.corriendo ? Math.max(0, (c.finEn - LIVE_CON.ahora()) / 1000) : c.restante; t.textContent = Math.ceil(s) + ' s'; } }, 200);
  function pintaChecks() {
    const el = $('#dChk'); if (!el) return; const e = LIVE.estado;
    const items = [[CONEX.salidas.length > 0, CONEX.salidas.length ? `Salida conectada (${CONEX.salidas.map(s => s.salida).join(', ')})` : 'Ninguna salida conectada: añade la entrada Web Browser en vMix'],
      [!!e, e ? 'Episodio cargado' : 'Ningún episodio cargado'], [!(e && e.ensayo), e && e.ensayo ? 'Modo ensayo activado: no se mandan órdenes a vMix' : 'Modo directo'], [!(e && e.guias), e && e.guias ? 'Las guías están visibles en la salida' : 'Guías ocultas']];
    el.innerHTML = items.map(([ok, t]) => `<li><span class="${ok ? 'bien' : 'mal'}">${ok ? '✓' : '✗'}</span> ${esc(t)}</li>`).join('');
  }
  addEventListener('keydown', ev => {
    if (PAGINA === 'directo' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && (ev.key === 'PageDown' || ev.key === 'PageUp')) { ev.preventDefault(); pasoEscaleta(ev.key === 'PageDown' ? (escaleta().indexOf(INFO.directo) < 0 ? 'primero' : 'siguiente') : 'anterior'); return; }
    if (PAGINA !== 'directo' || !LIVE.estado || !LIVE.ctx || !LIVE.ctx.plantilla) return;
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); enviarVivo({ m: 'deshacer' }); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const mod = LIVE.ctx.plantilla.modulo, m = LIVE.estado.mod, k = ev.key.toUpperCase();
    const A = (a, args) => { enviarVivo({ m: 'mod', a, args: args || {} }); ev.preventDefault(); };
    if (mod === 'masomenos') { if (ev.key === 'ArrowUp') A('mas'); else if (ev.key === 'ArrowDown') A('menos'); else if (ev.key === 'Enter') A('revelar'); else if (ev.key === 'ArrowRight') A('siguiente'); return; }
    if (mod === 'revelado') { if (ev.key === ' ') A('descubrir'); else if (ev.key === 'Enter') A('resolver'); else if (ev.key === 'ArrowRight') A('siguiente'); else if (ev.key === 'ArrowLeft') A('anterior'); return; }
    if (mod === 'respuestas') { if (/^[1-8]$/.test(ev.key)) A('revelar', { i: Number(ev.key) - 1 }); else if (k === 'X') A('fallo'); else if (ev.key === 'Enter') A('mostrarPregunta'); return; }
    if (mod === 'rosco') { if (ev.key === 'Enter') A('acierto'); else if (ev.key === 'Delete' || k === 'F') A('fallo'); else if (k === 'P') A('pasa'); else if (ev.key === ' ') A('empezar'); return; }
    if (mod === 'tablero') { if (ev.key === 'Enter') A(m.fase === 'pregunta' ? 'mostrarRespuesta' : 'cerrar'); return; }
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
  const MIDI = { acc: null, aprendiendo: null, cc: {}, repintar: null, entradas: () => MIDI.acc ? [...MIDI.acc.inputs.values()].map(i => i.name) : [] };
  async function iniciarMidi(avisar) {
    if (MIDI.acc) return true;
    if (!navigator.requestMIDIAccess) { if (avisar) toast('Este navegador no permite MIDI. Usa Chrome o Edge en este ordenador (localhost).', true); return false; }
    try { MIDI.acc = await navigator.requestMIDIAccess(); } catch (e) { if (avisar) toast('No se ha dado permiso para usar MIDI', true); return false; }
    const enganchar = () => MIDI.acc.inputs.forEach(i => i.onmidimessage = alMidi);
    enganchar(); MIDI.acc.onstatechange = () => { enganchar(); if (MIDI.repintar && PAGINA === 'salidas') MIDI.repintar(); };
    return true;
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
    if (msg.t === 'completo') { LIVE.ctx = msg.ctx; LIVE.estado = msg.estado; LIVE.acciones = msg.acciones || []; INFO.directo = msg.ctx && msg.ctx.episodio ? msg.ctx.episodio.id : null; pintaDirecto(); }
    else if (msg.t === 'estado') { LIVE.estado = msg.estado; LIVE.acciones = msg.acciones || []; pintaDirecto(); }
    else if (msg.t === 'conexiones') { CONEX = msg; pintaConex(); pintaChecks(); if (PAGINA === 'directo') { pintaPulsadores(); pintaVotacion(); } }
    else if (msg.t === 'aviso') toast(msg.texto, msg.error || msg.nivel === 'error');
    else if (msg.t === 'fuente') { const e = P && P.episodios.find(x => x.id === msg.episodio); if (e) { if (msg.items) e.contenido.items = msg.items; e.fuente = Object.assign(e.fuente || {}, msg.fuente); if (PAGINA === 'contenido' && UI.pintaFuente) UI.pintaFuente(e.id); } }
  }, ok => { $('#conex').textContent = ok ? '● Conectado' : '● Sin conexión'; $('#conex').className = ok ? 'bien' : 'mal'; });

  function pedirPin() {
    return new Promise(ok => {
      modal('PIN de acceso', `<p class="ayuda">Este programa tiene PIN para los equipos que no son el ordenador del programa. Pídeselo a quien lo maneja.</p><div class="fila"><input id="pinIn" type="password" inputmode="numeric" class="crece" placeholder="PIN" autofocus><button class="rosa" id="pinOk">Entrar</button></div>`, c => {
        $('#mcerrar').style.display = 'none';
        const enviar = async () => { const r = await fetch('/api/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('#pinIn', c).value }) }); if (r.ok) { $('#mcerrar').style.display = ''; cerrarModal(); ok(); } else toast('PIN incorrecto', true); };
        $('#pinOk', c).onclick = enviar; $('#pinIn', c).onkeydown = e => { if (e.key === 'Enter') enviar(); }; $('#pinIn', c).focus();
      });
    });
  }

  /* ---------------- arranque ---------------- */
  (async () => {
    if (SOLO_DIRECTO) document.body.classList.add('solo-directo');
    $('#idioma').value = window.IDIOMA || 'es'; $('#idioma').onchange = async e => { await guardarYa().catch(() => { }); await api('/api/idioma', { method: 'POST', body: { idioma: e.target.value } }); location.reload(); };
    try {
      INFO = await api('/api/info');
      while (INFO.pinRequerido && !INFO.autorizado) { await pedirPin(); INFO = await api('/api/info'); }
      MODS = (await api('/api/modulos')).modulos;
      $('#ver').textContent = 'v' + INFO.version;
      if (INFO.proyecto) await recargarProyecto();
      if (P && (P.ajustes.midi || []).length) iniciarMidi(false);
    } catch (e) { toast('No se pudo conectar con el programa: ' + e.message, true); }
    ir(SOLO_DIRECTO ? 'directo' : (location.hash.slice(1) in PAGINAS ? location.hash.slice(1) : 'inicio'));
  })();
  addEventListener('beforeunload', e => { if (tGuardar && $('#guardado').classList.contains('pend')) { guardar(); } });
})();
