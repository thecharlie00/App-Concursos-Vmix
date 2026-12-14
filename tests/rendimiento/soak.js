'use strict';
/* Fase 5 · Prueba de resistencia (soak): una partida automática continua con el reloj REAL, 20 clientes conectados
 * (una salida de verdad en Chrome con sonido y 19 WebSocket) y, cada cierto tiempo, una foto de la memoria:
 *  - servidor: process.memoryUsage() tras un gc, asas y peticiones vivas, y un heap snapshot (v8.writeHeapSnapshot)
 *    que se resume por constructor (objetos, cierres, Timeout, WebSocket…);
 *  - salida: Performance.getMetrics tras un gc (montón JS, nodos DOM, listeners), animaciones WAAPI vivas,
 *    temporizadores vivos, AudioBufferSourceNode creados y sin terminar, tareas largas, y un heap snapshot (CDP
 *    HeapProfiler) con los nodos DOM separados («Detached …»).
 * Al final compara la primera foto (minuto 5) con la última y busca lo que crece sin parar.
 *
 *   node tests/rendimiento/soak.js                       → 4 h, una foto cada 30 min (lo que pide el prompt)
 *   PLATOLIVE_SOAK_MIN=45 PLATOLIVE_SOAK_CADA=5 node …   → versión corta (45 min, foto cada 5)
 *   node tests/ejecutar.js --soak                        → lo mismo que el primero
 * Deja el informe en tests/rendimiento/resultados/soak-<fecha>.{json,md}. Sale con 1 si algún presupuesto falla.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { arrancar, espera, puertoLibre } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { guion } = require('../utilidades/guion');

const MINUTOS = Number(process.env.PLATOLIVE_SOAK_MIN) || 240, CADA = Number(process.env.PLATOLIVE_SOAK_CADA) || 30;
const PRIMERA = Math.min(5, CADA); // la referencia del presupuesto es el minuto 5
const DIR = path.join(__dirname, 'resultados'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'soak-'));
const log = (...a) => process.stdout.write(`[${new Date().toISOString().slice(11, 19)}] ${a.join(' ')}\n`);

// ---------- Inspector de Node (el servidor arranca con --inspect) ----------
async function inspector(puerto) {
  let url = null;
  for (let i = 0; i < 100 && !url; i++) { try { url = (await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json())[0].webSocketDebuggerUrl; } catch (e) { await espera(100); } }
  const ws = new WebSocket(url); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const enviar = (method, params = {}) => new Promise(ok => { const i = ++id; pend.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  return {
    async evaluar(expr) { const r = await enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; },
    cerrar: () => ws.close()
  };
}

// ---------- Resumen de un heap snapshot (formato de V8, el mismo en Node y en Chrome) ----------
function resumirSnapshot(texto) {
  const h = JSON.parse(texto), f = h.snapshot.meta.node_fields, tipos = h.snapshot.meta.node_types[0], n = f.length;
  const iT = f.indexOf('type'), iN = f.indexOf('name'), iS = f.indexOf('self_size'), iD = f.indexOf('detachedness');
  const por = new Map(); let separados = 0, separadosBytes = 0;
  for (let i = 0; i < h.nodes.length; i += n) {
    const tipo = tipos[h.nodes[i + iT]]; if (tipo !== 'object' && tipo !== 'closure' && tipo !== 'native') continue;
    const nombre = (tipo === 'closure' ? 'ƒ ' : '') + h.strings[h.nodes[i + iN]];
    const det = (iD >= 0 && h.nodes[i + iD] === 2) || nombre.startsWith('Detached ');
    if (det && tipo === 'native') { separados++; separadosBytes += h.nodes[i + iS]; }
    const e = por.get(nombre) || [0, 0]; e[0]++; e[1] += h.nodes[i + iS]; por.set(nombre, e);
  }
  return { porConstructor: Object.fromEntries([...por].filter(([, v]) => v[0] >= 20 || v[1] >= 100000)), separados, separadosBytes };
}
function crecimientos(a, b, cuantos = 12) {
  const out = [];
  for (const [k, [n1, s1]] of Object.entries(b.porConstructor)) { const [n0, s0] = a.porConstructor[k] || [0, 0]; if (n1 - n0 > 0) out.push({ constructor: k, antes: n0, despues: n1, mas: n1 - n0, masKB: Math.round((s1 - s0) / 1024) }); }
  return out.sort((x, y) => y.mas - x.mas).slice(0, cuantos);
}

// ---------- Contadores dentro de la salida (antes de cargarla) ----------
const ESPIA = `(() => {
  const vivos = new Set(), oT = setTimeout, oI = setInterval, cT = clearTimeout, cI = clearInterval;
  window.setTimeout = function (f, ms, ...a) { let id; id = oT.call(window, function () { vivos.delete(id); return typeof f === 'function' ? f.apply(this, arguments) : undefined; }, ms, ...a); vivos.add(id); return id; };
  window.setInterval = function (...a) { const id = oI.apply(window, a); vivos.add(id); return id; };
  window.clearTimeout = id => { vivos.delete(id); return cT.call(window, id); }; window.clearInterval = id => { vivos.delete(id); return cI.call(window, id); };
  const audio = { creadas: 0, vivas: 0 };
  const AC = window.AudioContext || window.webkitAudioContext;
  // Fuentes de audio (las del sintetizador y las grabadas): creadas y aún sin «ended»
  if (AC) for (const m of ['createBufferSource', 'createOscillator']) { const o = AC.prototype[m]; AC.prototype[m] = function () { const n = o.call(this); audio.creadas++; audio.vivas++; n.addEventListener('ended', () => { audio.vivas--; }); return n; }; }
  if (AC) { const oR = AC.prototype.resume; audio.contextos = 0; window.__AC = AC; }
  const lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => lt.push(Math.round(e.duration)))).observe({ type: 'longtask' }); } catch (e) {}
  window.__soak = () => { const r = { temporizadores: vivos.size, audio: Object.assign({}, audio), tareasLargas: lt.splice(0), animaciones: document.getAnimations().length, nodos: document.getElementsByTagName('*').length }; return r; };
})()`;

async function main() {
  fs.mkdirSync(DIR, { recursive: true });
  const pInsp = await puertoLibre();
  const S = await arrancar({ argsNode: ['--expose-gc', `--inspect=127.0.0.1:${pInsp}`] });
  const mods = await S.sembrar();
  // Una transición de escena para lanzar de vez en cuando
  const P = await S.get('/api/proyecto');
  P.transiciones = [{ id: 'tr_soak', nombre: 'Soak', tipo: 'escena', duracionTotal: 1200, pistas: [{ id: 'p_1', objetivo: 'capa', capa: { color: '#101030', texto: 'PlatóLive' } }],
    keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'recorte', valor: 0 }, { pistaId: 'p_1', tiempoMs: 500, propiedad: 'recorte', valor: 100 }, { pistaId: 'p_1', tiempoMs: 700, propiedad: 'recorte', valor: 100 }, { pistaId: 'p_1', tiempoMs: 1200, propiedad: 'recorte', valor: 0 }] }];
  await S.post('/api/proyecto', P, 'PUT');
  const I = await inspector(pInsp);
  const nav = await abrirNavegador();
  const sal = await nav.pagina(null, { ancho: 1920, alto: 1080 });
  await sal.enviar('Page.addScriptToEvaluateOnNewDocument', { source: ESPIA });
  await sal.enviar('HeapProfiler.enable');
  await sal.navegar(S.base + '/salida/principal');
  const clientes = []; for (let i = 0; i < 19; i++) clientes.push(await S.cliente({ rol: ['salida', 'recinto', 'control'][i % 3], salida: 'principal' }));
  // Los clientes WebSocket guardan todo lo que reciben: se vacía para no medir la memoria de la prueba
  setInterval(() => clientes.forEach(c => { c.recibidos.length = 0; }), 10000).unref();

  const R = { fecha: new Date().toISOString(), minutos: MINUTOS, cada: CADA, clientes: 20, muestras: [], analisis: {} };
  let acciones = 0, ciclos = 0, errores = 0, ultimoLt = [];
  const t0 = Date.now(), fin = t0 + MINUTOS * 60e3;
  let proxima = t0 + PRIMERA * 60e3, nFoto = 0, snapServ = [], snapSal = [];

  async function foto() {
    const minuto = Math.round((Date.now() - t0) / 60e3);
    const serv = await I.evaluar(`(() => { gc(); gc(); const m = process.memoryUsage(); return { heapMB: +(m.heapUsed / 1048576).toFixed(2), rssMB: +(m.rss / 1048576).toFixed(1), externoMB: +(m.external / 1048576).toFixed(2), asas: process._getActiveHandles().length, peticiones: process._getActiveRequests().length }; })()`);
    const fServ = path.join(TMP, `servidor-${nFoto}.heapsnapshot`);
    await I.evaluar(`process.mainModule.require('v8').writeHeapSnapshot(${JSON.stringify(fServ)})`);
    snapServ.push(resumirSnapshot(fs.readFileSync(fServ, 'utf8'))); fs.unlinkSync(fServ);
    await sal.enviar('HeapProfiler.collectGarbage'); await espera(300);
    const met = await sal.metricas(), dentro = await sal.evaluar('window.__soak()');
    ultimoLt = ultimoLt.concat(dentro.tareasLargas);
    // Heap snapshot de la salida por trozos
    let trozos = []; const quita = sal.en('HeapProfiler.addHeapSnapshotChunk', p => trozos.push(p.chunk));
    await sal.enviar('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); quita();
    snapSal.push(resumirSnapshot(trozos.join(''))); trozos = null;
    const m = { minuto, acciones, ciclos, errores, servidor: Object.assign(serv, { objetosEnMontón: Object.values(snapServ[snapServ.length - 1].porConstructor).reduce((a, v) => a + v[0], 0) }),
      salida: { heapMB: +(met.JSHeapUsedSize / 1048576).toFixed(2), nodosDom: met.Nodes, nodosEnDocumento: dentro.nodos, listeners: met.JSEventListeners, documentos: met.Documents, animaciones: dentro.animaciones, temporizadores: dentro.temporizadores,
        audioCreadas: dentro.audio.creadas, audioVivas: dentro.audio.vivas, nodosSeparados: snapSal[snapSal.length - 1].separados, tareasLargas: dentro.tareasLargas.length, peorTareaMs: dentro.tareasLargas.length ? Math.max(...dentro.tareasLargas) : 0, erroresConsola: sal.errores.length } };
    R.muestras.push(m); nFoto++;
    log(`foto ${nFoto} · min ${minuto} · servidor ${serv.heapMB} MB (rss ${serv.rssMB}) asas ${serv.asas} · salida ${m.salida.heapMB} MB, ${m.salida.nodosDom} nodos, ${m.salida.listeners} listeners, ${m.salida.animaciones} anim, ${m.salida.temporizadores} temp, audio vivas ${m.salida.audioVivas}, separados ${m.salida.nodosSeparados}, largas ${m.salida.tareasLargas}`);
    guardar(R);
  }

  log(`soak de ${MINUTOS} min, foto cada ${CADA} min (la primera en el ${PRIMERA}) · ${mods.length} concursos`);
  for (let c = 0; Date.now() < fin; c++) {
    const mod = mods[c % mods.length];
    try {
      await S.post('/api/directo/cargar', { episodio: 'ep_' + mod }); await espera(1200);
      if (c % 4 === 0) { await S.get('/atajo/transicion/tr_soak'); await espera(1500); }
      for (const a of guion(mod, { pasos: 16, semilla: c })) {
        const r = await S.post('/api/directo/accion', a); acciones++; if (r && r.error) errores++;
        await espera(550 + (acciones % 5) * 60);
        if (Date.now() >= proxima) break;
      }
      if (c % 3 === 0) { await S.post('/api/directo/accion', { m: 'puntos', j: c % 2, delta: 1 }); acciones++; }
      if (c % 6 === 0) { await S.post('/api/directo/accion', { m: 'marcador', v: c % 12 !== 0 }); acciones++; }
    } catch (e) { errores++; log('error en el ciclo', c, mod, e.message); }
    ciclos++;
    if (Date.now() >= proxima) { await foto(); proxima += CADA * 60e3; }
  }
  if (!R.muestras.length || R.muestras[R.muestras.length - 1].minuto < MINUTOS - 1) await foto();

  // ---------- Análisis ----------
  const pri = R.muestras[0], ult = R.muestras[R.muestras.length - 1];
  const crece = xs => xs.length >= 4 && xs.every((x, i) => i === 0 || x >= xs[i - 1]) && xs[xs.length - 1] > xs[0] * 1.05;
  const pendiente = (xs, ts) => { const n = xs.length, mx = ts.reduce((a, b) => a + b, 0) / n, my = xs.reduce((a, b) => a + b, 0) / n; let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (ts[i] - mx) * (xs[i] - my); b += (ts[i] - mx) ** 2; } return b ? a / b * 60 : 0; };
  const ts = R.muestras.map(m => m.minuto);
  const serie = f => R.muestras.map(f);
  R.analisis = {
    salidaCrecimientoPct: +((ult.salida.heapMB / pri.salida.heapMB - 1) * 100).toFixed(1),
    salidaNodosCrecimientoPct: +((ult.salida.nodosDom / pri.salida.nodosDom - 1) * 100).toFixed(1),
    servidorPendienteMBporHora: +pendiente(serie(m => m.servidor.heapMB), ts).toFixed(2),
    salidaPendienteMBporHora: +pendiente(serie(m => m.salida.heapMB), ts).toFixed(2),
    monotonico: { servidorHeap: crece(serie(m => m.servidor.heapMB)), servidorAsas: crece(serie(m => m.servidor.asas)), salidaHeap: crece(serie(m => m.salida.heapMB)), salidaNodos: crece(serie(m => m.salida.nodosDom)),
      salidaListeners: crece(serie(m => m.salida.listeners)), salidaAnimaciones: crece(serie(m => m.salida.animaciones)), salidaTemporizadores: crece(serie(m => m.salida.temporizadores)), salidaAudioVivas: crece(serie(m => m.salida.audioVivas)), salidaSeparados: crece(serie(m => m.salida.nodosSeparados)) },
    creceEnServidor: crecimientos(snapServ[0], snapServ[snapServ.length - 1]),
    creceEnSalida: crecimientos(snapSal[0], snapSal[snapSal.length - 1]),
    tareasLargasTotal: ultimoLt.length, peorTareaMs: ultimoLt.length ? Math.max(...ultimoLt) : 0
  };
  const A = R.analisis;
  R.presupuestos = {
    'Memoria de la salida: crecimiento < 10 % frente al minuto 5': { valor: A.salidaCrecimientoPct + ' %', ok: A.salidaCrecimientoPct < 10 },
    'Memoria del servidor: sin crecimiento monotónico': { valor: `${A.servidorPendienteMBporHora} MB/h`, ok: !A.monotonico.servidorHeap && !A.monotonico.servidorAsas },
    'Salida: nada vivo que crezca sin parar (nodos, listeners, animaciones, temporizadores, audio, separados)': { valor: Object.entries(A.monotonico).filter(([k, v]) => k.startsWith('salida') && v).map(([k]) => k).join(', ') || 'nada', ok: !Object.entries(A.monotonico).some(([k, v]) => k.startsWith('salida') && v) },
    'Tareas largas (> 50 ms) en la salida durante el directo: 0': { valor: `${A.tareasLargasTotal} (peor ${A.peorTareaMs} ms)`, ok: A.tareasLargasTotal === 0 }
  };
  const nombre = guardar(R, true);
  log('informe en tests/rendimiento/resultados/' + nombre + '.md');
  clientes.forEach(c => c.cerrar()); I.cerrar(); await nav.cerrar(); await S.parar(); S.borrar(); fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(Object.values(R.presupuestos).every(p => p.ok) ? 0 : 1);
}

let nombreFijo = null;
function guardar(R, final) {
  nombreFijo = nombreFijo || `soak-${R.fecha.slice(0, 16).replace(/[:T]/g, '-')}-${R.minutos}min`;
  fs.writeFileSync(path.join(DIR, nombreFijo + '.json'), JSON.stringify(R, null, 1));
  if (final) fs.writeFileSync(path.join(DIR, nombreFijo + '.md'), informe(R));
  return nombreFijo;
}
function informe(R) {
  const L = [`# Soak · ${R.minutos} min, foto cada ${R.cada} min, ${R.clientes} clientes (${R.fecha})`, '', '## Presupuestos', '', '| Presupuesto | Valor | ¿Cumple? |', '|---|---|---|'];
  for (const [k, v] of Object.entries(R.presupuestos || {})) L.push(`| ${k} | ${v.valor} | ${v.ok ? 'sí' : '**no**'} |`);
  L.push('', '## Fotos', '', '| Min | Acciones | Serv. heap MB | Serv. RSS MB | Asas | Sal. heap MB | Nodos DOM | Listeners | Animaciones | Temporiz. | Audio vivas / creadas | Separados | Tareas largas |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of R.muestras) L.push(`| ${m.minuto} | ${m.acciones} | ${m.servidor.heapMB} | ${m.servidor.rssMB} | ${m.servidor.asas} | ${m.salida.heapMB} | ${m.salida.nodosDom} | ${m.salida.listeners} | ${m.salida.animaciones} | ${m.salida.temporizadores} | ${m.salida.audioVivas} / ${m.salida.audioCreadas} | ${m.salida.nodosSeparados} | ${m.salida.tareasLargas} (${m.salida.peorTareaMs} ms) |`);
  const A = R.analisis;
  L.push('', `Pendiente del montón: servidor ${A.servidorPendienteMBporHora} MB/h · salida ${A.salidaPendienteMBporHora} MB/h.`, '', '## Lo que más crece entre la primera y la última foto', '', '**Servidor**', '', '| Constructor | Antes | Después | Más | KB |', '|---|---|---|---|---|');
  for (const c of A.creceEnServidor || []) L.push(`| \`${c.constructor}\` | ${c.antes} | ${c.despues} | ${c.mas} | ${c.masKB} |`);
  L.push('', '**Salida**', '', '| Constructor | Antes | Después | Más | KB |', '|---|---|---|---|---|');
  for (const c of A.creceEnSalida || []) L.push(`| \`${c.constructor}\` | ${c.antes} | ${c.despues} | ${c.mas} | ${c.masKB} |`);
  return L.join('\n') + '\n';
}

main().catch(e => { console.error(e); process.exit(2); });
