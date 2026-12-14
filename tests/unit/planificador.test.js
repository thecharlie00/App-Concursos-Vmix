// node --test: planificador del servidor con un reloj simulado (sin esperas reales)
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { crearPlanificador } = require('../../server/planificador');

/** Reloj falso: los temporizadores solo avanzan cuando la prueba mueve el tiempo. `retraso` simula un sistema lento. */
function relojFalso(inicio = 1000) {
  let t = inicio, sec = 0; const pend = [];
  return {
    ahora: () => t,
    fijar: (fn, ms) => { const x = { fn, en: t + Math.max(0, ms), n: sec++ }; pend.push(x); return x; },
    quitar: x => { const i = pend.indexOf(x); if (i >= 0) pend.splice(i, 1); },
    /** Avanza hasta `hasta` disparando temporizadores; cada uno despierta `retraso` ms tarde de lo pedido. */
    avanzar(hasta, retraso = 0) {
      for (;;) {
        pend.sort((a, b) => a.en - b.en || a.n - b.n); const x = pend[0];
        if (!x || x.en + retraso > hasta) break;
        pend.shift(); t = Math.max(t, x.en + retraso); x.fn();
      }
      t = Math.max(t, hasta);
    },
    pendientes: () => pend.length
  };
}

test('dispara cada tarea a su hora absoluta y en orden', () => {
  const R = relojFalso(), P = crearPlanificador(R), salidas = [];
  P.en(1500, r => salidas.push(['b', R.ahora(), r])); P.en(1200, r => salidas.push(['a', R.ahora(), r])); P.en(1500, () => salidas.push(['c', R.ahora()]));
  R.avanzar(1199); assert.deepEqual(salidas, []);
  R.avanzar(2000);
  assert.deepEqual(salidas.map(s => s[0]), ['a', 'b', 'c']);
  assert.deepEqual(salidas.map(s => s[1]), [1200, 1500, 1500], 'sin retraso: en su milisegundo');
});

test('corrige la deriva: aunque cada temporizador despierte tarde, la tarea sale casi a su hora', () => {
  const R = relojFalso(0), P = crearPlanificador(Object.assign({}, R, { margenMs: 25, vueltaMaxMs: 200 })); let cuando = null;
  P.en(1500, () => { cuando = R.ahora(); });
  R.avanzar(3000, 8); // cada temporizador llega 8 ms tarde
  assert.ok(cuando >= 1500 && cuando <= 1508, `salió en ${cuando}`);
  // un setTimeout único de 1500 ms habría llegado igual de tarde, pero aquí no se acumulan retrasos en cadena
});

test('con margen: lejos despierta antes y recalcula (nunca un temporizador largo)', () => {
  const R = relojFalso(0), esperas = [], P = crearPlanificador({ ahora: R.ahora, fijar: (fn, ms) => { esperas.push(ms); return R.fijar(fn, ms); }, quitar: R.quitar, margenMs: 25, vueltaMaxMs: 1000 });
  P.en(5000, () => { });
  R.avanzar(6000);
  assert.ok(esperas.every(ms => ms <= 1000), 'ninguna espera de más de 1 s'); assert.ok(esperas.length >= 5);
});

test('lo que ya pasó sale en la siguiente vuelta, con su retraso', () => {
  const R = relojFalso(5000), P = crearPlanificador(R); let retraso = null;
  P.en(4900, r => { retraso = r; }); R.avanzar(5000);
  assert.equal(retraso, 100);
});

test('cancelar por grupo quita solo ese grupo', () => {
  const R = relojFalso(0), P = crearPlanificador(R), hechas = [];
  P.en(100, () => hechas.push('t1'), 'transicion'); P.en(200, () => hechas.push('otra'), 'crono'); P.en(300, () => hechas.push('t2'), 'transicion');
  assert.equal(P.pendientes('transicion'), 2); assert.equal(P.cancelar('transicion'), 2);
  R.avanzar(1000); assert.deepEqual(hechas, ['otra']); assert.equal(P.pendientes(), 0);
});

test('una tarea que falla no para a las demás', () => {
  const R = relojFalso(0), P = crearPlanificador(R), hechas = []; const err = console.error; console.error = () => { };
  P.en(10, () => { throw new Error('rota'); }); P.en(10, () => hechas.push('ok'));
  R.avanzar(100); console.error = err;
  assert.deepEqual(hechas, ['ok']);
});
