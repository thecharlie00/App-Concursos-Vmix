#!/usr/bin/env node
'use strict';
/* Fase 5.2 · Carga y punto de ruptura. Clientes WebSocket de salida repartidos en worker_threads (8 hilos), un
 * operador mandando acciones al ritmo indicado, y para cada acción la hora de llegada del `estado` a cada cliente.
 * Sube el número de clientes hasta que se rompe: p99 > 50 ms, clientes que no reciben todo, o conexiones rechazadas.
 *
 *   node tests/rendimiento/carga.js [--clientes=1,10,50,100,200,400,800] [--ritmo=10] [--segundos=10]
 * Deja tests/rendimiento/resultados/carga-<fecha>.{json,md}.
 * Proyecto: el de ejemplo sembrado, con el episodio de preguntas en directo (mensajes `estado` de ~1–2 KB).
 */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { performance } = require('perf_hooks');
const hora = () => performance.timeOrigin + performance.now();

if (!isMainThread) {
  const { url, n } = workerData, llegadas = []; let abiertos = 0, fallidos = 0, bytes = 0;
  const avisa = () => { if (abiertos + fallidos === n) parentPort.postMessage({ t: 'listos', abiertos, fallidos }); };
  for (let i = 0; i < n; i++) {
    const ws = new WebSocket(url);
    ws.onopen = () => { abiertos++; avisa(); };
    ws.onerror = () => { if (ws.readyState !== 1) { fallidos++; avisa(); } };
    ws.onmessage = e => { const t = hora(); if (typeof e.data !== 'string') return; bytes += e.data.length; if (e.data.indexOf('"t":"estado"') < 0) return; const m = JSON.parse(e.data); if (m.estado && m.estado.marcador) llegadas.push([m.estado.marcador.puntos[0], t]); };
  }
  parentPort.on('message', m => { if (m === 'dame') parentPort.postMessage({ t: 'llegadas', llegadas, bytes }); });
  return;
}

const fs = require('fs'), path = require('path');
const { arrancar, espera } = require('../utilidades/servidor');
const arg = (n, d) => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.split('=')[1] : d; };
const CLIENTES = arg('clientes', '1,10,50,100,200,400,800').split(',').map(Number), RITMO = Number(arg('ritmo', 10)), SEG = Number(arg('segundos', 10)), HILOS = 8;
const pct = (xs, p) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)].toFixed(1); };
const cpuDe = pid => { try { const f = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return Number(f[11]) + Number(f[12]); } catch (e) { return null; } };
const rssDe = pid => { try { return Number((fs.readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+)/) || [])[1]) / 1024; } catch (e) { return null; } };

