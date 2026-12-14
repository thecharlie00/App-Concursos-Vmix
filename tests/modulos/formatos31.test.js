// 3.1: los cuatro concursos nuevos (pistas, cifra, verdadero o falso, parejas) y el rosco con el abecedario completo
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const { MODULOS, EJEMPLOS } = require('../../server/modulos');
const { Almacen } = require('../../server/almacen'); const { Partida } = require('../../server/motor');
const ctx = (mod, items, reglas = {}) => { const r = {}; MODULOS[mod].reglas.forEach(x => r[x.k] = x.def); return { contenido: { items }, reglas: Object.assign(r, reglas) }; };
const run = (mod, c, pasos) => { let st = MODULOS[mod].init(c.contenido, c.reglas), evs = []; for (const [a, args] of pasos) { const r = MODULOS[mod].aplicar(st, a, args || {}, c); st = r.estado; evs = evs.concat(r.eventos); } return { st, evs }; };

// Rosco: el ejemplo tiene las 27 letras en orden, con la Ñ entre la N y la O
assert.strictEqual(EJEMPLOS.rosco.items.map(i => i.letra).join(''), 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ');

// ¿Quién soy?: cada pista resta puntos; el acierto suma al turno
{ const c = ctx('pistas', EJEMPLOS.pistas.items, { puntosInicio: 50, restaPista: 10 });
  const { st, evs } = run('pistas', c, [['pista'], ['pista'], ['acierto'], ['pista']]);
  assert.strictEqual(st.vistas, 3); assert.strictEqual(st.fase, 'acertado');
  assert.deepStrictEqual(evs.find(e => e.tipo === '_puntosTurno'), { tipo: '_puntosTurno', delta: 30 });
  assert.strictEqual(evs.filter(e => e.tipo === 'pista').length, 2, 'tras acertar ya no salen pistas'); }

// Acierta la cifra: sin pasarse gana el más cercano por debajo; el que clava suma el extra
{ const c = ctx('cifra', [{ texto: 'x', valor: 100 }], { modo: 'sinPasarse', puntos: 100, exacto: 50 });
  let r = run('cifra', c, [['apuesta', { j: 0, v: '90' }], ['apuesta', { j: 1, v: '120' }], ['apuesta', { j: 2, v: '95,5' }], ['revelar']]);
  assert.deepStrictEqual(r.st.ganadores, [2]); assert.ok(r.evs.some(e => e.tipo === '_puntos' && e.j === 2 && e.delta === 100));
  r = run('cifra', c, [['apuesta', { j: 0, v: 130 }], ['apuesta', { j: 1, v: 120 }], ['revelar']]);
  assert.deepStrictEqual(r.st.ganadores, []); assert.ok(r.evs.some(e => e.tipo === 'nadie'), 'todos se pasan: nadie gana');
  r = run('cifra', c, [['apuesta', { j: 0, v: 100 }], ['revelar']]);
  assert.ok(r.evs.some(e => e.tipo === '_puntos' && e.delta === 150) && r.evs.some(e => e.tipo === 'exacto'));
  const c2 = ctx('cifra', [{ texto: 'x', valor: 100 }], { modo: 'cercano' });
  r = run('cifra', c2, [['apuesta', { j: 0, v: 90 }], ['apuesta', { j: 1, v: 105 }], ['revelar']]); assert.deepStrictEqual(r.st.ganadores, [1]);
  r = run('cifra', c, [['apuesta', { j: 0, v: 'abc' }], ['apuesta', { j: 99, v: 5 }]]); assert.deepStrictEqual(r.st.apuestas, {}, 'cifras o jugadores no válidos no cuentan'); }

// Verdadero o falso: avanza solo, cuenta aciertos, el pase vuelve al final y termina
{ const items = [{ afirmacion: '1', correcta: 'v' }, { afirmacion: '2', correcta: 'f' }, { afirmacion: '3', correcta: 'v' }], c = ctx('vf', items, { puntos: 10 });
  const { st, evs } = run('vf', c, [['verdadero'], ['pasar'], ['falso'], ['falso']]);
  assert.deepStrictEqual(st.res, [1, 1, 2]); assert.ok(st.fin); assert.strictEqual(evs.filter(e => e.tipo === '_puntosTurno').length, 2);
  assert.ok(evs.some(e => e.tipo === 'pasa' && e.i === 1)); assert.ok(evs.some(e => e.tipo === 'fin')); }

// Parejas: dos cartas del mismo elemento hacen pareja; si no, se quedan abiertas hasta tapar
{ const items = EJEMPLOS.parejas.items, c = ctx('parejas', items, { puntos: 10, pasarTurno: true });
  let st = MODULOS.parejas.init(c.contenido, c.reglas); assert.strictEqual(st.orden.length, 12);
  const pos = k => st.orden.indexOf(k);
  let r = MODULOS.parejas.aplicar(st, 'voltear', { i: pos(0) }, c); r = MODULOS.parejas.aplicar(r.estado, 'voltear', { i: pos(1) }, c);
  assert.deepStrictEqual(r.estado.hechas, [0]); assert.ok(r.eventos.some(e => e.tipo === 'pareja')); assert.ok(r.eventos.some(e => e.tipo === '_puntosTurno'));
  r = MODULOS.parejas.aplicar(r.estado, 'voltear', { i: pos(2) }, c); r = MODULOS.parejas.aplicar(r.estado, 'voltear', { i: pos(4) }, c);
  assert.strictEqual(r.estado.abiertas.length, 2); assert.ok(r.eventos.some(e => e.tipo === 'noPareja')); assert.ok(r.eventos.some(e => e.tipo === '_siguienteTurno'));
  st = r.estado; for (let k = 2; k < 12; k += 2) { r = MODULOS.parejas.aplicar(st, 'voltear', { i: st.orden.indexOf(k) }, c); r = MODULOS.parejas.aplicar(r.estado, 'voltear', { i: r.estado.orden.indexOf(k + 1) }, c); st = r.estado; }
  assert.ok(st.fin); assert.strictEqual(st.hechas.length, 6); }

// Con el motor: «cifra» da los puntos al ganador y «parejas» pasa el turno al fallar
{ const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f31-')); const al = new Almacen(dir); al.abrir(al.crear('F31'));
  const mk = (mod, items, reglas) => new Partida({ almacen: al, episodio: { id: 'e' + mod, nombre: 'e', plantillaId: 'p', contenido: { items }, jugadores: [{ nombre: 'A' }, { nombre: 'B' }], rotulos: {}, crono: { segundos: 5 } }, plantilla: { id: 'p', nombre: 'p', modulo: mod, reglas, escena: {}, sonidos: {}, vmix: [] }, alEmitir: () => {} });
  const P1 = mk('cifra', [{ texto: 'x', valor: 50 }], { puntos: 100 });
  P1.ejecutar({ m: 'mod', a: 'apuesta', args: { j: 1, v: 49 } }); P1.ejecutar({ m: 'mod', a: 'apuesta', args: { j: 0, v: 10 } }); P1.ejecutar({ m: 'mod', a: 'revelar' });
  assert.deepStrictEqual(P1.estado.marcador.puntos, [0, 100]); P1.cancelarTimers();
  const P2 = mk('parejas', EJEMPLOS.parejas.items, { pasarTurno: true }), o = P2.estado.mod.orden;
  P2.ejecutar({ m: 'mod', a: 'voltear', args: { i: o.indexOf(0) } }); P2.ejecutar({ m: 'mod', a: 'voltear', args: { i: o.indexOf(2) } });
  assert.strictEqual(P2.estado.marcador.turno, 1, 'al fallar pasa el turno'); P2.cancelarTimers(); }

console.log('OK: 3.1 (rosco de 27 letras, ¿Quién soy?, Acierta la cifra, Verdadero o falso y Parejas)');
process.exit(0);
