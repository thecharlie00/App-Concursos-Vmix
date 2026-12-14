'use strict';
// Fase 1.4 · Seguridad con el servidor de verdad. Las pruebas marcadas `todo` describen el comportamiento correcto de
// un hallazgo ABIERTO (docs/calidad/FASE-1.md): hoy fallan a propósito y no rompen la batería. Al arreglarlo se quita
// el `todo` y pasa a ser la prueba de regresión.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const { arrancar, cliente, espera } = require('../utilidades/servidor');

const ipRed = () => { for (const v of Object.values(os.networkInterfaces())) for (const x of v) if (x.family === 'IPv4' && !x.internal) return x.address; return null; };
const IP = ipRed();
let S;
test.before(async () => { S = await arrancar({ env: { PLATOLIVE_RED: '1' } }); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); });
test.after(async () => { await S.parar(); S.borrar(); });
const desdeRed = params => cliente(`ws://${IP}:${S.puerto}/ws?` + new URLSearchParams(params));
const puntos0 = async () => (await S.get('/api/directo/estado')).estado.marcador.puntos[0];

test('en red local sin PIN, un móvil de concursante (pulsador) no puede mandar acciones de operador', { skip: !IP && 'sin interfaz de red' }, async () => {
  const antes = await puntos0();
  const pul = await desdeRed({ rol: 'pulsador', j: 0 });
  pul.enviar({ t: 'accion', a: { m: 'puntos', j: 0, delta: 500 } }); await espera(300);
  pul.cerrar();
  assert.equal(await puntos0(), antes, 'el pulsador ha sumado 500 puntos');
});

test('PL-001 · en red local sin PIN, una conexión de salida o recinto no puede mandar acciones de operador', { skip: !IP && 'sin interfaz de red', todo: 'PL-001 abierto' }, async () => {
  const antes = await puntos0();
  for (const rol of ['salida', 'votante', 'recinto', 'presentador']) { const c = await desdeRed({ rol, salida: 'principal' }); c.enviar({ t: 'accion', a: { m: 'puntos', j: 0, delta: 7 } }); await espera(150); c.cerrar(); }
  assert.equal(await puntos0(), antes);
});

test('PL-002 · un mensaje WebSocket enorme se rechaza sin afectar a los demás', { todo: 'PL-002 abierto' }, async () => {
  const otro = await S.cliente({ rol: 'control' });
  const malo = await S.cliente({ rol: 'salida', salida: 'principal' });
  let cerrado = null; malo.ws.addEventListener('close', e => { cerrado = e.code; });
  malo.enviar('{"t":"info","info":{"x":"' + 'a'.repeat(8 * 1024 * 1024) + '"}}');
  await espera(800);
  assert.equal(cerrado, 1009, 'el servidor debe cerrar con 1009 (mensaje demasiado grande)');
  const n = otro.recibidos.length; await S.post('/api/directo/accion', { m: 'puntos', j: 1, delta: 1 });
  await otro.esperar(m => m.t === 'estado', 2000, n); otro.cerrar();
});

test('PL-003 · 1000 mensajes por segundo de un cliente no retrasan al resto', async () => {
  const ctl = await S.cliente({ rol: 'control' }), sal = await S.cliente({ rol: 'salida', salida: 'principal' }), spam = await S.cliente({ rol: 'salida', salida: 'spam' });
  let seguir = true; (async () => { while (seguir) { for (let i = 0; i < 100; i++) spam.enviar({ t: 'info', info: { ancho: i, alto: 1, salida: 'spam' } }); await espera(100); } })();
  await espera(300); const lat = [];
  for (let k = 0; k < 20; k++) { const n = sal.recibidos.length, t0 = performance.now(); ctl.enviar({ t: 'accion', a: { m: 'puntos', j: 1, delta: 1 } }); await sal.esperar(m => m.t === 'estado', 3000, n); lat.push(performance.now() - t0); await espera(50); }
  seguir = false; [ctl, sal, spam].forEach(c => c.cerrar());
  lat.sort((a, b) => a - b); const p95 = lat[Math.floor(lat.length * 0.95) - 1];
  assert.ok(p95 < 50, `latencia p95 con spam: ${p95.toFixed(1)} ms`);
});

