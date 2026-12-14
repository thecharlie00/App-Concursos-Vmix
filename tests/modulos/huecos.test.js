'use strict';
// Fase 2.3 · Los huecos de la matriz: acciones a las que el explorador al azar no llega (necesitan una preparación
// concreta). Cada una con su guion: preparación → acción (feliz) → deshacer exacto → retomar tras reiniciar.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { nuevaPartida, revisar } = require('../utilidades/fuzz');
const { crearReloj } = require('../utilidades/reloj');
const { EJEMPLOS } = require('../../server/modulos');

let N = 0;
const canon = e => { const o = JSON.parse(JSON.stringify(e)); if (o.crono && o.crono.corriendo) delete o.crono.restante; return JSON.stringify(o); };
const sinErrores = fn => { const e = [], o = console.error; console.error = (...a) => e.push(a.join(' ')); try { fn(); } finally { console.error = o; } assert.deepEqual(e.filter(x => /descartada/.test(x)), [], 'la acción lanzó un error'); };

/** prepara(P) deja la partida justo antes; accion = { a, args }; cambia(antes, despues) comprueba el efecto. */
function caso(mod, nombre, prepara, accion, cambia) {
  test(`${mod}.${accion.a}: ${nombre}`, () => {
    const id = `hu${++N}`, reloj = crearReloj(), P = nuevaPartida(mod, { reloj, id });
    sinErrores(() => prepara(P, (a, args = {}) => P.ejecutar({ m: 'mod', a, args })));
    const antes = canon(P.estado), A = JSON.parse(antes);
    sinErrores(() => P.ejecutar({ m: 'mod', a: accion.a, args: accion.args || {} }));
    assert.notEqual(canon(P.estado), antes, 'la acción no ha cambiado nada'); assert.equal(revisar(P, mod), null);
    if (cambia) cambia(A.mod, P.estado.mod);
    const despues = canon(P.estado);
    P.ejecutar({ m: 'deshacer' }); assert.equal(canon(P.estado), antes, 'deshacer no vuelve al estado exacto');
    P.ejecutar({ m: 'mod', a: accion.a, args: accion.args || {} }); assert.equal(canon(P.estado), despues, 'rehacer a mano no da el mismo estado');
    P.guardarYa(); P.cancelarTimers(); P.plan.detener();
    const Q = nuevaPartida(mod, { reloj: crearReloj(reloj.ahora()), id }); assert.equal(canon(Q.estado), despues, 'tras reiniciar no se retoma el mismo estado'); Q.cancelarTimers(); Q.plan.detener();
  });
}
const nCajas = () => (EJEMPLOS.cajas.items || []).length;

caso('cajas', 'cambiar de caja cuando quedan dos', (P, h) => { h('elegir', { i: 0 }); for (let i = 1; i < nCajas() - 1; i++) { h('abrir', { i }); if (P.estado.mod.oferta !== null) h('noTrato'); } }, { a: 'cambiar' }, (a, b) => assert.notEqual(b.propia, a.propia));
caso('cifra', 'quitar una apuesta', (P, h) => { h('apuesta', { j: 0, v: 10 }); h('apuesta', { j: 1, v: 20 }); }, { a: 'quitarApuesta', args: { j: 0 } }, (a, b) => assert.ok(!('0' in b.apuestas)));
caso('cifra', 'revelar con apuestas', (P, h) => { h('apuesta', { j: 0, v: 10 }); }, { a: 'revelar' }, (a, b) => assert.equal(b.fase, 'revelado'));
caso('cifra', 'reiniciar la ronda', (P, h) => { h('apuesta', { j: 0, v: 10 }); h('revelar'); }, { a: 'reiniciar' }, (a, b) => assert.equal(b.fase, 'apostando'));
caso('conexiones', 'limpiar marcas', (P, h) => { h('marcar', { w: 0 }); h('marcar', { w: 5 }); }, { a: 'limpiar' }, (a, b) => assert.deepEqual(b.sel, []));
caso('conexiones', 'comprobar un grupo bueno', (P, h) => { const o = P.estado.mod.orden; for (let w = 0; w < 4; w++) h('marcar', { w }); void o; }, { a: 'comprobar' }, (a, b) => assert.equal(b.hechos.length, 1));
caso('duelo', 'elegir la pareja antes de empezar', () => {}, { a: 'pareja', args: { a: 2, b: 0 } }, (a, b) => assert.deepEqual(b.js, [2, 0]));
caso('escalera', 'revelar la elegida', (P, h) => { h('mostrar'); h('elegir', { k: 'a' }); }, { a: 'revelar' }, (a, b) => assert.ok(['acertada', 'fallada'].includes(b.fase)));
caso('escalera', 'subir tras acertar', (P, h) => { h('mostrar'); const q = EJEMPLOS.escalera.items[P.estado.mod.nivel]; h('elegir', { k: q.correcta }); h('revelar'); }, { a: 'subir' }, (a, b) => assert.equal(b.nivel, a.nivel + 1));
caso('escalera', 'plantarse tras acertar', (P, h) => { h('mostrar'); const q = EJEMPLOS.escalera.items[P.estado.mod.nivel]; h('elegir', { k: q.correcta }); h('revelar'); }, { a: 'plantarse' }, (a, b) => assert.ok(b.fin));
caso('escalera', 'deshacer el final', (P, h) => { h('mostrar'); const q = EJEMPLOS.escalera.items[P.estado.mod.nivel]; h('elegir', { k: q.correcta === 'a' ? 'b' : 'a' }); h('revelar'); }, { a: 'deshacerFin' }, (a, b) => assert.ok(!b.fin));
caso('escalera', 'devolver un comodín', (P, h) => { h('mostrar'); h('c50'); }, { a: 'devolverComodin', args: { k: 'c50' } }, (a, b) => assert.ok(!b.usados.includes('c50')));
caso('ordena', 'comprobar con todas colocadas', (P, h) => { for (const i of P.estado.mod.baraja[0]) h('colocar', { i }); }, { a: 'comprobar' }, (a, b) => assert.notEqual(b.fase, 'ordenando'));
// 3.17 (PL-018): lo escrito se sugiere y no puntúa hasta que el operador lo confirma
const primeraRara = () => String(EJEMPLOS.rara.items[0].respuestas || '').split(/\r?\n|;/)[0].replace(/[\s:=\-–]+\d+\s*$/, '');
caso('rara', 'el operador escribe una respuesta de la lista: queda como sugerencia, sin puntos', (P, h) => { h('empezar'); }, { a: 'texto', args: { texto: primeraRara() } }, (a, b) => { assert.ok(b.sugerida, 'hay sugerencia'); assert.equal(b.dichas.length, a.dichas.length, 'no se da por buena sola'); });
caso('rara', 'el operador confirma la sugerencia', (P, h) => { h('empezar'); h('texto', { texto: primeraRara() }); }, { a: 'confirmar' }, (a, b) => { assert.ok(!b.sugerida); assert.equal(b.dichas.length, a.dichas.length + 1); });
caso('rara', 'el operador descarta la sugerencia', (P, h) => { h('empezar'); h('texto', { texto: primeraRara() }); }, { a: 'descartar' }, (a, b) => { assert.ok(!b.sugerida); assert.equal(b.dichas.length, a.dichas.length); assert.equal(b.fallos.length, a.fallos.length + 1); });
