'use strict';
// Temporizadores de la Partida con reloj simulado: nada de esperas reales
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Partida } = require('../../server/motor');
const { Almacen } = require('../../server/almacen');
const { EJEMPLOS } = require('../../server/modulos');
const { crearReloj } = require('../utilidades/reloj');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloj-')); const al = new Almacen(dir); al.abrir(al.crear('Reloj'));
function partida(mod, reloj, extra = {}) {
  const emitidos = [];
  const P = new Partida(Object.assign({ almacen: al, reloj, preroll: 0,
    episodio: { id: 'e_' + mod + Math.random().toString(36).slice(2, 6), nombre: 'e', plantillaId: 'p', contenido: { items: JSON.parse(JSON.stringify((EJEMPLOS[mod] || {}).items || [])) }, jugadores: [{ nombre: 'A' }, { nombre: 'B' }, { nombre: 'C' }], rotulos: {}, crono: { segundos: 30 } },
    plantilla: { id: 'p', nombre: 'p', modulo: mod, reglas: {}, escena: {}, sonidos: {}, vmix: [] },
    alEmitir: (e, ev) => emitidos.push({ t: reloj.ahora(), ev: (ev || []).map(x => x.tipo) }) }, extra));
  return { P, emitidos };
}

test('reloj simulado: orden por hora y por alta, y temporizadores programados durante el avance', () => {
  const r = crearReloj(0), log = [];
  r.fijar(() => log.push('b@20'), 20); r.fijar(() => log.push('a@10'), 10); r.fijar(() => { log.push('c@10'); r.fijar(() => log.push('d@15'), 5); }, 10);
  const q = r.fijar(() => log.push('nunca'), 12); r.quitar(q);
  assert.equal(r.avanzar(15), 3); assert.deepEqual(log, ['a@10', 'c@10', 'd@15']); assert.equal(r.ahora(), 15);
  r.avanzar(5); assert.deepEqual(log, ['a@10', 'c@10', 'd@15', 'b@20']); assert.equal(r.pendientes(), 0);
});

test('crono: aviso a 10 s del final y fin exacto, sin esperar', () => {
  const r = crearReloj(); const { P, emitidos } = partida('preguntas', r);
  P.ejecutar({ m: 'crono', a: 'iniciar' }); const t0 = r.ahora();
  r.avanzar(19_999); assert.ok(!emitidos.some(e => e.ev.includes('tiempoAviso')));
  r.avanzar(1); assert.equal(emitidos.find(e => e.ev.includes('tiempoAviso')).t, t0 + 20_000);
  r.avanzar(9_999); assert.equal(P.estado.crono.corriendo, true);
  r.avanzar(1); assert.equal(P.estado.crono.corriendo, false); assert.equal(P.estado.crono.restante, 0);
  assert.equal(emitidos.find(e => e.ev.includes('tiempoFin')).t, t0 + 30_000);
  P.cerrar();
});

test('crono: pausar, restar y reanudar cuadran al milisegundo', () => {
  const r = crearReloj(); const { P } = partida('preguntas', r);
  P.ejecutar({ m: 'crono', a: 'iniciar' }); r.avanzar(12_500);
  P.ejecutar({ m: 'crono', a: 'pausar' }); assert.equal(P.estado.crono.restante, 17.5);
  r.avanzar(60_000); assert.equal(P.estado.crono.restante, 17.5, 'en pausa no corre');
  P.ejecutar({ m: 'crono', a: 'restar', segundos: 5 }); assert.equal(P.estado.crono.restante, 12.5);
  P.ejecutar({ m: 'crono', a: 'iniciar' }); r.avanzar(12_499); assert.equal(P.estado.crono.corriendo, true);
  r.avanzar(1); assert.equal(P.estado.crono.corriendo, false);
  P.cerrar();
});

test('pulsador: la ventana de 150 ms ordena por la hora de cada pulsación', () => {
  const r = crearReloj(); const { P } = partida('preguntas', r);
  P.ejecutar({ m: 'pulsador', a: 'armar' });
  const t = r.ahora();
  P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 1, t: t + 30 }); // llega primero pero pulsó después
  r.avanzar(20); P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 2, t: t + 5 });
  assert.equal(P.estado.pulsador.ganador, -1, 'aún dentro de la ventana');
  r.avanzar(130); assert.equal(P.estado.pulsador.ganador, 2, 'gana quien pulsó antes, no quien llegó antes');
  P.cerrar();
});

test('bomba: explota exactamente cuando toca', () => {
  const r = crearReloj(); const { P } = partida('bomba', r);
  const empezar = P.acciones().find(a => a.activo !== false && /empezar|encender|activar|iniciar/.test(a.id));
  assert.ok(empezar, 'la bomba tiene una acción para empezar: ' + P.acciones().map(a => a.id).join(','));
  P.ejecutar({ m: 'mod', a: empezar.id, args: empezar.args || {} });
  const fin = P.estado.mod.finEn; assert.ok(fin > r.ahora());
  r.avanzar(fin - r.ahora() - 1); assert.ok(P.estado.mod.corriendo, 'un milisegundo antes sigue');
  r.avanzar(1 + 50); assert.ok(!P.estado.mod.corriendo, 'después ha explotado');
  P.cerrar();
});
