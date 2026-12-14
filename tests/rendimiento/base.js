#!/usr/bin/env node
'use strict';
/* Medición de base de rendimiento (Fase 5.1). Mide lo que se puede medir en una máquina y deja el resultado en
 * tests/rendimiento/resultados/<versión>-<fecha>.json y .md, para compararlo «antes y después» de cada arreglo.
 *
 *   node tests/rendimiento/base.js [--rapido] [--sin-navegador] [--etiqueta=texto]
 *
 * Qué mide (cada cifra dice cómo se ha medido):
 *  1. Arranque del servidor con un proyecto grande (50 concursos, 5000 preguntas, 200 transiciones).
 *  2. Tamaño del mensaje `completo` para el control y para la salida (bytes en el cable y comprimido con gzip).
 *  3. Latencia acción → mensaje `estado` recibido, con 1, 10, 50 y 100 clientes WebSocket repartidos en
 *     worker_threads, a 10 acciones por segundo (p50/p95/p99/máx).
 *  4. CPU y memoria del servidor en reposo con 20 clientes conectados (10 s, leído de /proc en Linux).
 *  5. En Chrome headless por CDP: carga de la salida hasta el primer dibujo del concurso, latencia acción →
 *     primera mutación del DOM de la salida (≈ «a píxel» menos un fotograma), fotogramas y long tasks durante
 *     revelados seguidos, sin y con la CPU ralentizada ×4.
 * Lo que NO mide y queda para la prueba manual: vMix real (consumo del Browser Input), el soak de 4 h.
 */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { performance } = require('perf_hooks');
const hora = () => performance.timeOrigin + performance.now();

if (!isMainThread) {
  // Hilo con N clientes: apunta la hora de llegada de cada marcador nuevo (el valor de puntos[0] identifica la acción)
  const { url, n } = workerData, llegadas = [];
  let abiertos = 0;
  for (let i = 0; i < n; i++) {
    const ws = new WebSocket(url);
    ws.onopen = () => { if (++abiertos === n) parentPort.postMessage({ t: 'listos' }); };
    ws.onmessage = e => { const t = hora(); if (typeof e.data !== 'string' || e.data.indexOf('"t":"estado"') < 0) return; const m = JSON.parse(e.data); if (m.estado && m.estado.marcador) llegadas.push([m.estado.marcador.puntos[0], t]); };
  }
  parentPort.on('message', m => { if (m === 'dame') parentPort.postMessage({ t: 'llegadas', llegadas }); });
  return;
}

const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { arrancar, espera } = require('../utilidades/servidor');
const { proyectoEnorme } = require('../utilidades/datos');
const args = process.argv.slice(2), RAPIDO = args.includes('--rapido'), SIN_NAV = args.includes('--sin-navegador');
const ETIQ = (args.find(a => a.startsWith('--etiqueta=')) || '').slice(11);
const pct = (xs, p) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)].toFixed(1); };
const resumen = xs => ({ n: xs.length, p50: pct(xs, 50), p95: pct(xs, 95), p99: pct(xs, 99), max: xs.length ? +Math.max(...xs).toFixed(1) : null });
const cpuDe = pid => { try { const f = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return Number(f[11]) + Number(f[12]); } catch (e) { return null; } };
const rssDe = pid => { try { return Number((fs.readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+)/) || [])[1]) / 1024; } catch (e) { return null; } };
const TICK = 100; // jiffies por segundo en Linux (sysconf CLK_TCK); SUPUESTO estándar, se comprueba abajo con getconf

