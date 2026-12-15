'use strict';
// Fase 7 · Caos visto desde las pantallas (Chrome) y desde el mezclador. La regla: la salida nunca enseña una
// pantalla en blanco, un error ni un estado intermedio incoherente.
//   - kill -9 con 6 pantallas abiertas (salida, capa, recinto, presentador, Directo y pulsador) → se reconectan solas;
//   - corte de red de la salida de 2 s y 30 s (5 min con PLATOLIVE_CAOS_LARGO=1), con un proxy TCP que se corta →
//     conserva el último fotograma, no enseña avisos y se pone al día al volver;
//   - reloj del PC de la salida retrasado 10 min → ningún efecto;
//   - vMix apagado, lento (2 s) o con error 500 durante una transición con cortes → la emisión sigue y se avisa;
//   - OBS se cae a mitad de una transición → sigue, avisa y reconecta con espera creciente;
//   - imagen borrada del disco con el proyecto abierto → nada roto en la salida;
//   - audio bloqueado por la política de autoplay → aviso al operador;
//   - «Modo seguro»: no existe; lo más parecido es la escena «Vacía» → limpia en < 1 fotograma y se vuelve sin perder nada.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const net = require('net'), fs = require('fs'), path = require('path');
const { arrancar, espera, puertoLibre, hora } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { crearVmixFalso } = require('../utilidades/vmix-falso');
const { crearObsFalso } = require('../utilidades/obs-falso');

const H = {};
const TEXTO_FALLO = /sin conexi|desconect|reconect|error|no se puede|offline/i;

/** Proxy TCP entre la salida y el servidor que se puede «desenchufar» (corta lo abierto y rechaza lo nuevo). */
async function proxy(destino) {
  const p = await puertoLibre(), vivas = new Set(); let cortado = false;
  const srv = net.createServer(c => {
    if (cortado) return c.destroy();
    const s = net.connect(destino, '127.0.0.1'); vivas.add(c); vivas.add(s);
    c.pipe(s); s.pipe(c); const fin = () => { c.destroy(); s.destroy(); vivas.delete(c); vivas.delete(s); }; c.on('error', fin); s.on('error', fin); c.on('close', fin); s.on('close', fin);
  });
  await new Promise(r => srv.listen(p, '127.0.0.1', r));
  return { puerto: p, cortar() { cortado = true; vivas.forEach(x => x.destroy()); vivas.clear(); }, volver() { cortado = false; }, cerrar: () => new Promise(r => { vivas.forEach(x => x.destroy()); srv.close(r); }) };
}
const comparar = async (nav, a, b) => { const C = await nav.pagina('about:blank', { ancho: 100, alto: 100 }); const r = await C.evaluar(`(async () => { const c = async s => { const i = new Image(); await new Promise(o => { i.onload = o; i.src = 'data:image/png;base64,' + s; }); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, k.width, k.height).data; };
  const A = await c(${JSON.stringify(a)}), B = await c(${JSON.stringify(b)}); let n = 0, d = 0; for (let k = 0; k < A.length; k += 4 * 7) { n++; if (Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2]) > 60) d++; } return d / n; })()`); await C.cerrar(); return r; };

test('kill -9 con 6 pantallas abiertas: todas se reconectan solas y se ponen al día', { timeout: 120e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await S.post('/api/directo/accion', { m: 'marcador', v: true });
  const enl = (await S.get('/api/pulsadores/enlaces?base=' + encodeURIComponent(S.base))).enlaces[0].url;
  const nav = await abrirNavegador(); let S2 = null;
  try {
    const PANT = [['salida', '/salida/principal?mute=1'], ['capa', '/salida/capa?mute=1'], ['recinto', '/recinto'], ['presentador', '/presentador'], ['directo', '/#directo'], ['pulsador', enl.replace(S.base, '')]];
    const pgs = []; for (const [n, u] of PANT) pgs.push([n, await nav.pagina(S.base + u, { ancho: 1280, alto: 720 })]); await espera(2500);
    await S.matar(); await espera(1500); S2 = await arrancar({ datos: S.datos, puerto: S.puerto }); const t0 = Date.now();
    await S2.post('/api/directo/accion', { m: 'setPuntos', j: 0, v: 4242 });
    const r = {};
    for (const [n, pg] of pgs) {
      const ok = n === 'pulsador' ? `/conectado/.test(document.body.innerText) && !/desconectado/.test(document.body.innerText)` : `document.body.innerText.includes('4242') || [...document.querySelectorAll('*')].some(e => e.textContent === '4242')`;
      try { await pg.esperarA(ok, 15000); r[n] = (Date.now() - t0) + ' ms'; } catch (e) { r[n] = 'NO (' + (await pg.evaluar('document.body.innerText.slice(0, 80)')).replace(/\s+/g, ' ') + ')'; }
    }
    H.reinicio = r; console.log('  ' + JSON.stringify(r));
    for (const n of ['salida', 'capa', 'directo', 'pulsador']) assert.ok(/ms$/.test(r[n]), `${n}: ${r[n]}`);
  } finally { await nav.cerrar(); if (S2) await S2.parar(); S.borrar(); }
});