test('PL-005 · un pulsador no puede ganar mandando una hora falsa', { todo: 'PL-005 abierto' }, async () => {
  await S.post('/api/directo/accion', { m: 'pulsador', a: 'armar' }); await espera(100);
  const honesto = await S.cliente({ rol: 'pulsador', j: 1 }), tramposo = await S.cliente({ rol: 'pulsador', j: 0 });
  const ahora = Date.now();
  honesto.enviar({ t: 'pulsar', hora: ahora });
  await espera(60);
  tramposo.enviar({ t: 'pulsar', hora: Date.now() - 1400 }); // pulsó 60 ms después, pero dice que fue 1,4 s antes
  await espera(400);
  const g = (await S.get('/api/directo/estado')).estado.pulsador.ganador; honesto.cerrar(); tramposo.cerrar();
  await S.post('/api/directo/accion', { m: 'pulsador', a: 'reiniciar' });
  assert.equal(g, 1, 'gana quien pulsó primero de verdad');
});

test('PL-006 · una ruta con un byte nulo responde 404 sin enseñar errores internos', { todo: 'PL-006 abierto' }, async () => {
  for (const r of ['/recursos/%00', '/web/salida.js%00.png']) { const x = await S.pedir(r); assert.equal(x.status, 404, r); assert.ok(!/argument|Uint8Array|stack/i.test(x.texto), x.texto); }
});

test('rutas con ../ no salen de sus carpetas', async () => {
  for (const r of ['/recursos/..%2f..%2f..%2fetc%2fpasswd', '/web/..%2fserver%2findex.js', '/web/%2e%2e/%2e%2e/etc/passwd', '/api/galeria/recurso?archivo=..%2f..%2fajustes.json', '/api/recursos/..%2f..%2fajustes.json']) {
    const x = await S.pedir(r); assert.ok(x.status >= 400, r + ' → ' + x.status); assert.ok(!/root:|require\(|"pin"/.test(x.texto), r);
  }
});

test('PL-007 · la cookie ya no lleva el PIN, y las cookies antiguas siguen valiendo', { skip: !IP && 'sin interfaz de red' }, async () => {
  await S.post('/api/ajustes/pin', { pin: '777888' });
  try {
    const base = `http://${IP}:${S.puerto}`;
    const otraIp = await fetch(base + '/api/info'); assert.equal((await otraIp.json()).autorizado, false, 'sin PIN no está autorizado');
    // (la IP de red quedó bloqueada en la prueba anterior: se usa ?pin= correcto desde local para comprobar la firma)
    const r = await fetch(S.base + '/api/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: '777888' }) });
    const ck = r.headers.get('set-cookie') || ''; assert.ok(/HttpOnly/i.test(ck), ck);
    assert.ok(!ck.includes('777888'), 'la cookie no debe contener el PIN: ' + ck);
    const valor = ck.match(/estudio_pin=([^;]+)/)[1];
    const conFirma = await fetch(base + '/api/info', { headers: { cookie: 'estudio_pin=' + valor } });
    const conPinViejo = await fetch(base + '/api/info', { headers: { cookie: 'estudio_pin=777888' } });
    assert.equal((await conFirma.json()).autorizado, true, 'la cookie firmada autoriza');
    assert.equal((await conPinViejo.json()).autorizado, true, 'una cookie antigua con el PIN sigue valiendo (compatibilidad)');
  } finally { await S.post('/api/ajustes/pin', { pin: '' }); }
});

test('PL-007 · el PIN no se puede adivinar probando desde la red', { skip: !IP && 'sin interfaz de red' }, async () => {
  await S.post('/api/ajustes/pin', { pin: '4821' });
  try {
    const intento = pin => fetch(`http://${IP}:${S.puerto}/api/pin`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
    let bloqueado = false;
    for (let i = 0; i < 30; i++) { const r = await intento(String(1000 + i)); if (r.status === 429) { bloqueado = true; break; } }
    assert.ok(bloqueado, 'después de varios fallos seguidos, la red debe recibir 429 (demasiados intentos)');
    const bueno = await intento('4821'); assert.equal(bueno.status, 429, 'mientras dura el bloqueo, ni el PIN bueno entra desde esa IP');
  } finally { await S.post('/api/ajustes/pin', { pin: '' }); }
});