async function main() {
  const R = { version: require('../../package.json').version, fecha: new Date().toISOString(), etiqueta: ETIQ, maquina: { cpus: os.cpus().length, modelo: (os.cpus()[0] || {}).model, memoriaGB: +(os.totalmem() / 2 ** 30).toFixed(1), node: process.version, so: `${os.platform()} ${os.release()}` } };
  let clk = TICK; try { clk = Number(require('child_process').execSync('getconf CLK_TCK').toString().trim()) || TICK; } catch (e) { }

  // 1. Arranque con proyecto grande
  const conc = RAPIDO ? 20 : 50, porConc = 100, trans = 200;
  const { carpeta, proyecto } = proyectoEnorme({ concursos: conc, preguntasPorConcurso: porConc, transiciones: trans });
  const tamProyecto = fs.statSync(path.join(carpeta, proyecto.id, 'proyecto.json')).size;
  const arranques = [];
  for (let i = 0; i < (RAPIDO ? 1 : 3); i++) { const S = await arrancar({ datos: carpeta }); arranques.push(S.msArranque); await S.parar(); }
  R.arranque = { concursos: conc, preguntas: conc * porConc, transiciones: trans, proyectoKB: Math.round(tamProyecto / 1024), ms: arranques.map(x => Math.round(x)), presupuestoMs: 1500,
    como: 'desde lanzar node server/index.js hasta la primera respuesta 200 de /api/info (incluye arrancar Node)' };

  const S = await arrancar({ datos: carpeta });
  const epGrande = proyecto.episodios.find(e => e.contenido.items.length >= porConc && /^Concurso \d+ \(preguntas\)/.test((proyecto.plantillas.find(p => p.id === e.plantillaId) || {}).nombre)) || proyecto.episodios[0];
  await S.post('/api/directo/cargar', { episodio: epGrande.id }); await espera(300);

  // 2. Tamaño de `completo`
  const tam = async rol => { const c = await S.cliente({ rol, salida: 'principal' }); const m = await c.esperar(x => x.t === 'completo', 5000, 0); const r = c.recibidos.find(x => x.m.t === 'completo'); const txt = JSON.stringify(m); c.cerrar(); return { bytes: r.bytes, gzip: zlib.gzipSync(txt).length }; };
  R.completo = { episodio: `${epGrande.contenido.items.length} filas`, control: await tam('control'), salida: await tam('salida'), presupuestoGzip: 200 * 1024,
    como: 'bytes del mensaje tal y como llega por el WebSocket (el servidor no usa permessage-deflate) y, aparte, comprimido con gzip nivel por defecto' };

  // 3. Latencia con 1, 10, 50, 100 clientes, 10 acciones/s
  R.carga = [];
  const ctl = await S.cliente({ rol: 'control' });
  for (const N of RAPIDO ? [1, 10, 50] : [1, 10, 50, 100]) {
    await S.post('/api/directo/accion', { m: 'setPuntos', j: 0, v: 0 }); await espera(200);
    const hilos = Math.min(4, N), porHilo = Math.ceil(N / hilos), ws = [];
    for (let h = 0; h < hilos; h++) { const n = Math.min(porHilo, N - h * porHilo); if (n <= 0) break; ws.push(new Worker(__filename, { workerData: { url: `ws://127.0.0.1:${S.puerto}/ws?rol=salida&salida=principal`, n } })); }
    await Promise.all(ws.map(w => new Promise(r => w.on('message', m => m.t === 'listos' && r()))));
    await espera(500);
    const envios = {}, acciones = RAPIDO ? 50 : 100;
    for (let k = 1; k <= acciones; k++) { envios[k] = hora(); ctl.enviar({ t: 'accion', a: { m: 'setPuntos', j: 0, v: k } }); await espera(100); }
    await espera(800);
    const lat = [], perdidos = [];
    for (const w of ws) { const { llegadas } = await new Promise(r => { w.once('message', r); w.postMessage('dame'); }); const vistos = new Set(); for (const [v, t] of llegadas) if (envios[v] && !vistos.has(v)) { vistos.add(v); lat.push(t - envios[v]); } perdidos.push(acciones - vistos.size); await w.terminate(); }
    R.carga.push(Object.assign({ clientes: N, acciones, ritmo: '10/s', clientesQueNoRecibieronTodo: perdidos.filter(x => x > 0).length }, resumen(lat)));
    process.stdout.write(`  carga ${N} clientes: p50 ${pct(lat, 50)} ms · p99 ${pct(lat, 99)} ms\n`);
  }
  R.cargaComo = 'hora de envío de { t: "accion" } desde un cliente de control → hora de llegada del { t: "estado" } en cada cliente de salida (mismo equipo, reloj de alta resolución). Incluye la vista pública (filtro de respuestas).';

  // 4. Reposo con 20 clientes
  { const cs = []; for (let i = 0; i < 20; i++) cs.push(await S.cliente({ rol: i < 15 ? 'salida' : 'control', salida: 'principal' })); await espera(1000);
    const c0 = cpuDe(S.proc.pid), t0 = Date.now(); await espera(RAPIDO ? 5000 : 10000); const c1 = cpuDe(S.proc.pid), t1 = Date.now();
    R.reposo = { clientes: 20, segundos: (t1 - t0) / 1000, cpuPct: c0 == null ? null : +(((c1 - c0) / clk) / ((t1 - t0) / 1000) * 100).toFixed(2), rssMB: rssDe(S.proc.pid) == null ? null : +rssDe(S.proc.pid).toFixed(1), presupuestoCpuPct: 2, como: 'utime+stime de /proc/<pid>/stat del servidor durante la ventana, entre la duración' };
    cs.forEach(c => c.cerrar()); }

  // 5. Navegador
  if (!SIN_NAV) {
    const { abrirNavegador } = require('../utilidades/cdp');
    const nav = await abrirNavegador(); R.salida = {};
    try {
      // Carga hasta el primer dibujo del concurso (5 cargas)
      const cargas = [];
      for (let i = 0; i < (RAPIDO ? 2 : 5); i++) {
        const pg = await nav.pagina(null, { ancho: 1920, alto: 1080 });
        await pg.enviar('Network.enable'); await pg.enviar('Network.setCacheDisabled', { cacheDisabled: i === 0 });
        await pg.navegar(S.base + '/salida/principal?mute=1', { esperarCarga: false });
        const t = await pg.evaluar(`new Promise(ok => { const mira = () => { const z = document.querySelector('#stage'); if (z && z.querySelector('[class*="pq"], [class*="opc"], .mod, .zona *')) ok(performance.now()); else requestAnimationFrame(mira); }; mira(); setTimeout(() => ok(-1), 10000); })`);
        cargas.push(+t.toFixed(0)); await pg.cerrar();
      }
      R.salida.cargaMs = { primeraSinCache: cargas[0], resto: cargas.slice(1), presupuesto: 1000, como: 'performance.now() desde el inicio de la navegación hasta el primer fotograma con el concurso dibujado en #stage' };

      // Latencia acción → mutación DOM, fotogramas y long tasks durante revelados
      for (const lento of RAPIDO ? [1] : [1, 4]) {
        const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1920, alto: 1080 });
        await espera(1500);
        if (lento > 1) await pg.enviar('Emulation.setCPUThrottlingRate', { rate: lento });
        await pg.evaluar(`(() => { window.__m = []; window.__lt = []; window.__f = [];
          new MutationObserver(() => { window.__m.push(performance.timeOrigin + performance.now()); }).observe(document.getElementById('stage'), { subtree: true, childList: true, attributes: true, characterData: true });
          try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: false }); } catch (e) {}
          const f = t => { window.__f.push(t); requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
        const marcas = [];
        await S.post('/api/directo/accion', { m: 'mod', a: 'reiniciar' }); await espera(600);
        await pg.evaluar('window.__m = []; window.__f = []; window.__lt = []; 0');
        for (let k = 0; k < (RAPIDO ? 10 : 30); k++) {
          const acc = k % 3 === 0 ? { m: 'mod', a: 'siguiente' } : k % 3 === 1 ? { m: 'puntos', j: 0, delta: 1 } : { m: 'puntos', j: 1, delta: 1 };
          marcas.push(hora()); ctl.enviar({ t: 'accion', a: acc }); await espera(700);
        }
        const { m, f, lt } = await pg.evaluar('({ m: window.__m, f: window.__f, lt: window.__lt })');
        const lat = marcas.map(t0 => { const x = m.find(t => t >= t0); return x == null ? null : x - t0; }).filter(x => x != null && x < 600);
        const dts = f.slice(1).map((t, i) => t - f[i]), largos = dts.filter(d => d > 1000 / 60 * 1.5).length;
        const dur = (f[f.length - 1] - f[0]) / 1000;
        R.salida['cpu×' + lento] = { accionADom: resumen(lat), fps: dur > 0 ? +(dts.length / dur).toFixed(1) : null, fotogramasLentos: largos, fotogramas: dts.length, longTasks: lt.length, longTaskMaxMs: lt.length ? Math.max(...lt) : 0,
          como: 'acción enviada por WebSocket → primera mutación del DOM dentro de #stage (MutationObserver); fotogramas por requestAnimationFrame (lento = > 1,5 × 16,7 ms); long tasks por PerformanceObserver. Headless: el ritmo de fotogramas lo marca Chrome sin monitor real' };
        process.stdout.write(`  salida cpu×${lento}: acción→DOM p50 ${pct(lat, 50)} ms p99 ${pct(lat, 99)} ms · ${R.salida['cpu×' + lento].fps} fps · lentos ${largos} · long tasks ${lt.length}\n`);
        await pg.cerrar();
      }
    } finally { await nav.cerrar(); }
  }
  ctl.cerrar(); await S.parar(); S.borrar();

  const dir = path.join(__dirname, 'resultados'); fs.mkdirSync(dir, { recursive: true });
  const nombre = `${R.version}-${R.fecha.slice(0, 16).replace(/[:T]/g, '-')}${ETIQ ? '-' + ETIQ.replace(/[^\w-]/g, '') : ''}`;
  fs.writeFileSync(path.join(dir, nombre + '.json'), JSON.stringify(R, null, 1));
  fs.writeFileSync(path.join(dir, nombre + '.md'), informe(R));
  process.stdout.write('\n' + informe(R) + `\nGuardado en tests/rendimiento/resultados/${nombre}.json\n`);
}

function informe(R) {
  const ok = (v, lim, menor = true) => v == null ? '—' : (menor ? v <= lim : v >= lim) ? '✓' : '✗';
  const L = [`# Rendimiento · PlatóLive ${R.version}${R.etiqueta ? ' · ' + R.etiqueta : ''}`, '', `${R.fecha} · ${R.maquina.cpus} CPU (${R.maquina.modelo}) · ${R.maquina.memoriaGB} GB · Node ${R.maquina.node} · ${R.maquina.so}`, '', '| Métrica | Medido | Presupuesto | |', '|---|---|---|---|'];
  const a = R.arranque; L.push(`| Arranque con proyecto grande (${a.concursos} concursos, ${a.preguntas} preguntas, ${a.transiciones} transiciones, ${a.proyectoKB} KB) | ${a.ms.join(' / ')} ms | < ${a.presupuestoMs} ms | ${ok(Math.max(...a.ms), a.presupuestoMs)} |`);
  const c = R.completo; L.push(`| \`completo\` control (${c.episodio}) | ${(c.control.bytes / 1024).toFixed(0)} KB (${(c.control.gzip / 1024).toFixed(0)} KB gzip) | < 200 KB gzip | ${ok(c.control.gzip, c.presupuestoGzip)} |`);
  L.push(`| \`completo\` salida | ${(c.salida.bytes / 1024).toFixed(0)} KB (${(c.salida.gzip / 1024).toFixed(0)} KB gzip) | < 200 KB gzip | ${ok(c.salida.gzip, c.presupuestoGzip)} |`);
  R.carga.forEach(x => L.push(`| Acción → \`estado\` con ${x.clientes} clientes (10/s) | p50 ${x.p50} · p95 ${x.p95} · p99 ${x.p99} · máx ${x.max} ms${x.clientesQueNoRecibieronTodo ? ` · ${x.clientesQueNoRecibieronTodo} clientes perdieron mensajes` : ''} | (servidor) | |`));
  const r = R.reposo; L.push(`| CPU del servidor en reposo, 20 clientes | ${r.cpuPct} % · ${r.rssMB} MB RSS | < 2 % | ${ok(r.cpuPct, 2)} |`);
  if (R.salida) {
    const s = R.salida; L.push(`| Carga de la salida hasta el primer dibujo | ${s.cargaMs.primeraSinCache} ms sin caché · ${s.cargaMs.resto.join(' / ')} ms con caché | < 1000 ms | ${ok(Math.max(s.cargaMs.primeraSinCache, ...s.cargaMs.resto), 1000)} |`);
    for (const k of Object.keys(s).filter(k => k.startsWith('cpu×'))) { const x = s[k];
      L.push(`| Acción → DOM de la salida (${k}) | p50 ${x.accionADom.p50} · p99 ${x.accionADom.p99} ms | p50 < 30, p99 < 50 ms (a píxel) | ${ok(x.accionADom.p99, 50)} |`);
      L.push(`| Fotogramas en revelados (${k}) | ${x.fps} fps · ${x.fotogramasLentos} lentos de ${x.fotogramas} | ≥ 59 fps, 0 perdidos | ${x.fps >= 59 && !x.fotogramasLentos ? '✓' : '✗'} |`);
      L.push(`| Long tasks > 50 ms en la salida (${k}) | ${x.longTasks} (máx ${x.longTaskMaxMs} ms) | 0 | ${ok(x.longTasks, 0)} |`); }
  }
  L.push('', 'Cómo se ha medido cada cifra: ver el campo `como` del JSON. Sin medir aquí: memoria tras 4 h (soak) y vMix real.');
  return L.join('\n') + '\n';
}
main().catch(e => { console.error(e); process.exit(1); });
