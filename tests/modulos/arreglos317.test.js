'use strict';
// 3.17 · Pruebas de regresión de los arreglos del motor: modo seguro (PL-056), rehacer (PL-019), acciones apagadas
// (PL-017), avisos al operador (PL-009, PL-057), ruleta con semilla (PL-020), reglas de segundos (PL-021) y
// transición encadenada (PL-030).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Partida } = require('../../server/motor');
const { Almacen } = require('../../server/almacen');
const { EJEMPLOS, MODULOS, reglasCon } = require('../../server/modulos');
const { crearReloj } = require('../utilidades/reloj');

const al = new Almacen(fs.mkdtempSync(path.join(os.tmpdir(), 'a317-'))); al.abrir(al.crear('Arreglos 3.17'));
let n = 0;
const nueva = (modulo = 'preguntas', extra = {}) => { const avisos = [], reloj = crearReloj(1e6); const P = new Partida(Object.assign({ almacen: al, reloj, preroll: 0, alEmitir() {}, alAviso: (t, nv) => avisos.push({ t, nv }),
  episodio: { id: 'a' + (n++), nombre: 'a', plantillaId: 'p', contenido: JSON.parse(JSON.stringify(EJEMPLOS[modulo])), jugadores: [{ nombre: 'A' }, { nombre: 'B' }], rotulos: {}, crono: { segundos: 30 } },
  plantilla: { id: 'p', nombre: 'p', modulo, reglas: extra.reglas || {}, escena: {}, sonidos: {}, vmix: [] } }, extra.partida || {})); P.avisos = avisos; P.reloj = reloj; return P; };

test('PL-056 · modo seguro: entra y sale, bloquea el juego y lo dice; deshacer sigue funcionando', () => {
  const P = nueva(); P.ejecutar({ m: 'puntos', j: 0, delta: 50 });
  P.ejecutar({ m: 'seguro', v: true }); assert.equal(P.estado.seguro, true);
  for (const a of [{ m: 'puntos', j: 0, delta: 50 }, { m: 'mod', a: 'mostrar' }, { m: 'escena', v: 'vacia' }, { m: 'presentar' }]) { const r = P.ejecutar(a); assert.ok(r && r.rechazada, 'rechazada: ' + JSON.stringify(a)); }
  assert.deepEqual(P.estado.marcador.puntos, [50, 0], 'los puntos no cambian en modo seguro');
  assert.ok(P.avisos.some(x => /modo seguro/i.test(x.t)), 'el operador se entera');
  P.ejecutar({ m: 'seguro' }); assert.equal(P.estado.seguro, false, 'sin v, alterna');
  P.ejecutar({ m: 'puntos', j: 0, delta: 50 }); assert.deepEqual(P.estado.marcador.puntos, [100, 0], 'fuera del modo seguro se juega');
  P.cerrar();
});

test('PL-019 · rehacer vuelve exactamente a lo deshecho; una acción nueva lo vacía', () => {
  const P = nueva('ruleta'); P.ejecutar({ m: 'mod', a: 'girar' }); P.reloj.avanzar(60e3); const tras = JSON.stringify(P.estado.mod);
  assert.ok(P.estado.mod.resultado !== null, 'la ruleta ha parado');
  P.ejecutar({ m: 'deshacer' }); assert.notEqual(JSON.stringify(P.estado.mod), tras);
  P.ejecutar({ m: 'rehacer' }); assert.equal(JSON.stringify(P.estado.mod), tras, 'mismo resultado de la ruleta (no vuelve a tirar)');
  P.ejecutar({ m: 'deshacer' }); P.ejecutar({ m: 'puntos', j: 1, delta: 10 }); const antes = JSON.stringify(P.estado);
  P.ejecutar({ m: 'rehacer' }); assert.equal(JSON.stringify(P.estado), antes, 'tras una acción nueva no hay nada que rehacer');
  P.cerrar();
});

