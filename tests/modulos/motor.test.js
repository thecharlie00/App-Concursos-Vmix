const assert = require('assert'); const os = require('os'); const path = require('path'); const fs = require('fs');
const { Almacen } = require('../../server/almacen'); const { Partida } = require('../../server/motor');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'est-')); const al = new Almacen(dir); const id = al.crear('Prueba'); const p = al.abrir(id);
const mk = (modulo, items, reglas = {}) => { const pl = { id: 'p' + modulo, nombre: modulo, modulo, reglas, escena: {}, sonidos: {}, vmix: [] }; const ep = { id: 'e' + modulo, nombre: 'ep', plantillaId: pl.id, contenido: { items }, jugadores: [{ nombre: 'Ana' }, { nombre: 'Luis' }], rotulos: {}, crono: { segundos: 30 } }; p.plantillas.push(pl); p.episodios.push(ep); return { pl, ep }; };
let out = [];
const run = (pl, ep) => new Partida({ almacen: al, episodio: ep, plantilla: pl, alEmitir: (s, e) => out.push(e) });
// paneles
let { pl, ep } = mk('paneles', [{ titulo: 'a' }, { titulo: 'b' }, { titulo: 'c' }]);
let P = run(pl, ep);
P.ejecutar({ m: 'mod', a: 'iluminar', args: { i: 1 } }); assert.deepStrictEqual(P.estado.mod.e, [0, 1, 0]);
P.ejecutar({ m: 'mod', a: 'iluminar', args: { i: 2 } }); assert.deepStrictEqual(P.estado.mod.e, [0, 0, 1]);
P.ejecutar({ m: 'mod', a: 'revelar', args: { i: 2 } }); assert.deepStrictEqual(P.estado.mod.e, [0, 0, 2]);
P.ejecutar({ m: 'deshacer' }); assert.deepStrictEqual(P.estado.mod.e, [0, 0, 1]);
P.ejecutar({ m: 'mod', a: 'revelarTodas' }); assert.deepStrictEqual(P.estado.mod.e, [2, 2, 2]);
P.ejecutar({ m: 'mod', a: 'ordenar' }); assert.strictEqual(P.estado.mod.o, true);
assert.notDeepStrictEqual(P.estado.mod.perm, [0, 1, 2]);
// recuperación tras cierre
const P2 = run(pl, ep); assert.ok(P2.recuperada); assert.strictEqual(P2.estado.mod.o, true);
// preguntas + puntos
({ pl, ep } = mk('preguntas', [{ pregunta: '¿?', a: 'x', b: 'y', c: 'z', d: 'w', correcta: 'c' }], { puntos: 100 }));
P = run(pl, ep);
P.ejecutar({ m: 'mod', a: 'mostrarPregunta' }); P.ejecutar({ m: 'mod', a: 'mostrarOpciones' });
P.ejecutar({ m: 'mod', a: 'cincuenta' }); assert.strictEqual(P.estado.mod.quitadas.length, 2); assert.ok(!P.estado.mod.quitadas.includes('c'));
P.ejecutar({ m: 'mod', a: 'elegir', args: { k: 'c' } }); P.ejecutar({ m: 'mod', a: 'revelar' });
assert.deepStrictEqual(P.estado.marcador.puntos, [100, 0]);
// letras
({ pl, ep } = mk('letras', [{ frase: 'Árbol caído', pista: '', categoria: '' }], { puntosLetra: 10 }));
P = run(pl, ep); out = [];
P.ejecutar({ m: 'mod', a: 'letra', args: { l: 'a' } }); assert.deepStrictEqual(out.at(-1)[0], { tipo: 'acierto', l: 'A', n: 2 });
P.ejecutar({ m: 'mod', a: 'letra', args: { l: 'z' } }); assert.strictEqual(out.at(-1)[0].tipo, 'fallo');
for (const l of 'RBOLCID') P.ejecutar({ m: 'mod', a: 'letra', args: { l } });
assert.strictEqual(P.estado.mod.resuelto, true); assert.strictEqual(P.estado.marcador.puntos[0], 100);
// ruleta (giro corto)
// tablero
({ pl, ep } = mk('tablero', [{ categoria: 'A', valor: 100 }, { categoria: 'A', valor: 200 }, { categoria: 'B', valor: 100 }], { restarFallo: true }));
P = run(pl, ep);
P.ejecutar({ m: 'mod', a: 'abrir', args: { i: 1 } }); assert.strictEqual(P.estado.mod.fase, 'pregunta');
P.ejecutar({ m: 'mod', a: 'fallo' }); assert.deepStrictEqual(P.estado.marcador.puntos, [-200, 0]);
P.ejecutar({ m: 'turno', j: 1 }); P.ejecutar({ m: 'mod', a: 'acierto' }); assert.deepStrictEqual(P.estado.marcador.puntos, [-200, 200]);
P.ejecutar({ m: 'mod', a: 'cerrar' }); assert.deepStrictEqual(P.estado.mod.usadas, [1]);
P.ejecutar({ m: 'mod', a: 'abrir', args: { i: 1 } }); assert.strictEqual(P.estado.mod.fase, 'tablero');
// más o menos
({ pl, ep } = mk('masomenos', [{ valor: 10 }, { valor: 20 }, { valor: 5 }, { valor: 5 }], { puntos: 50 }));
P = run(pl, ep);
P.ejecutar({ m: 'mod', a: 'mas' }); P.ejecutar({ m: 'mod', a: 'revelar' }); assert.strictEqual(P.estado.mod.ok, true); assert.strictEqual(P.estado.mod.racha, 1);
P.ejecutar({ m: 'mod', a: 'siguiente' }); P.ejecutar({ m: 'mod', a: 'mas' }); P.ejecutar({ m: 'mod', a: 'revelar' }); assert.strictEqual(P.estado.mod.ok, false); assert.strictEqual(P.estado.mod.racha, 0);
P.ejecutar({ m: 'mod', a: 'siguiente' }); P.ejecutar({ m: 'mod', a: 'menos' }); P.ejecutar({ m: 'mod', a: 'revelar' }); assert.strictEqual(P.estado.mod.ok, true);
assert.deepStrictEqual(P.estado.marcador.puntos, [100, 0]); assert.strictEqual(P.estado.mod.mejor, 1);
// foto que se revela
({ pl, ep } = mk('revelado', [{ respuesta: 'x' }, { respuesta: 'y' }], { modo: 'casillas', filas: 2, columnas: 2, puntosInicio: 100, restaPaso: 20 }));
P = run(pl, ep);
for (let k = 0; k < 6; k++) P.ejecutar({ m: 'mod', a: 'descubrir' }); assert.strictEqual(P.estado.mod.paso, 4);
P.ejecutar({ m: 'deshacer' }); P.ejecutar({ m: 'deshacer' }); P.ejecutar({ m: 'mod', a: 'resolver' });
assert.deepStrictEqual(P.estado.marcador.puntos, [60, 0]);
// respuestas ocultas
({ pl, ep } = mk('respuestas', [{ pregunta: '¿?', respuestas: 'Paella 32\nTortilla: 20\nSin puntos' }], { sumar: 'turno', maxFallos: 3 }));
P = run(pl, ep);
P.ejecutar({ m: 'mod', a: 'revelar', args: { i: 1 } }); P.ejecutar({ m: 'mod', a: 'revelar', args: { i: 1 } }); assert.deepStrictEqual(P.estado.marcador.puntos, [20, 0]);
for (let k = 0; k < 5; k++) P.ejecutar({ m: 'mod', a: 'fallo' }); assert.strictEqual(P.estado.mod.fallos, 3);
P.ejecutar({ m: 'mod', a: 'revelarTodas' }); assert.deepStrictEqual(P.estado.mod.reveladas, [1, 0, 2]); assert.deepStrictEqual(P.estado.marcador.puntos, [20, 0]);
assert.deepStrictEqual(require('../../server/modulos').MODULOS.respuestas.lista({ respuestas: 'Paella 32\nTortilla: 20\nSin puntos' }).map(x => x.puntos), [32, 20, 0]);
// rosco
({ pl, ep } = mk('rosco', [{ letra: 'A' }, { letra: 'B' }, { letra: 'C' }], { pararCrono: true, puntos: 10 }));
P = run(pl, ep);
P.ejecutar({ m: 'mod', a: 'empezar' }); assert.strictEqual(P.estado.crono.corriendo, true);
P.ejecutar({ m: 'mod', a: 'acierto' }); assert.strictEqual(P.estado.mod.actual, 1); assert.strictEqual(P.estado.crono.corriendo, true);
P.ejecutar({ m: 'mod', a: 'pasa' }); assert.strictEqual(P.estado.crono.corriendo, false); assert.strictEqual(P.estado.mod.actual, 2);
P.ejecutar({ m: 'mod', a: 'fallo' }); assert.strictEqual(P.estado.mod.actual, 1); assert.strictEqual(P.estado.mod.vuelta, 2);
P.ejecutar({ m: 'mod', a: 'acierto' }); assert.strictEqual(P.estado.mod.terminado, true); assert.deepStrictEqual(P.estado.mod.e, [1, 1, 2]);
assert.deepStrictEqual(P.estado.marcador.puntos, [20, 0]); P.cancelarTimers();
({ pl, ep } = mk('ruleta', [{ texto: 'a', valor: '100' }, { texto: 'b', valor: '200' }, { texto: 'c', valor: '300' }, { texto: 'd', valor: '400' }], { duracion: 2, vueltas: 2, sumarPuntos: true }));
P = run(pl, ep); out = [];
P.ejecutar({ m: 'mod', a: 'girarA', args: { i: 2 } }); assert.ok(P.estado.mod.giro);
const g = P.estado.mod.giro, ang = ((g.hasta % 360) + 360) % 360, seg = 90, under = ((360 - ang) % 360);
assert.ok(under >= 2 * seg && under < 3 * seg, 'el puntero cae en el gajo 2: ' + under);
setTimeout(() => {
  assert.strictEqual(P.estado.mod.resultado, 2); assert.strictEqual(P.estado.marcador.puntos[0], 300);
  // crono
  P.ejecutar({ m: 'crono', a: 'reiniciar', segundos: 1 }); P.ejecutar({ m: 'crono', a: 'iniciar' });
  setTimeout(() => { assert.strictEqual(P.estado.crono.corriendo, false); assert.ok(out.flat().some(e => e.tipo === 'tiempoFin')); console.log('OK: todas las pruebas del motor pasan'); process.exit(0); }, 1300);
}, 2200);
