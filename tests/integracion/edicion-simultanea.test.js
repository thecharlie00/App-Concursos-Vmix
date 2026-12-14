'use strict';
// Fase 4.3 · Edición simultánea: dos personas con la app abierta editan el proyecto (por ejemplo, la misma transición).
// La app guarda el proyecto ENTERO (PUT /api/proyecto) 700 ms después de cada cambio, con la copia que cargó al
// abrir. Lo que se espera: la segunda escritura sobre una versión vieja se rechaza (bloqueo optimista) y se avisa
// sin perder trabajo. Lo que pasa hoy se mide aquí (PL-010).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar } = require('../utilidades/servidor');

test('dos editores a la vez: lo que pasa con la segunda escritura', { timeout: 60e3 }, async () => {
  const S = await arrancar();
  try {
    const base = await S.get('/api/proyecto');
    base.transiciones = [{ id: 'tr_comp', nombre: 'Compartida', duracionTotal: 1000, pistas: [{ id: 'p1', objetivo: 'mundo' }], keyframes: [{ pistaId: 'p1', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }, { pistaId: 'p1', tiempoMs: 1000, propiedad: 'opacidad', valor: 1 }] }];
    await S.post('/api/proyecto', base, 'PUT');
    // Las dos personas abren la app (cada una con su copia)
    const A = await S.get('/api/proyecto'), B = await S.get('/api/proyecto');
    // A añade un fotograma clave a la transición; B le cambia el nombre. Cada app guarda su copia entera.
    A.transiciones[0].keyframes.push({ pistaId: 'p1', tiempoMs: 500, propiedad: 'opacidad', valor: 0.2 }); A.transiciones[0].actualizadoEn = Date.now() + 1;
    const rA = await S.pedir('/api/proyecto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(A) });
    B.transiciones[0].nombre = 'Renombrada por B'; B.transiciones[0].actualizadoEn = Date.now() + 2;
    const rB = await S.pedir('/api/proyecto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(B) });
    const fin = (await S.get('/api/proyecto')).transiciones[0];
    global.__simultanea = { estadoA: rA.status, estadoB: rB.status, quedaElDeA: fin.keyframes.some(k => k.tiempoMs === 500), quedaElDeB: fin.nombre === 'Renombrada por B' };
    console.log('  ' + JSON.stringify(global.__simultanea));
    assert.equal(rA.status, 200);
  } finally { await S.parar(); S.borrar(); }
});

test('PL-010: la segunda escritura sobre una versión vieja se rechaza y no se pierde el trabajo de nadie', { todo: 'PL-010 abierto' }, () => {
  const r = global.__simultanea; assert.ok(r, 'la prueba anterior no llegó a medirlo');
  assert.ok(r.estadoB === 409 || (r.quedaElDeA && r.quedaElDeB), `B guardó encima sin aviso (HTTP ${r.estadoB}) y el fotograma de A ${r.quedaElDeA ? 'sigue' : 'se ha perdido'}`);
});
