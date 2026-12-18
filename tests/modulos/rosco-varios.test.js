'use strict';
// 3.19 · Varios roscos a la vez (uno por concursante): cada uno con sus letras, sus aciertos y su tiempo; al fallar o
// pasar el turno pasa al siguiente con el tiempo que le quedaba; al acabarse el tiempo de uno, juega el otro.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');

test('rosco con dos concursantes: turnos, tiempos, reparto de filas y ganador', { timeout: 60e3 }, async () => {
  const S = await arrancar();
  try {
    await S.sembrar({ reglas: { rosco: { roscos: '2', pararCrono: true } } });
    // la columna «Rosco» reparte las filas: A y B para el 1, C y D para el 2, E para los dos
    const P = await S.get('/api/proyecto'), ep = P.episodios.find(e => e.id === 'ep_rosco');
    ep.contenido.items = [['A', '1'], ['B', '1'], ['C', '2'], ['D', '2'], ['E', '']].map(([l, k]) => ({ letra: l, tipo: 'empieza', definicion: 'Def ' + l, respuesta: 'Resp' + l, rosco: k }));
    ep.crono = { segundos: 20 };
    await S.post('/api/proyecto', P, 'PUT');
    await S.post('/api/directo/cargar', { episodio: 'ep_rosco' });
    const est = async () => (await S.get('/api/directo/estado'));
    const acc = a => S.post('/api/directo/accion', { m: 'mod', a });
    let e = await est(), m = (e.estado || e).mod;
    assert.ok(m.multi, 'hay dos roscos'); assert.equal(m.multi.r.length, 2);
    assert.deepEqual(m.multi.r[0].e, [0, 0, -1, -1, 0], 'el rosco 1 tiene A, B y E');
    assert.deepEqual(m.multi.r[1].e, [-1, -1, 0, 0, 0], 'el rosco 2 tiene C, D y E');
    await acc('empezar'); await acc('acierto'); // Ana acierta la A
    e = await est(); let E = e.estado || e; m = E.mod;
    assert.equal(m.multi.turno, 0); assert.equal(m.actual, 1); assert.equal(E.marcador.turno, 0, 'el turno del marcador es de Ana');
    await espera(1200);
    await acc('fallo'); // Ana falla la B: el turno pasa a Bea con sus 20 s
    e = await est(); E = e.estado || e; m = E.mod;
    assert.equal(m.multi.turno, 1, 'turno de Bea'); assert.equal(E.marcador.turno, 1, 'el marcador da el turno a Bea');
    assert.equal(m.actual, 2, 'Bea empieza por la C'); assert.equal(E.crono.restante, 20, 'Bea tiene su tiempo entero'); assert.equal(E.crono.corriendo, false);
    assert.ok(m.multi.r[0].t < 20 && m.multi.r[0].t > 17, 'a Ana se le guarda lo que le quedaba: ' + m.multi.r[0].t);
    assert.equal(m.multi.r[0].e[1], 2, 'la B de Ana queda fallada');
    await acc('empezar'); await acc('acierto'); await acc('acierto'); await acc('acierto'); // Bea: C, D y E → su rosco completo
    e = await est(); E = e.estado || e; m = E.mod;
    assert.equal(m.multi.r[1].terminado, true, 'el rosco de Bea está completo');
    assert.equal(m.multi.turno, 0, 'vuelve Ana'); assert.equal(m.actual, 4, 'a Ana le queda la E');
    assert.ok(Math.abs(E.crono.restante - m.multi.r[0].t) < 0.01 || E.crono.restante > 17, 'Ana recupera su tiempo');
    await acc('empezar'); await acc('acierto'); // Ana: E bien → todo terminado
    e = await est(); E = e.estado || e; m = E.mod;
    assert.equal(m.terminado, true, 'la partida acaba');
    assert.deepEqual(m.multi.ganadores, [1], 'gana Bea (3 aciertos frente a 2)');
    // las acciones de turno no están cuando ya ha terminado
    const r = await S.pedir('/api/directo/accion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ m: 'mod', a: 'rosco1' }) });
    assert.notEqual(r.status, 200, 'con la partida acabada no se cambia de rosco');
    // reiniciar vuelve a empezar los dos
    await acc('reiniciar'); e = await est(); m = (e.estado || e).mod;
    assert.equal(m.terminado, false); assert.equal(m.multi.turno, 0); assert.equal(m.multi.r[1].terminado, false);
  } finally { await S.parar(); S.borrar(); }
});

test('rosco con dos concursantes: al acabarse el tiempo de uno, juega el otro', { timeout: 60e3 }, async () => {
  const S = await arrancar();
  try {
    await S.sembrar({ reglas: { rosco: { roscos: '2' } } });
    const P = await S.get('/api/proyecto'), ep = P.episodios.find(e => e.id === 'ep_rosco'); ep.crono = { segundos: 2 };
    await S.post('/api/proyecto', P, 'PUT'); await S.post('/api/directo/cargar', { episodio: 'ep_rosco' });
    await S.post('/api/directo/accion', { m: 'mod', a: 'empezar' }); await espera(2600);
    let E = await S.get('/api/directo/estado'); E = E.estado || E; let m = E.mod;
    assert.equal(m.multi.r[0].terminado, true, 'Ana se ha quedado sin tiempo'); assert.equal(m.multi.r[0].t, 0);
    assert.equal(m.multi.turno, 1, 'juega Bea'); assert.equal(E.crono.restante, 2, 'con su tiempo'); assert.equal(m.terminado, false);
    await S.post('/api/directo/accion', { m: 'mod', a: 'empezar' }); await espera(2600);
    E = await S.get('/api/directo/estado'); E = E.estado || E; m = E.mod;
    assert.equal(m.terminado, true, 'sin tiempo los dos: se acaba'); assert.deepEqual(m.multi.ganadores, [0, 1], 'empate a cero');
  } finally { await S.parar(); S.borrar(); }
});

test('rosco de siempre (uno): no cambia', { timeout: 60e3 }, async () => {
  const S = await arrancar();
  try {
    await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_rosco' });
    let E = await S.get('/api/directo/estado'); E = E.estado || E;
    assert.equal(E.mod.multi, undefined); assert.ok(E.mod.e.every(v => v === 0));
    await S.post('/api/directo/accion', { m: 'mod', a: 'acierto' }); E = await S.get('/api/directo/estado'); E = E.estado || E;
    assert.equal(E.mod.e[0], 1); assert.equal(E.mod.actual, 1);
  } finally { await S.parar(); S.borrar(); }
});