async function main() {
  const S = await arrancar(); await S.sembrar();
  await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(500);
  const ctl = await S.cliente({ rol: 'control' });
  const filas = []; let rotura = null;
  for (const N of CLIENTES) {
    await S.post('/api/directo/accion', { m: 'setPuntos', j: 0, v: 0 }); await espera(300);
    const hilos = Math.min(HILOS, N), por = Math.ceil(N / hilos), ws = [];
    for (let h = 0; h < hilos; h++) { const n = Math.min(por, N - h * por); if (n > 0) ws.push(new Worker(__filename, { workerData: { url: `ws://127.0.0.1:${S.puerto}/ws?rol=salida&salida=principal`, n } })); }
    const listos = await Promise.all(ws.map(w => new Promise(r => w.on('message', m => m.t === 'listos' && r(m)))));
    const conectados = listos.reduce((a, l) => a + l.abiertos, 0), rechazados = listos.reduce((a, l) => a + l.fallidos, 0);
    await espera(1000);
    const envios = {}, total = RITMO * SEG, c0 = cpuDe(S.proc.pid), t0 = Date.now();
    for (let k = 1; k <= total; k++) { envios[k] = hora(); ctl.enviar({ t: 'accion', a: { m: 'setPuntos', j: 0, v: k } }); await espera(1000 / RITMO); }
    const c1 = cpuDe(S.proc.pid), t1 = Date.now();
    await espera(1500);
    const lat = []; let incompletos = 0, bytes = 0;
    for (const w of ws) {
      const { llegadas, bytes: b } = await new Promise(r => { w.once('message', r); w.postMessage('dame'); }); bytes += b;
      // por cliente no se distingue dentro del hilo: se cuentan llegadas por valor
      const cuenta = {}; for (const [v, t] of llegadas) if (envios[v]) { cuenta[v] = (cuenta[v] || 0) + 1; lat.push(t - envios[v]); }
      const esperadas = (listos[ws.indexOf(w)].abiertos) * total, recibidas = Object.values(cuenta).reduce((a, b) => a + b, 0);
      if (recibidas < esperadas) incompletos += esperadas - recibidas;
      await w.terminate();
    }
    const f = { clientes: N, conectados, rechazados, acciones: total, ritmo: RITMO + '/s', p50: pct(lat, 50), p95: pct(lat, 95), p99: pct(lat, 99), max: lat.length ? +lat.reduce((a, b) => a > b ? a : b).toFixed(1) : null,
      estadosPerdidos: incompletos, cpuServidorPct: c0 == null ? null : +(((c1 - c0) / 100) / ((t1 - t0) / 1000) * 100).toFixed(1), rssMB: rssDe(S.proc.pid), MBporSegundoSalientes: +(bytes / 1048576 / ((t1 - t0) / 1000)).toFixed(2) };
    filas.push(f);
    process.stdout.write(`  ${N} clientes: p50 ${f.p50} · p95 ${f.p95} · p99 ${f.p99} · máx ${f.max} ms · perdidos ${f.estadosPerdidos} · rechazados ${rechazados} · CPU ${f.cpuServidorPct} % · ${f.MBporSegundoSalientes} MB/s\n`);
    if (!rotura && (f.p99 > 50 || f.estadosPerdidos > 0 || rechazados > 0)) rotura = { clientes: N, motivo: f.p99 > 50 ? `p99 ${f.p99} ms > 50 ms` : f.estadosPerdidos ? `${f.estadosPerdidos} estados perdidos` : `${rechazados} conexiones rechazadas` };
    await espera(1500);
  }
  ctl.cerrar(); await S.parar(); S.borrar();
  const R = { fecha: new Date().toISOString(), ritmo: RITMO, segundos: SEG, hilos: HILOS, filas, rotura, como: 'acción por WebSocket desde un control → llegada del `estado` a cada cliente de salida (mismo equipo; los clientes compiten por la CPU con el servidor: 2 núcleos)' };
  const dir = path.join(__dirname, 'resultados'), nombre = `carga-${R.fecha.slice(0, 16).replace(/[:T]/g, '-')}-${RITMO}por-s`;
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, nombre + '.json'), JSON.stringify(R, null, 1));
  const md = [`# Carga · ${RITMO} acciones/s durante ${SEG} s (${R.fecha})`, '', R.como, '', '| Clientes | Conectados | p50 ms | p95 ms | p99 ms | Máx ms | Estados perdidos | CPU servidor | MB/s salientes | RSS MB |', '|---|---|---|---|---|---|---|---|---|---|',
    ...filas.map(f => `| ${f.clientes} | ${f.conectados} | ${f.p50} | ${f.p95} | ${f.p99} | ${f.max} | ${f.estadosPerdidos} | ${f.cpuServidorPct} % | ${f.MBporSegundoSalientes} | ${f.rssMB && f.rssMB.toFixed(0)} |`), '',
    rotura ? `**Punto de ruptura:** ${rotura.clientes} clientes (${rotura.motivo}).` : '**Sin ruptura** en el rango probado.'].join('\n');
  fs.writeFileSync(path.join(dir, nombre + '.md'), md + '\n'); process.stdout.write('\n' + md + '\n');
}
main().catch(e => { console.error(e); process.exit(1); });