test('corte de red de la salida: conserva el último fotograma y se pone al día al volver', { timeout: 600e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await S.post('/api/directo/accion', { m: 'marcador', v: true });
  const X = await proxy(S.puerto), nav = await abrirNavegador(); H.red = {};
  try {
    const pg = await nav.pagina(`http://127.0.0.1:${X.puerto}/salida/principal?mute=1`, { ancho: 960, alto: 540 }); await espera(2500);
    await pg.enviar('Animation.enable'); await pg.enviar('Animation.setPlaybackRate', { playbackRate: 0 }); // fondo quieto para comparar
    const cortes = process.env.PLATOLIVE_CAOS_LARGO ? [2, 30, 300] : [2, 30];
    for (const [i, seg] of cortes.entries()) {
      await espera(800); const antes = (await pg.captura(null, { formato: 'png' })).toString('base64');
      X.cortar(); const t0 = Date.now();
      await S.post('/api/directo/accion', { m: 'setPuntos', j: 0, v: 700 + i }); // pasa algo mientras la salida está sin red
      await espera(seg * 500); const medio = (await pg.captura(null, { formato: 'png' })).toString('base64');
      const aviso = await pg.evaluar(`[...document.querySelectorAll('body *')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && ${TEXTO_FALLO}.test(n.textContent))).map(e => e.textContent.trim().slice(0, 40))`);
      await espera(Math.max(0, seg * 1000 - (Date.now() - t0))); X.volver(); const t1 = Date.now();
      let ms = null; try { await pg.esperarA(`[...document.querySelectorAll('*')].some(e => e.childElementCount === 0 && e.textContent.trim() === '${700 + i}') || document.body.innerText.includes('${700 + i}')`, 20000); ms = Date.now() - t1; } catch (e) { }
      const dif = await comparar(nav, antes, medio);
      H.red[seg + ' s'] = { cambioDurante: +(dif * 100).toFixed(2) + ' %', avisos: aviso, alDiaEn: ms == null ? 'NO' : ms + ' ms' };
      console.log(`  corte de ${seg} s: la imagen cambia un ${(dif * 100).toFixed(2)} % durante el corte · avisos ${JSON.stringify(aviso)} · al día ${ms == null ? 'NO' : 'en ' + ms + ' ms'}`);
      assert.ok(dif < 0.01, 'durante el corte se queda la última imagen'); assert.ok(ms != null && ms < 6000, 'al volver, se pone al día en < 6 s'); // los avisos, en PL-055
    }
    assert.deepEqual(pg.errores.filter(e => !/WebSocket|ERR_|net::/i.test(e)), []);
  } finally { await nav.cerrar(); await X.cerrar(); await S.parar(); S.borrar(); }
});

test('PL-055: durante un corte de red la salida no enseña ningún aviso (va en emisión)', () => {
  assert.ok(H.red && Object.keys(H.red).length, 'sin medir');
  for (const [k, v] of Object.entries(H.red)) assert.deepEqual(v.avisos, [], `corte de ${k}: la salida enseña ${JSON.stringify(v.avisos)}`);
});

