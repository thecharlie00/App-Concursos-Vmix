'use strict';
// Fase 2.3 · Matriz de las acciones del motor (estado general: marcador, crono, pulsador, votación, rótulos…):
// caso feliz, deshacer exacto, retomar tras reiniciar y entrada inválida. Las transiciones tienen su propia batería
// (tests/unit/transiciones.test.js, tests/modulos/transicion314.test.js, tests/integracion/reinicio315.test.js).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { nuevaPartida, revisar, diff } = require('../utilidades/fuzz');
const { crearReloj } = require('../utilidades/reloj');

let N = 0;
const canon = e => { const o = JSON.parse(JSON.stringify(e)); if (o.crono && o.crono.corriendo) delete o.crono.restante; return JSON.stringify(o); };
const CASOS = [
  ['animar', [], { m: 'animar', v: false }], ['presentar', [], { m: 'presentar' }], ['escena', [], { m: 'escena', v: 'portada' }],
  ['diseno', [], { m: 'diseno', v: 'dividido' }], ['guias', [], { m: 'guias', v: true }], ['ensayo', [], { m: 'ensayo', v: true }],
  ['marcador', [{ m: 'marcador', v: true }], { m: 'marcador', v: false }], ['turno', [], { m: 'turno', j: 1 }],
  ['puntos', [], { m: 'puntos', j: 0, delta: 25 }], ['setPuntos', [], { m: 'setPuntos', j: 2, v: 40 }],
  ['crono iniciar', [], { m: 'crono', a: 'iniciar' }], ['crono pausar', [{ m: 'crono', a: 'iniciar' }, { _avanza: 4000 }], { m: 'crono', a: 'pausar' }],
  ['crono reiniciar', [{ m: 'crono', a: 'restar', segundos: 10 }], { m: 'crono', a: 'reiniciar', segundos: 45 }], ['crono visible', [], { m: 'crono', a: 'visible', v: true }],
  ['crono restar', [], { m: 'crono', a: 'restar', segundos: 5 }],
  ['pulsador armar', [], { m: 'pulsador', a: 'armar' }], ['pulsador desarmar', [{ m: 'pulsador', a: 'armar' }], { m: 'pulsador', a: 'desarmar' }],
  ['pulsador pulsar', [{ m: 'pulsador', a: 'armar' }], { m: 'pulsador', a: 'pulsar', j: 1 }], ['pulsador reiniciar', [{ m: 'pulsador', a: 'armar' }, { m: 'pulsador', a: 'pulsar', j: 1 }, { _avanza: 200 }], { m: 'pulsador', a: 'reiniciar' }],
  ['pulsador rearmarSin', [{ m: 'pulsador', a: 'armar' }, { m: 'pulsador', a: 'pulsar', j: 1 }, { _avanza: 200 }], { m: 'pulsador', a: 'rearmarSin' }],
  ['apuesta', [], { m: 'apuesta', j: 0, v: 50 }], ['resolverApuesta', [{ m: 'apuesta', j: 0, v: 50 }], { m: 'resolverApuesta', j: 0, ok: true }],
  ['comodin', [], { m: 'comodin', j: 0, nombre: '50' }],
  ['votacion abrir', [], { m: 'votacion', a: 'abrir', pregunta: '¿Sí o no?', opciones: ['Sí', 'No'] }],
  ['votacion cerrar', [{ m: 'votacion', a: 'abrir', pregunta: 'x', opciones: ['A', 'B'] }], { m: 'votacion', a: 'cerrar' }],
  ['votacion mostrar', [{ m: 'votacion', a: 'abrir', pregunta: 'x', opciones: ['A', 'B'] }], { m: 'votacion', a: 'mostrar', v: false }],
  ['votacion borrar', [{ m: 'votacion', a: 'abrir', pregunta: 'x', opciones: ['A', 'B'] }], { m: 'votacion', a: 'borrar' }],
  ['chatRanking', [], { m: 'chatRanking', top: [{ n: 'Ana', p: 10 }], v: true }], ['alerta', [], { m: 'alerta', tipo: 'sub', quien: 'Ana', texto: 'hola' }],
  ['cuadro', [], { m: 'cuadro', v: true }], ['podio', [], { m: 'podio', v: true }], ['clasificacion', [], { m: 'clasificacion', v: true }],
  ['pieza', [], { m: 'pieza', id: 'logo', v: false }], ['reiniciar', [{ m: 'puntos', j: 0, delta: 10 }], { m: 'reiniciar' }]
];

for (const [nombre, prep, accion] of CASOS) {
  test(`motor · ${nombre}`, () => {
    const reloj = crearReloj(), id = `mm${++N}`, P = nuevaPartida('preguntas', { reloj, id }); let ev = []; P.alEmitir = (e, x) => { ev = ev.concat(x || []); };
    const errs = [], o = console.error; console.error = (...a) => errs.push(a.join(' '));
    try {
      for (const p of prep) { if (p._avanza) reloj.avanzar(p._avanza); else P.ejecutar(p); }
      const antes = canon(P.estado), h0 = P.historial.length; ev = [];
      P.ejecutar(accion);
      assert.deepEqual(errs.filter(x => /descartada/.test(x)), [], 'error al ejecutar');
      const cambio = canon(P.estado) !== antes; assert.ok(cambio || ev.length, 'no cambia nada ni emite nada');
      assert.equal(revisar(P, 'preguntas'), null);
      // Las alertas del chat (subs, bits…) no entran en el historial a propósito: deshacer no es para ellas
      if (cambio && P.historial.length > h0) {
        const despues = canon(P.estado);
        P.ejecutar({ m: 'deshacer' }); assert.equal(canon(P.estado), antes, 'deshacer no vuelve al estado exacto: ' + diff(antes, canon(P.estado)));
        P.ejecutar(accion); assert.equal(canon(P.estado), despues, 'repetir la acción no da el mismo estado');
        if (!P.estado.crono.corriendo) { P.guardarYa(); P.cancelarTimers(); P.plan.detener(); const Q = nuevaPartida('preguntas', { reloj: crearReloj(reloj.ahora()), id }); assert.equal(canon(Q.estado), despues, 'tras reiniciar: ' + diff(despues, canon(Q.estado))); Q.cancelarTimers(); Q.plan.detener(); }
      }
      // Entrada inválida: la misma acción con datos basura no lanza ni rompe invariantes
      const R = nuevaPartida('preguntas', { reloj: crearReloj(), id: `mm${++N}` });
      for (const basura of [{ j: 'x' }, { j: -3 }, { v: {} }, { a: 'nada' }, { segundos: 'x' }, { id: '' }]) { R.ejecutar(Object.assign({}, accion, basura)); }
      assert.deepEqual(errs.filter(x => /descartada/.test(x)), [], 'error con entrada inválida');
    } finally { console.error = o; try { P.cancelarTimers(); P.plan.detener(); } catch (e) { } }
  });
}
