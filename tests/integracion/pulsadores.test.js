'use strict';
// Fase 3.4 · Pulsadores con el servidor de verdad y 8 móviles (clientes WebSocket nativos con su hora sincronizada).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');

let S, M = [];
const JUG = Array.from({ length: 8 }, (_, i) => ({ nombre: 'J' + i, color: '#888888' }));
const estado = async () => (await S.get('/api/directo/estado')).estado.pulsador;
const armar = async () => { await S.post('/api/directo/accion', { m: 'pulsador', a: 'reiniciar' }); await S.post('/api/directo/accion', { m: 'pulsador', a: 'armar' }); await espera(50); };
const pulsar = (j, hora = Date.now()) => M[j].enviar({ t: 'pulsar', hora });
test.before(async () => { S = await arrancar(); await S.sembrar({ jugadores: JUG }); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); for (let j = 0; j < 8; j++) M.push(await S.cliente({ rol: 'pulsador', j })); });
test.after(async () => { M.forEach(c => c.cerrar()); await S.parar(); S.borrar(); });

test('8 pulsadores con 0, 5, 15, 30 y 100 ms de diferencia: el orden del servidor es el real', async () => {
  // Se manda en orden inverso de llegada a propósito para los empates cercanos: manda la hora de cada pulsación
  const retrasos = [100, 30, 15, 5, 0, 0, 115, 130]; // ms desde la primera
  await armar(); const t0 = Date.now() + 20;
  const orden = retrasos.map((r, j) => ({ j, r })).sort((a, b) => a.r - b.r);
  for (const { j, r } of orden) { const falta = t0 + r - Date.now(); if (falta > 0) await espera(falta); pulsar(j, t0 + r); }
  await espera(350);
  const P = await estado();
  assert.ok([4, 5].includes(P.ganador), `gana uno de los dos que pulsaron a la vez (4 o 5), no ${P.ganador}`);
  const dentro = P.orden.filter(x => !x.tarde);
  assert.deepEqual(dentro.map(x => x.j).slice(2, 5), [3, 2, 1], 'después van los de 5, 15 y 30 ms');
  for (const x of dentro) assert.ok(Math.abs(x.ms - retrasos[x.j]) <= 3, `J${x.j}: ${x.ms} ms medidos, ${retrasos[x.j]} reales`);
  assert.ok(dentro.length >= 6, 'los que llegan dentro de la ventana de 150 ms cuentan');
});

test('pulsar antes de armar no cuenta (y no deja nada a medias)', async () => {
  await S.post('/api/directo/accion', { m: 'pulsador', a: 'reiniciar' }); await espera(30);
  pulsar(2); await espera(250);
  let P = await estado(); assert.equal(P.ganador, -1); assert.equal(P.armado, false);
  await S.post('/api/directo/accion', { m: 'pulsador', a: 'armar' }); await espera(30);
  P = await estado(); assert.equal(P.armado, true); assert.equal(P.ganador, -1); assert.deepEqual(P.orden, []);
  pulsar(6); await espera(250); assert.equal((await estado()).ganador, 6);
});

test('un concursante se reconecta a mitad de la pregunta y su pulsación cuenta', async () => {
  await armar(); M[3].cerrar(); await espera(200);
  M[3] = await S.cliente({ rol: 'pulsador', j: 3 }); const mini = await M[3].esperar(m => m.t === 'mini', 3000, 0);
  assert.ok(mini.pulsador && mini.pulsador.armado, 'al volver recibe que el pulsador está armado');
  pulsar(3); await espera(250); assert.equal((await estado()).ganador, 3);
});

test('50 pulsaciones por segundo de un móvil no cuentan doble ni retrasan a los demás', async () => {
  await armar(); let seguir = true, n = 0;
  const spam = (async () => { while (seguir) { pulsar(7, Date.now() + 40); n++; await espera(20); } })(); // además intenta adelantarse 40 ms
  await espera(300);
  const t0 = performance.now(); await S.post('/api/directo/accion', { m: 'puntos', j: 0, delta: 1 }); const lat = performance.now() - t0;
  seguir = false; await spam; await espera(250);
  const P = await estado();
  assert.ok(n >= 12, 'el spam llegó a mandar ' + n);
  assert.equal(P.orden.filter(x => x.j === 7).length, 1, 'el del spam aparece una sola vez');
  assert.ok(lat < 100, `el servidor sigue respondiendo (${lat.toFixed(1)} ms)`);
});
