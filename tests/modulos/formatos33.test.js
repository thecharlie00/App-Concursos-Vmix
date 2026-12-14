// 3.3: Ordena, Escalera de premios, Ahorcado, Duelo cara a cara, música, torneo y pulsadores con castigo y tiempo
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const { MODULOS, EJEMPLOS } = require('../../server/modulos');
const { Almacen } = require('../../server/almacen'); const { Partida } = require('../../server/motor');
const ctx = (mod, items, reglas = {}, extra = {}) => { const r = {}; MODULOS[mod].reglas.forEach(x => r[x.k] = x.def); return Object.assign({ contenido: { items }, reglas: Object.assign(r, reglas), ahora: 1000, jugadores: [{}, {}, {}] }, extra); };
const run = (mod, c, pasos) => { let st = MODULOS[mod].init(c.contenido, c.reglas), evs = []; for (const [a, args] of pasos) { const r = MODULOS[mod].aplicar(st, a, args || {}, c); st = r.estado; evs = evs.concat(r.eventos); } return { st, evs }; };

// Ordena: puntos por hueco bien puesto, extra si está todo bien; quitar y volver a poner
{ const c = ctx('ordena', EJEMPLOS.ordena.items, { puntos: 10, bonus: 20 });
  let { st, evs } = run('ordena', c, [[ 'colocar', { i: 0 } ], [ 'colocar', { i: 0 } ], ...[0, 1, 2, 3, 4, 5].map(i => ['colocar', { i }]), ['comprobar']]);
  assert.deepStrictEqual(st.res, [1, 1, 1, 1, 1, 1]); assert.ok(evs.some(e => e.tipo === 'perfecto'));
  assert.deepStrictEqual(evs.filter(e => e.tipo === '_puntosTurno').map(e => e.delta), [60, 20]);
  ({ st, evs } = run('ordena', c, [[ 'colocar', { i: 1 } ], [ 'colocar', { i: 0 } ], ...[2, 3, 4, 5].map(i => ['colocar', { i }]), ['comprobar']]));
  assert.strictEqual(st.res.filter(x => x === 1).length, 4); assert.ok(!evs.some(e => e.tipo === 'perfecto'));
  // Rondas con la columna «ronda»
  const R = MODULOS.ordena.rondas({ items: [{ ronda: 'a' }, { ronda: 'b' }, { ronda: 'a' }] }); assert.deepStrictEqual(R, [[0, 2], [1]]); }

// Escalera: escalones asegurados, plantarse, 50 % y comodín del público
{ const M = MODULOS.escalera, c = ctx('escalera', EJEMPLOS.escalera.items);
  assert.strictEqual(M.seguro(c.reglas, 4), 0); assert.strictEqual(M.seguro(c.reglas, 5), 1000); assert.strictEqual(M.seguro(c.reglas, 9), 10000);
  let { st, evs } = run('escalera', c, [['mostrar'], ['elegir', { k: 'b' }], ['revelar'], ['subir'], ['mostrar'], ['c50'], ['publico'], ['elegir', { k: 'c' }], ['revelar'], ['plantarse']]);
  assert.strictEqual(st.fin, 'planta'); assert.strictEqual(st.ganado, 200); assert.strictEqual(st.quitadas.length, 2); assert.ok(!st.quitadas.includes('c'));
  assert.ok(evs.some(e => e.tipo === '_votacionPregunta'));
  ({ st } = run('escalera', c, [['mostrar'], ['elegir', { k: 'a' }], ['revelar']])); assert.strictEqual(st.fin, 'fallo'); assert.strictEqual(st.ganado, 0); }

// Ahorcado: acentos y Ñ, perder al completar el dibujo, resolver
{ const c = ctx('ahorcado', [{ palabra: 'Micrófono' }, { palabra: 'Año' }], { fallos: 3, puntosResolver: 50 });
  let { st, evs } = run('ahorcado', c, 'MICROFN'.split('').map(l => ['letra', { l }]));
  assert.strictEqual(st.fase, 'resuelto', 'la O destapa la Ó'); assert.ok(evs.some(e => e.tipo === '_puntosTurno' && e.delta === 50));
  ({ st } = run('ahorcado', c, [['siguiente'], ['letra', { l: 'N' }], ['letra', { l: 'X' }], ['letra', { l: 'Z' }], ['letra', { l: 'Q' }]]));
  assert.strictEqual(st.fase, 'perdido', 'la N no es la Ñ'); assert.strictEqual(st.fallos, 3); }

