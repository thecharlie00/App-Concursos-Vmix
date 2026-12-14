'use strict';
// Fase 4.2 · Precisión temporal de los cortes del mezclador dentro de una transición, con el servidor de verdad y un
// vMix falso que tarda 30 ms en contestar. Cada corte debería llegar a vMix en inicio + tiempoMs − latencia (si
// compensa) o en inicio + tiempoMs (si no). Objetivo: p99 ≤ 1 fotograma (20 ms a 50 fps) en 500 cortes.
// Después, lo mismo con el ordenador cargado: dos hilos que ocupan las dos CPU, 20 pantallas conectadas y 10 acciones
// por segundo del operador. Ahí se informa de la deriva (no hay objetivo en el prompt: «se reporta la desviación»).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Worker } = require('worker_threads');
const fs = require('fs'), path = require('path');
const { arrancar, espera, hora } = require('../utilidades/servidor');
const { crearVmixFalso } = require('../utilidades/vmix-falso');

const FOTOGRAMA = 20, N_EVENTOS = 10;
const pct = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p / 100 * s.length) - 1))]; };
const resumen = xs => ({ n: xs.length, p50: +pct(xs, 50).toFixed(1), p95: +pct(xs, 95).toFixed(1), p99: +pct(xs, 99).toFixed(1), max: +Math.max(...xs).toFixed(1), min: +Math.min(...xs).toFixed(1) });

async function preparar() {
  const S = await arrancar(); await S.sembrar(); const V = await crearVmixFalso(); V.modo({ retraso: 30 });
  const p = await S.get('/api/proyecto');
  p.ajustes.vmix = Object.assign({}, p.ajustes.vmix, { ip: '127.0.0.1', puerto: V.puerto }); p.ajustes.mezclador = 'vmix';
  p.transiciones = [{ id: 'tr_p', nombre: 'Precisión', tipo: 'directo', duracionTotal: 1100, puntoDeCorteMs: 500, pistas: [{ id: 'p_1', objetivo: 'capa' }],
    keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'opacidad', valor: 1 }],
    // 10 cortes cada 100 ms; los pares compensan la latencia y los impares no. El de 500 ms es el del punto de corte.
    eventosMezclador: Array.from({ length: N_EVENTOS }, (_, i) => ({ tiempoMs: 100 + i * 100, plataforma: 'vmix', funcion: 'Fade', input: 'e' + i, compensarLatencia: i % 2 === 0 })) }];
  const r = await S.post('/api/proyecto', p, 'PUT'); assert.ok(r && !r.error, JSON.stringify(r));
  await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(300);
  return { S, V };
}

/** Lanza la transición `veces` veces y devuelve la desviación (ms, con signo) de cada corte. */
async function medir(S, V, veces) {
  const desv = [], perdidos = [];
  for (let k = 0; k < veces; k++) {
    const lat = (await S.post('/api/mezcladores/medir', {})).vmix.latenciaMs;
    const desfase = Date.now() - hora(); // reloj del servidor (Date.now) frente a las horas del vMix falso
    const antes = V.llamadas.length;
    await S.get('/atajo/transicion/tr_p');
    const T = (await S.get('/api/directo/estado')).estado.transicion;
    await espera(1300);
    const nuevas = V.llamadas.slice(antes).filter(l => l.funcion === 'Fade');
    for (let i = 0; i < N_EVENTOS; i++) {
      const l = nuevas.filter(x => x.params.Input === 'e' + i);
      if (l.length !== 1) { perdidos.push({ k, i, veces: l.length }); continue; }
      const previsto = T.inicio + 100 + i * 100 - (i % 2 === 0 ? lat : 0);
      desv.push(l[0].t + desfase - previsto);
    }
  }
  return { desv, perdidos };
}

test('500 cortes de mezclador en su momento: p99 ≤ 1 fotograma (20 ms)', { timeout: 180e3 }, async () => {
  const { S, V } = await preparar();
  try {
    const { desv, perdidos } = await medir(S, V, 50);
    const abs = desv.map(Math.abs), r = { con_signo: resumen(desv), absoluto: resumen(abs) };
    console.log('  sin carga:', JSON.stringify(r));
    guardar('sin-carga', r);
    assert.deepEqual(perdidos, [], 'cada corte sale una vez y solo una');
    assert.equal(desv.length, 500);
    assert.ok(r.absoluto.p99 <= FOTOGRAMA, `p99 = ${r.absoluto.p99} ms`);
  } finally { await S.parar(); V.cerrar(); S.borrar(); }
});

test('deriva con el ordenador cargado (2 hilos al 100 %, 20 pantallas, 10 acciones/s): se informa', { timeout: 240e3 }, async () => {
  const { S, V } = await preparar();
  const hilos = [0, 1].map(() => new Worker('const f = Date.now() + 9e5; while (Date.now() < f) { Math.sqrt(Math.random()); }', { eval: true }));
  const pantallas = []; for (let i = 0; i < 20; i++) pantallas.push(await S.cliente({ rol: i < 2 ? 'salida' : 'recinto', salida: 'principal' }));
  let sigue = true; const acciones = (async () => { let j = 0; while (sigue) { S.post('/api/directo/accion', { m: 'puntos', j: j++ % 2, delta: 1 }).catch(() => { }); await espera(100); } })();
  try {
    await espera(500);
    const { desv, perdidos } = await medir(S, V, 20);
    const abs = desv.map(Math.abs), r = { con_signo: resumen(desv), absoluto: resumen(abs), fuera_de_un_fotograma: abs.filter(x => x > FOTOGRAMA).length };
    console.log('  con carga:', JSON.stringify(r));
    guardar('con-carga', r);
    assert.deepEqual(perdidos, [], 'ni perdidos ni repetidos aun con carga');
    assert.ok(r.absoluto.max < 250, `con carga, un corte se fue ${r.absoluto.max} ms`); // salvaguarda, no objetivo
  } finally {
    sigue = false; await acciones; hilos.forEach(h => h.terminate()); pantallas.forEach(p => p.cerrar());
    await S.parar(); V.cerrar(); S.borrar();
  }
});

function guardar(que, r) {
  if (Number(process.env.PLATOLIVE_RAPIDO)) return;
  const dir = path.join(__dirname, '../rendimiento/resultados'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'transiciones-precision.json'); let o = {}; try { o = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { }
  o[que] = Object.assign({ fecha: new Date().toISOString() }, r); fs.writeFileSync(f, JSON.stringify(o, null, 1));
}