test('reloj del PC de la salida retrasado 10 min: el crono y el giro mandan con la hora del servidor', { timeout: 90e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); const nav = await abrirNavegador();
  try {
    const normal = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 960, alto: 540 });
    const retrasada = await nav.pagina(null, { ancho: 960, alto: 540 });
    await retrasada.enviar('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const D = Date, off = -600000; const N = function (...a) { return a.length ? new D(...a) : new D(D.now() + off); }; N.now = () => D.now() + off; N.prototype = D.prototype; N.UTC = D.UTC; N.parse = D.parse; window.Date = N; })()` });
    await retrasada.navegar(S.base + '/salida/principal?mute=1'); await espera(2500);
    await S.post('/api/directo/accion', { m: 'crono', a: 'iniciar' }); await espera(3200);
    // cada página al frente antes de leer: una pestaña de fondo no pinta (requestAnimationFrame parado)
    const lee = async pg => { await pg.enviar('Page.bringToFront'); await espera(300); return pg.evaluar(`(document.querySelector('.crono .dig .bw') || document.querySelector('.crono .dig') || {}).textContent || ''`); };
    const a = await lee(normal), b = await lee(retrasada), fecha = await retrasada.evaluar('new Date().toISOString()');
    H.reloj = { normal: a, retrasada: b, horaDelPc: fecha }; console.log('  ' + JSON.stringify(H.reloj));
    assert.ok(a && a === b, `el crono marca lo mismo: ${a} / ${b}`);
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});

async function conMezclador(nombre, preparar, fn) {
  const S = await arrancar(); await S.sembrar();
  const P = await S.get('/api/proyecto'); await preparar(S, P);
  P.transiciones = [{ id: 'tr_m', nombre: 'Con cortes', tipo: 'directo', duracionTotal: 1500, puntoDeCorteMs: 600, pistas: [{ id: 'p_1', objetivo: 'capa' }],
    keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'opacidad', valor: 1 }], eventosMezclador: [100, 600, 1200].map((t, i) => ({ tiempoMs: t, plataforma: P.ajustes.mezclador, funcion: P.ajustes.mezclador === 'obs' ? 'escena' : 'Fade', input: P.ajustes.mezclador === 'obs' ? 'Camara' : 'e' + i })) }];
  await S.post('/api/proyecto', P, 'PUT'); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(300);
  const ctl = await S.cliente({ rol: 'control' }), sal = await S.cliente({ rol: 'salida', salida: 'principal' });
  try { return await fn(S, ctl, sal); } finally { ctl.cerrar(); sal.cerrar(); await S.parar(); S.borrar(); }
}
async function medirDirecto(S, ctl, sal) {
  const xs = []; for (let k = 1; k <= 12; k++) { const i = sal.recibidos.length, t0 = hora(); ctl.enviar({ t: 'accion', a: { m: 'setPuntos', j: 0, v: 9000 + k } }); await sal.esperar(m => m.t === 'estado', 3000, i).catch(() => null); xs.push(hora() - t0); await espera(120); }
  xs.sort((a, b) => a - b); return +xs[xs.length - 1].toFixed(1);
}

test('vMix apagado, lento (2 s) o con error 500 durante una transición con cortes: la emisión sigue y se avisa', { timeout: 120e3 }, async () => {
  H.vmix = {};
  for (const modo of ['apagado', 'lento', 'error500']) {
    const V = await crearVmixFalso(); if (modo === 'lento') V.modo({ retraso: 2000 }); if (modo === 'error500') V.modo({ error: 500 });
    const puertoV = modo === 'apagado' ? await puertoLibre() : V.puerto;
    H.vmix[modo] = await conMezclador('vmix', async (S, P) => { P.ajustes.vmix = Object.assign({}, P.ajustes.vmix, { ip: '127.0.0.1', puerto: puertoV }); P.ajustes.mezclador = 'vmix'; }, async (S, ctl, sal) => {
      const n0 = ctl.recibidos.length; await S.get('/atajo/transicion/tr_m');
      const peor = await medirDirecto(S, ctl, sal); await espera(1500);
      const T = (await S.get('/api/directo/estado')).estado.transicion;
      const avisos = ctl.recibidos.slice(n0).filter(r => r.m.t === 'aviso').map(r => r.m.texto);
      const estadoMez = (await S.get('/api/mezcladores')).vmix;
      return { peorAccionMs: peor, transicion: T && T.estado, avisosAlOperador: avisos.length, ejemplo: avisos[0], estadoMezclador: estadoMez };
    });
    V.cerrar(); console.log(`  vMix ${modo}: ${JSON.stringify(H.vmix[modo])}`);
    assert.ok(H.vmix[modo].peorAccionMs < 100, 'el directo no se bloquea'); assert.equal(H.vmix[modo].transicion, 'terminada'); assert.ok(H.vmix[modo].avisosAlOperador >= 1, 'se avisa al operador');
  }
});