// Duelo: el reloj pasa al rival al acertar, pasar cuesta segundos, gana el otro al acabarse
{ const M = MODULOS.duelo, c = ctx('duelo', EJEMPLOS.duelo.items, { segundos: 10, castigo: 3, puntosGanador: 100 });
  let st = M.init(c.contenido, c.reglas), r = M.aplicar(st, 'empezar', {}, c); st = r.estado; assert.strictEqual(r.programar.accion, 'tiempo');
  c.ahora = 5000; r = M.aplicar(st, 'acierto', {}, c); st = r.estado; assert.deepStrictEqual(st.t, [6, 10]); assert.strictEqual(st.turno, 1);
  c.ahora = 6000; r = M.aplicar(st, 'pasar', {}, c); st = r.estado; assert.deepStrictEqual(st.t, [6, 6]);
  c.ahora = 6500; r = M.aplicar(st, 'tiempo', {}, c); assert.strictEqual(r.estado.perdedor, -1, 'un aviso de tiempo antiguo no cuenta');
  c.ahora = 99999; r = M.aplicar(st, 'tiempo', {}, c); assert.strictEqual(r.estado.perdedor, 1); assert.ok(r.eventos.some(e => e.tipo === '_puntos' && e.j === 0 && e.delta === 100)); }

// Con el motor: música, cuadro/podio, castigo por adelantarse y tiempo para responder; duelo con relojes reales
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f33-')); const al = new Almacen(dir); al.abrir(al.crear('F33'));
  const evs = []; const mk = (mod, items, reglas, escena = {}) => new Partida({ almacen: al, episodio: { id: 'e' + mod, nombre: 'e', plantillaId: 'p', contenido: { items }, jugadores: [{ nombre: 'A' }, { nombre: 'B' }], rotulos: {}, crono: { segundos: 5 } }, plantilla: { id: 'p', nombre: 'p', modulo: mod, reglas, escena, sonidos: {}, vmix: [] }, alEmitir: (s, e) => evs.push(...e) });
  const P = mk('preguntas', EJEMPLOS.preguntas.items, {}, { tiempoRespuesta: 0.2, penalAdelanto: 1 });
  P.ejecutar({ m: 'audio', musica: 'synth:tension', volMusica: 0.3 }); assert.strictEqual(P.estado.audio.musica, 'synth:tension'); assert.strictEqual(P.estado.audio.volMusica, 0.3);
  P.ejecutar({ m: 'sfx', nombre: 'synth:aplausos' }); assert.ok(evs.some(e => e.tipo === 'sfx'));
  P.ejecutar({ m: 'podio' }); assert.ok(P.estado.torneo.podio); P.ejecutar({ m: 'cuadro', v: true }); assert.ok(P.estado.torneo.cuadro && !P.estado.torneo.podio);
  P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 1 }); assert.ok(P.estado.pulsador.bloqueo[1] > Date.now(), 'castigado por adelantarse');
  P.ejecutar({ m: 'pulsador', a: 'armar' }); P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 1 }); P.ejecutar({ m: 'pulsador', a: 'pulsar', j: 0 });
  await new Promise(r => setTimeout(r, 200)); assert.strictEqual(P.estado.pulsador.ganador, 0, 'el castigado no puede ganar'); assert.ok(P.estado.pulsador.limite > 0);
  await new Promise(r => setTimeout(r, 300)); assert.ok(evs.some(e => e.tipo === 'respuestaTiempo')); assert.strictEqual(P.estado.pulsador.limite, 0);
  P.ejecutar({ m: 'reiniciar' }); assert.strictEqual(P.estado.audio.musica, 'synth:tension', 'la música sigue al reiniciar'); P.cerrar();
  const D = mk('duelo', EJEMPLOS.duelo.items, { segundos: 0.3, puntosGanador: 100 });
  // Con menos de 5 s se fuerza el mínimo: se prueba con tiempos corregidos a mano
  D.ejecutar({ m: 'mod', a: 'segundos', args: { k: 0, v: 0.3 } }); D.ejecutar({ m: 'mod', a: 'empezar' });
  await new Promise(r => setTimeout(r, 500)); assert.strictEqual(D.estado.mod.perdedor, 0); assert.deepStrictEqual(D.estado.marcador.puntos, [0, 100]); D.cerrar();
  console.log('OK: 3.3 (Ordena, Escalera de premios, Ahorcado, Duelo, música y efectos, torneo, pulsadores con castigo y tiempo)');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
