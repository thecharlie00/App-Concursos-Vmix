// Pulsadores, votación, apuestas, comodines y desempate
const assert = require('assert'); const os = require('os'); const path = require('path'); const fs = require('fs');
const { Almacen } = require('../../server/almacen'); const { Partida } = require('../../server/motor');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'est-')); const al = new Almacen(dir); al.abrir(al.crear('Prueba'));
const espera = ms => new Promise(r => setTimeout(r, ms));
const jug = [{ nombre: 'Ana', color: '#f00', camara: 'Cam 1' }, { nombre: 'Luis' }, { nombre: 'Eva' }];
const preguntas = [{ pregunta: '¿?', a: 'uno', b: 'dos', c: 'tres', d: 'cuatro', correcta: 'b' }];
const nueva = (extra = {}) => { const pl = Object.assign({ id: 'pq', nombre: 'q', modulo: 'preguntas', reglas: {}, escena: { comodines: '50:50, Público' }, sonidos: {}, vmix: [] }, extra.pl);
  const ep = { id: 'e' + Math.random(), nombre: 'ep', plantillaId: 'pq', contenido: { items: preguntas }, jugadores: jug, rotulos: {}, crono: { segundos: 30 } };
  const ev = []; const P = new Partida({ almacen: al, episodio: ep, plantilla: pl, alEmitir: (s, e) => ev.push(...e), jugadores: extra.jugadores, puntosIniciales: extra.puntos }); P.ev = ev; return P; };
(async () => {
  // Pulsadores: gana la hora más temprana dentro de la ventana, aunque su mensaje llegue después
  let P = nueva(); const ahora = Date.now();
  P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 0, t: ahora }); assert.strictEqual(P.estado.pulsador.ganador, -1, 'sin armar no cuenta');
  P.ejecutar({ m: 'pulsador', a: 'armar' });
  P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 1, t: ahora + 40 });
  P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 2, t: ahora + 10 });
  await espera(250);
  assert.strictEqual(P.estado.pulsador.ganador, 2); assert.deepStrictEqual(P.estado.pulsador.orden.map(x => x.j), [2, 1]); assert.strictEqual(P.estado.pulsador.orden[1].ms, 30);
  assert.strictEqual(P.estado.pulsador.armado, false); assert.strictEqual(P.estado.marcador.turno, 2); assert.ok(P.ev.some(e => e.tipo === 'pulsado' && e.j === 2));
  // Rearmar sin quien falló: Eva queda fuera
  P.ejecutar({ m: 'pulsador', a: 'rearmarSin' }); assert.deepStrictEqual(P.estado.pulsador.excluidos, [2]);
  P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 2, t: Date.now() }); await espera(200); assert.strictEqual(P.estado.pulsador.ganador, -1);
  P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 0, t: Date.now() }); await espera(200); assert.strictEqual(P.estado.pulsador.ganador, 0);
  // Hora absurda del móvil: se usa la del servidor
  P.ejecutar({ m: 'pulsador', a: 'armar' }); P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 1, t: 5 }); await espera(200); assert.strictEqual(P.estado.pulsador.ganador, 1);
  // Deshacer vuelve atrás la pulsación
  P.ejecutar({ m: 'deshacer' }); assert.strictEqual(P.estado.pulsador.ganador, -1);
  // Apuestas
  P = nueva();
  P.ejecutar({ m: 'apuesta', j: 0, v: 50 }); P.ejecutar({ m: 'resolverApuesta', j: 0, ok: true }); assert.strictEqual(P.estado.marcador.puntos[0], 50); assert.strictEqual(P.estado.marcador.apuestas[0], null);
  P.ejecutar({ m: 'apuesta', j: 1, v: 30 }); P.ejecutar({ m: 'resolverApuesta', j: 1, ok: false }); assert.strictEqual(P.estado.marcador.puntos[1], -30);
  // Comodines: 50:50 quita dos opciones malas; público abre la votación con las que quedan
  P.ejecutar({ m: 'mod', a: 'mostrarPregunta' }); P.ejecutar({ m: 'mod', a: 'mostrarOpciones' });
  P.ejecutar({ m: 'comodin', j: 0, nombre: '50:50' }); assert.strictEqual(P.estado.mod.quitadas.length, 2); assert.ok(!P.estado.mod.quitadas.includes('b'));
  P.ejecutar({ m: 'comodin', j: 0, nombre: '50:50' }); assert.strictEqual(P.estado.marcador.comodines[0].length, 1, 'no se gasta dos veces');
  P.ejecutar({ m: 'comodin', j: 0, nombre: 'Público' }); assert.strictEqual(P.estado.votacion.abierta, true); assert.strictEqual(P.estado.votacion.opciones.length, 2);
  // Votos: uno por móvil, se puede cambiar
  assert.ok(P.votar(0, 'm1')); P.votar(1, 'm2'); P.votar(1, 'm3'); P.votar(0, 'm3');
  assert.deepStrictEqual(P.estado.votacion.votos, [2, 1]); assert.strictEqual(P.estado.votacion.total, 3);
  assert.strictEqual(P.votar(5, 'm4'), false); assert.strictEqual(P.votar(0, 'm5', 999), false, 'voto de otra votación');
  P.ejecutar({ m: 'votacion', a: 'cerrar' }); assert.strictEqual(P.votar(0, 'm6'), false);
  P.ejecutar({ m: 'votacion', a: 'abrir', pregunta: 'Mejor plato', opciones: ['Paella', 'Tortilla', ''] }); assert.deepStrictEqual(P.estado.votacion.votos, [0, 0]);
  // Desempate: solo pueden pulsar los empatados
  P = nueva({ puntos: [100, 100, 40] }); assert.deepStrictEqual(P.estado.marcador.puntos, [100, 100, 40]);
  P.ejecutar({ m: 'desempate', a: 'iniciar' }); assert.deepStrictEqual(P.estado.desempate.jugadores, [0, 1]);
  P.ejecutar({ m: 'pulsador', a: 'armar' }); assert.deepStrictEqual(P.estado.pulsador.excluidos, [2]);
  P.ejecutar({ m: 'desempate', a: 'terminar' }); assert.strictEqual(P.estado.desempate.activo, false);
  P = nueva({ puntos: [10, 20, 30] }); P.ejecutar({ m: 'desempate', a: 'iniciar' }); assert.strictEqual(P.estado.desempate.activo, false, 'sin empate no hay desempate');
  // Jugadores del programa (rondas): sustituyen a los del episodio
  P = nueva({ jugadores: [{ nombre: 'X' }, { nombre: 'Y' }], puntos: [5, 7] }); assert.strictEqual(P.estado.marcador.puntos.length, 2); assert.deepStrictEqual(P.estado.marcador.puntos, [5, 7]);
  console.log('OK: pulsadores, votación, apuestas, comodines y desempate'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