test('PL-017 · una acción apagada no se ejecuta aunque llegue por atajo, y se dice por qué', () => {
  const P = nueva(); const apagada = P.acciones().find(b => b.activo === false);
  assert.ok(apagada, 'el ejemplo tiene alguna acción apagada al empezar');
  const antes = JSON.stringify(P.estado.mod), r = P.ejecutar({ m: 'mod', a: apagada.id });
  assert.ok(r && r.rechazada && /no está disponible/.test(r.rechazada)); assert.equal(JSON.stringify(P.estado.mod), antes);
  assert.ok(P.avisos.some(x => /no está disponible/.test(x.t)));
  P.cerrar();
});

test('PL-009 · un error dentro de una acción avisa al operador y deja el estado como estaba', () => {
  const P = nueva(); const antes = JSON.stringify(P.estado);
  const orig = P.mod.aplicar; P.mod = Object.assign({}, P.mod, { aplicar() { throw new Error('fallo de prueba'); } });
  P.ejecutar({ m: 'mod', a: 'mostrar' }); P.mod = Object.assign({}, P.mod, { aplicar: orig });
  assert.equal(JSON.stringify(P.estado), antes); assert.ok(P.avisos.some(x => x.nv === 'error' && /fallo de prueba/.test(x.t)));
  P.cerrar();
});

test('PL-057 · si no se puede guardar la partida, el operador lo sabe (una vez por minuto)', () => {
  const P = nueva(); const orig = al.escribirJSON; al.escribirJSON = () => { throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' }); };
  try { P.guardarYa(); P.guardarYa(); } finally { al.escribirJSON = orig; }
  const av = P.avisos.filter(x => /No se puede guardar la partida/.test(x.t));
  assert.equal(av.length, 1, 'solo una vez'); assert.match(av[0].t, /No queda espacio en el disco/);
  P.cerrar();
});

test('PL-020 · ruleta con «semilla»: dos partidas con la misma semilla tiran igual', () => {
  const tiradas = sem => { const P = nueva('ruleta', { reglas: { semilla: sem } }), r = []; for (let k = 0; k < 6; k++) { P.ejecutar({ m: 'mod', a: 'girar' }); P.reloj.avanzar(60e3); r.push(P.estado.mod.resultado); P.ejecutar({ m: 'mod', a: 'reiniciar' }); } P.cerrar(); return r.join(','); };
  assert.equal(tiradas(42), tiradas(42)); assert.notEqual(tiradas(42), tiradas(7));
});

test('PL-021 · las reglas de segundos tienen mínimo: nada negativo llega al juego', () => {
  for (const [mod, m] of Object.entries(MODULOS)) for (const d of (m.reglas || []).filter(x => x.max === 86400)) {
    const r = reglasCon(mod, { [d.k]: -30 }); assert.ok(r[d.k] >= 0, `${mod}.${d.k} = ${r[d.k]}`);
  }
});

test('PL-030 · una transición lanzada encima de otra lleva la anterior (para su alAbortar)', () => {
  const def = { id: 't1', nombre: 't', tipo: 'grafica', duracionTotal: 2000, fps: 50, pistas: [], keyframes: [], eventosAudio: [], eventosMezclador: [], marcadores: [], alAbortar: 'saltarAlFinal', schema: 1 };
  const P = nueva('preguntas', { partida: { transiciones: [def, Object.assign({}, def, { id: 't2' })] } });
  P.ejecutar({ m: 'transicion', a: 'lanzar', id: 't1' }); const n1 = P.estado.transicion && P.estado.transicion.n;
  P.ejecutar({ m: 'transicion', a: 'lanzar', id: 't2' }); const T = P.estado.transicion;
  assert.ok(T && T.anterior, 'hay anterior: ' + JSON.stringify(T)); assert.equal(T.anterior.n, n1); assert.equal(T.anterior.alAbortar, 'saltarAlFinal');
  P.cerrar();
});
