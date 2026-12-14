'use strict';
// Fase 4.2 · Deriva del planificador con el bucle de eventos ocupado (reloj REAL). Trabajo síncrono de B ms cada 20 ms
// en el mismo proceso, como un guardado o una serialización grande. Ningún planificador puede adelantarse a un hilo
// ocupado: lo que se mide es que el retraso no se ACUMULA (cada tarea va a su hora absoluta) y queda acotado por B.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('perf_hooks');
const { crearPlanificador } = require('../../server/planificador');

const pct = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)]; };
const ahora = () => performance.timeOrigin + performance.now();

async function medir(bloqueo, n = 120) {
  const P = crearPlanificador({ ahora }), desv = [], t0 = ahora() + 50;
  // tareas a lo largo de 3 s, en orden aleatorio de alta
  const tiempos = Array.from({ length: n }, (_, i) => t0 + i * (3000 / n) + (i * 7919 % 13));
  const fin = new Promise(ok => { let quedan = n; for (const t of tiempos.slice().sort(() => Math.random() - 0.5)) P.en(t, () => { desv.push(ahora() - t); if (--quedan === 0) ok(); }); });
  const carga = bloqueo ? setInterval(() => { const f = performance.now() + bloqueo; while (performance.now() < f); }, 20) : null;
  await fin; clearInterval(carga); P.detener();
  return { bloqueo, p50: +pct(desv, 50).toFixed(1), p99: +pct(desv, 99).toFixed(1), max: +Math.max(...desv).toFixed(1), adelantadas: desv.filter(d => d < -1).length, ultimas10: +(desv.slice(-10).reduce((a, b) => a + b, 0) / 10).toFixed(1) };
}

test('deriva del planificador con el bucle ocupado: acotada por el bloqueo y sin acumularse', { timeout: 60e3 }, async () => {
  const filas = [];
  for (const b of Number(process.env.PLATOLIVE_RAPIDO) ? [0, 15] : [0, 5, 15, 40]) filas.push(await medir(b));
  console.log('  ' + filas.map(f => JSON.stringify(f)).join('\n  '));
  for (const f of filas) {
    assert.equal(f.adelantadas, 0, `con ${f.bloqueo} ms de bloqueo alguna tarea salió antes de su hora`);
    // con bloqueos más largos que el intervalo (40 ms cada 20 ms) dos bloqueos van seguidos: la cota es el doble
    const cota = (f.bloqueo > 20 ? 2 : 1) * f.bloqueo + 15;
    assert.ok(f.max <= cota, `con ${f.bloqueo} ms de bloqueo, retraso máximo ${f.max} ms (cota ${cota})`);
    assert.ok(f.ultimas10 <= f.bloqueo + 8, `el retraso se acumula: las últimas van ${f.ultimas10} ms tarde`);
  }
  assert.ok(filas[0].p99 <= 20, `sin carga, p99 = ${filas[0].p99} ms`);
});