test('OBS se cae a mitad de una transición: sigue, avisa y reconecta con espera creciente', { timeout: 120e3 }, async () => {
  const O = await crearObsFalso();
  H.obs = await conMezclador('obs', async (S, P) => { P.ajustes.mezclador = 'obs'; await S.post('/api/obs', { accion: 'conectar', host: '127.0.0.1', puerto: O.puerto, clave: '' }); for (let i = 0; i < 40 && !(await S.get('/api/obs')).conectado; i++) await espera(50); }, async (S, ctl, sal) => {
    const n0 = ctl.recibidos.length; await S.get('/atajo/transicion/tr_m'); await espera(350);
    O.modo({ rechazar: true }); O.cortar(); const tCorte = hora();
    const peor = await medirDirecto(S, ctl, sal); await espera(14000);
    const T = (await S.get('/api/directo/estado')).estado.transicion;
    const intentos = O.conexiones.filter(c => c.tipo === 'conecta' && c.t > tCorte).map(c => Math.round(c.t - tCorte));
    O.modo({}); for (let i = 0; i < 80 && !(await S.get('/api/obs')).conectado; i++) await espera(250);
    return { peorAccionMs: peor, transicion: T && T.estado, avisos: ctl.recibidos.slice(n0).filter(r => r.m.t === 'aviso' || /obs/i.test(JSON.stringify(r.m).slice(0, 200)) && r.m.t !== 'estado').length,
      reintentosMs: intentos, esperas: intentos.map((t, i) => i ? t - intentos[i - 1] : t), reconectado: (await S.get('/api/obs')).conectado };
  });
  await O.cerrar(); console.log('  ' + JSON.stringify(H.obs));
  assert.ok(H.obs.peorAccionMs < 100); assert.equal(H.obs.transicion, 'terminada'); assert.ok(H.obs.reconectado, 'vuelve a conectar cuando OBS vuelve');
  const e = H.obs.esperas.slice(1); assert.ok(e.length >= 2 && e.every((x, i) => i === 0 || x >= e[i - 1] * 0.9), 'la espera entre reintentos crece: ' + JSON.stringify(H.obs.esperas));
});

