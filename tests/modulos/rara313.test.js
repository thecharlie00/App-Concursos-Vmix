// 3.13: «Cuanto más rara, mejor» (al estilo de Krillion): puntos por rareza, fallos que restan tiempo, fin al acabar el reloj y el chat jugando
const assert = require('assert');
const { MODULOS, EJEMPLOS, reglasCon } = require('../../server/modulos'), { Partida } = require('../../server/motor'), CJ = require('../../server/chatjuego');
const M = MODULOS.rara, C = EJEMPLOS.rara, R = reglasCon('rara', {});
const ctx = (r = R) => ({ contenido: C, reglas: r, jugadores: [{}, {}] });
const ap = (st, a, args = {}, r) => M.aplicar(st, a, args, ctx(r));
// Formato de respuestas
assert.deepStrictEqual(M.respuestas('Manzana = 10\nFresa / Frutilla: 25\nLichi 100\nSin puntos'), [{ r: 'Manzana', p: 10 }, { r: 'Fresa / Frutilla', p: 25 }, { r: 'Lichi', p: 100 }, { r: 'Sin puntos', p: 10 }]);
let r = ap(M.init(), 'empezar'); assert.strictEqual(r.estado.fase, 'jugando'); assert.ok(r.eventos.some(e => e.tipo === '_crono' && e.a === 'reiniciar' && e.segundos === 25));
r = ap(r.estado, 'texto', { texto: '¡La PITAHAYA!' }); assert.deepStrictEqual(r.eventos.map(e => e.tipo), ['acierto', 'profunda', '_puntosTurno']); assert.strictEqual(r.eventos[2].delta, 100);
r = ap(r.estado, 'texto', { texto: 'frutilla' }); assert.strictEqual(r.eventos[0].p, 25, 'otra forma de decirlo');
r = ap(r.estado, 'texto', { texto: 'fresa' }); assert.strictEqual(r.eventos[0].tipo, 'repetida');
r = ap(r.estado, 'texto', { texto: 'coche' }); assert.deepStrictEqual(r.eventos, [{ tipo: 'fallo', texto: 'coche' }, { tipo: '_crono', a: 'restar', segundos: 3 }]);
r = ap(r.estado, 'texto', { texto: 'manzana' }, Object.assign({}, R, { multiplicador: 2 })); assert.strictEqual(r.eventos.find(e => e.tipo === '_puntosTurno').delta, 20, 'multiplicador');
// Chat: puntúa por rareza al ranking, no a los concursantes
const objs = CJ.objetivos('rara', r.estado, C.items, M); assert.ok(objs.every(o => o.puntos > 0) && !objs.some(o => /pitahaya/i.test(o.respuesta)));
const o = objs.find(x => CJ.coincide('maracuya', x.respuesta, true)); assert.strictEqual(o.puntos, 100);
r = ap(r.estado, o.accion, Object.assign({ quien: 'leo' }, o.args)); assert.ok(!r.eventos.some(e => e.tipo === '_puntosTurno')); assert.strictEqual(r.estado.dichas.slice(-1)[0].quien, 'leo');
// Fin al acabar el tiempo (motor) y resta de segundos
const P = new Partida({ plantilla: { id: 'p', modulo: 'rara', reglas: {} }, episodio: { id: 'e', contenido: C, jugadores: [{ nombre: 'A' }, { nombre: 'B' }] }, almacen: { leerJSON: () => null, escribirJSON() {}, rutaPartida: () => '' }, alEmitir() {}, alEventos() {} });
P.ejecutar({ m: 'mod', a: 'empezar' }); assert.ok(P.estado.crono.corriendo);
const antes = P.estado.crono.finEn; P.ejecutar({ m: 'mod', a: 'texto', args: { texto: 'zzz' } }); assert.ok(antes - P.estado.crono.finEn >= 2900, 'resta 3 s');
P.estado.crono.finEn = Date.now() + 30; P.programarCrono();
setTimeout(() => { assert.strictEqual(P.estado.mod.fase, 'fin', 'se cierra sola al acabar el tiempo'); console.log('OK: 3.13 (Cuanto más rara, mejor)'); process.exit(0); }, 200);