test('imagen borrada del disco con el proyecto abierto: qué se ve en la salida y en el panel', { timeout: 90e3 }, async () => {
  const S = await arrancar(); await S.sembrar();
  // una imagen de verdad (PNG 1×1) como recurso, usada por «Foto que se revela»
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const rec = await (await fetch(S.base + '/api/recursos?nombre=foto.png', { method: 'POST', body: png })).json();
  const P = await S.get('/api/proyecto'), ep = P.episodios.find(e => e.id === 'ep_revelado'); ep.contenido.items.forEach(it => { it.imagen = rec.id || (rec.recurso && rec.recurso.id); });
  await S.post('/api/proyecto', P, 'PUT'); await S.post('/api/directo/cargar', { episodio: 'ep_revelado' }); const nav = await abrirNavegador();
  try {
    const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1280, alto: 720 }); await espera(2000);
    const r = (await S.get('/api/proyecto')).recursos.find(x => x.id === (rec.id || (rec.recurso && rec.recurso.id)));
    const ruta = path.join(S.datos, P.id, 'recursos', r.archivo || path.basename(r.url || '')); const existia = fs.existsSync(ruta); if (existia) fs.unlinkSync(ruta);
    await pg.enviar('Network.enable'); await pg.enviar('Network.setCacheDisabled', { cacheDisabled: true });
    await S.post('/api/directo/accion', { m: 'mod', a: 'siguiente' }); await S.post('/api/directo/accion', { m: 'mod', a: 'descubrir' }); await espera(1500);
    const vista = await pg.evaluar(`(() => { const im = [...document.querySelectorAll('#stage img, .world img')].filter(i => i.offsetParent); return { rotas: im.filter(i => i.complete && i.naturalWidth === 0).length, imagenes: im.length, textoSinImagen: /sin imagen/i.test(document.body.innerText) }; })()`);
    const ctl = await S.cliente({ rol: 'control' }); const avisoPanel = JSON.stringify(await ctl.esperar(m => m.t === 'completo', 3000).catch(() => ({}))).includes('falta');
    ctl.cerrar(); H.medio = Object.assign({ archivoBorrado: existia, avisoEnElPanel: avisoPanel }, vista); console.log('  ' + JSON.stringify(H.medio));
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
test('PL-054: un medio borrado del disco se ve como un marcador neutro en la salida y se avisa en el panel', () => {
  const m = H.medio; assert.ok(m, 'sin medir'); assert.ok(m.rotas === 0 && !m.textoSinImagen, `en la salida: ${m.rotas} imágenes rotas, «Sin imagen»: ${m.textoSinImagen}`); assert.ok(m.avisoEnElPanel, 'el panel no avisa de que falta el archivo');
});

test('audio bloqueado por la política de autoplay: el operador lo ve en el Directo', { timeout: 90e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); const nav = await abrirNavegador();
  try {
    const sal = await nav.pagina(null, { ancho: 960, alto: 540 });
    // el AudioContext nace «suspended» y resume() no lo despierta, como sin gesto del usuario
    await sal.enviar('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const AC = window.AudioContext; window.AudioContext = class extends AC { constructor(...a) { super(...a); this.suspend(); } resume() { return Promise.resolve(); } get state() { return 'suspended'; } }; })()` });
    await sal.navegar(S.base + '/salida/principal'); await espera(1500);
    const ctl = await nav.pagina(S.base + '/#directo', { ancho: 1440, alto: 900 }); await espera(2500);
    for (const a of [{ m: 'mod', a: 'mostrarPregunta' }, { m: 'sfx', nombre: 'synth:ding' }, { m: 'mod', a: 'revelar' }]) { await S.post('/api/directo/accion', a); await espera(400); }
    await espera(1500);
    const aviso = await ctl.evaluar(`(([...document.querySelectorAll('.aviso')].find(e => /sonido bloqueado/i.test(e.innerText)) || {}).innerText || '')`);
    H.audio = { avisoEnElPanel: !!aviso, texto: aviso.replace(/\s+/g, ' ').slice(0, 160) }; console.log('  ' + JSON.stringify(H.audio));
    assert.ok(H.audio.avisoEnElPanel, 'el Directo avisa de que esa salida tiene el sonido bloqueado');
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});

test('escena «Vacía» (lo más parecido a un modo seguro): limpia la salida y se vuelve sin perder el estado', { timeout: 120e3 }, async () => {
  const S = await arrancar(); const mods = await S.sembrar(); const nav = await abrirNavegador(); H.vacia = [];
  try {
    const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 960, alto: 540 }); await espera(1500);
    for (const m of mods.filter((x, i) => i % 6 === 0)) {
      await S.post('/api/directo/cargar', { episodio: 'ep_' + m }); await espera(1200); await S.post('/api/directo/accion', { m: 'marcador', v: true });
      const { guion } = require('../utilidades/guion'); for (const a of guion(m, { pasos: 4, semilla: 1 })) await S.post('/api/directo/accion', a); await espera(800);
      const antes = (await S.get('/api/directo/estado')).estado;
      // cada fotograma: opacidad máxima de lo que no es fondo (.world > *:not(.bg)); cuándo llega a 0
      await pg.enviar('Page.bringToFront');
      await pg.evaluar(`window.__vacia = null; window.__t0 = null; (function f() { const xs = [...document.querySelectorAll('.world > *:not(.bg)')].filter(e => e.getBoundingClientRect().width > 0).map(e => Number(getComputedStyle(e).opacity)); const m = Math.max(0, ...xs);
        if (window.__t0 === null && document.querySelector('.world.esc-vacia')) window.__t0 = performance.now(); if (window.__t0 !== null && m <= 0.01 && window.__vacia === null) window.__vacia = performance.now(); if (window.__vacia === null) requestAnimationFrame(f); })(); 1`);
      const t0 = hora(); await S.post('/api/directo/accion', { m: 'escena', v: 'vacia' }); const tHttp = hora() - t0;
      await espera(1200); const ms = await pg.evaluar('window.__vacia && window.__t0 ? Math.round(window.__vacia - window.__t0) : null');
      const visibles = await pg.evaluar(`[...document.querySelectorAll('.world *')].filter(e => { if (e.closest('.bg') || !e.getBoundingClientRect().width || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false; let o = 1; for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o > 0.05; }).length`);
      await S.post('/api/directo/accion', { m: 'escena', v: 'juego' }); await espera(600);
      const despues = (await S.get('/api/directo/estado')).estado;
      H.vacia.push({ concurso: m, textosVisiblesEnVacia: visibles, msHastaLimpia: ms, conservaEstado: JSON.stringify(antes.mod) === JSON.stringify(despues.mod) && JSON.stringify(antes.marcador.puntos) === JSON.stringify(despues.marcador.puntos), msHastaLaOrden: +tHttp.toFixed(1) });
    }
    console.log('  ' + JSON.stringify(H.vacia));
    assert.ok(H.vacia.every(v => v.conservaEstado), 'al volver, el estado está entero');
    assert.ok(H.vacia.every(v => v.textosVisiblesEnVacia === 0), 'en «Vacía» no queda ningún texto del concurso');
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
// 3.17 (PL-056): el modo seguro, medido igual que «Vacía»: desde que llega el estado hasta que no se ve nada del concurso
test('modo seguro: limpia la salida al momento, sin sonido, y al salir todo sigue igual', { timeout: 120e3 }, async () => {
  const S = await arrancar(); const mods = await S.sembrar(); const nav = await abrirNavegador(); H.seguro = [];
  try {
    const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 960, alto: 540 }); await espera(1500);
    for (const m of mods.filter((x, i) => i % 6 === 0)) {
      await S.post('/api/directo/cargar', { episodio: 'ep_' + m }); await espera(1200); await S.post('/api/directo/accion', { m: 'marcador', v: true });
      const { guion } = require('../utilidades/guion'); for (const a of guion(m, { pasos: 4, semilla: 1 })) await S.post('/api/directo/accion', a); await espera(800);
      const antes = (await S.get('/api/directo/estado')).estado;
      await pg.enviar('Page.bringToFront');
      // cada fotograma: ¿queda algo visible que no sea el fondo? (visibility y opacidad efectivas)
      await pg.evaluar(`window.__t0 = null; window.__limpia = null; (function f() { const st = document.getElementById('stage'); if (window.__t0 === null && st.classList.contains('seguro')) window.__t0 = performance.now();
        const vis = [...document.querySelectorAll('.world > *:not(.bg)')].some(e => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0.01);
        if (window.__t0 !== null && !vis && window.__limpia === null) window.__limpia = performance.now(); if (window.__limpia === null) requestAnimationFrame(f); })(); 1`);
      await S.post('/api/directo/accion', { m: 'seguro', v: true }); await espera(600);
      const ms = await pg.evaluar('window.__limpia && window.__t0 ? Math.round(window.__limpia - window.__t0) : null');
      const bloqueada = (await S.pedir('/api/directo/accion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ m: 'puntos', j: 0, delta: 50 }) })).status;
      await S.post('/api/directo/accion', { m: 'seguro', v: false }); await espera(600);
      const despues = (await S.get('/api/directo/estado')).estado;
      const vuelve = await pg.evaluar(`[...document.querySelectorAll('.world > *:not(.bg)')].some(e => getComputedStyle(e).visibility !== 'hidden')`);
      H.seguro.push({ concurso: m, msHastaLimpia: ms, jugarBloqueado: bloqueada, conservaEstado: JSON.stringify(antes.mod) === JSON.stringify(despues.mod) && JSON.stringify(antes.marcador.puntos) === JSON.stringify(despues.marcador.puntos), vuelveAVerse: vuelve });
    }
    console.log('  ' + JSON.stringify(H.seguro));
    assert.ok(H.seguro.every(v => v.conservaEstado && v.vuelveAVerse), 'al salir, todo está como estaba');
    assert.ok(H.seguro.every(v => v.jugarBloqueado === 409), 'en modo seguro no se puede jugar');
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
test('PL-056: hay un modo seguro que limpia la salida en menos de un fotograma (20 ms)', () => {
  assert.ok(H.seguro && H.seguro.length, 'sin medir');
  for (const v of H.seguro) assert.ok(v.msHastaLimpia != null && v.msHastaLimpia <= 20, `${v.concurso}: el modo seguro tarda ${v.msHastaLimpia} ms`);
});
