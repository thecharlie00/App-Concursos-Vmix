// 3.4: los 25 concursos nuevos. Recorre cada uno con sus acciones y comprueba las reglas principales.
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const { MODULOS, EJEMPLOS, reglasCon } = require('../../server/modulos');
const { Almacen } = require('../../server/almacen'); const { Partida } = require('../../server/motor');
const NUEVOS = ['cadena', 'hueco', 'categorias', 'intruso', 'lista', 'conexiones', 'apuesta', 'mezcla', 'zoom', 'silueta', 'logo', 'diferencias', 'mapa', 'voz', 'intro', 'sonido', 'cajas', 'bomba', 'tresenraya', 'flota', 'riesgo', 'dados', 'encuesta', 'publico', 'mimica'];
const ctx = (mod, extra = {}) => Object.assign({ contenido: EJEMPLOS[mod], reglas: reglasCon(mod, {}), ahora: 1000, jugadores: [{}, {}, {}], votacion: { votos: [7, 3], total: 10 } }, extra);
const run = (mod, pasos, c = ctx(mod)) => { const M = MODULOS[mod]; let st = M.init(c.contenido, c.reglas), evs = []; for (const [a, args] of pasos) { const r = M.aplicar(st, a, args || {}, c); st = r.estado; evs = evs.concat(r.eventos); } return { st, evs, tipos: evs.map(e => e.tipo) }; };
const pts = evs => evs.filter(e => e.tipo === '_puntosTurno').reduce((a, e) => a + e.delta, 0);

// Todos: definidos, con ejemplo y sin romperse con acciones al azar
for (const id of NUEVOS) {
  const M = MODULOS[id]; assert.ok(M && M.nombre && EJEMPLOS[id], id); const c = ctx(id); let st = M.init(c.contenido, c.reglas);
  for (let k = 0; k < 150; k++) { const B = M.acciones(st, c.contenido, c.reglas).map(b => b.id).concat(['elegir', 'abrir', 'marcar', 'destapar', 'encontrar', 'disparar', 'apuesta', 'acierto', 'colocar']); const a = B[(k * 7 + 3) % B.length];
    c.ahora += 900; const r = M.aplicar(st, a, { i: k % 9, k: ['a', 'b', 0, 1][k % 4], j: k % 3, w: k % 16, c: (k * 5) % 49, v: 50, x: k % 100, y: (k * 3) % 100 }, c); assert.ok(r && r.estado, id + ' ' + a); JSON.stringify(r.estado); st = r.estado; }
}
// Cadena: aciertos, racha de 5 con extra
{ const r = run('cadena', Array(5).fill(['acierto'])); assert.strictEqual(r.st.racha, 5); assert.ok(r.tipos.includes('racha')); assert.strictEqual(pts(r.evs), 5 * 10 + 20); }
// Palabra que falta: cada letra destapada resta
{ const r = run('hueco', [['pista'], ['pista'], ['acierto']]); assert.strictEqual(pts(r.evs), 30); assert.deepStrictEqual(MODULOS.hueco.partes('Más vale [tarde] que nunca').palabra, 'tarde'); }
// Categorías: eliminados hasta que queda uno
{ const r = run('categorias', [['vale'], ['fuera'], ['fuera']]); assert.strictEqual(r.st.ganador, 0); assert.ok(r.evs.some(e => e.tipo === '_puntos' && e.j === 0)); }
// Intruso
{ const r = run('intruso', [['mostrar'], ['elegir', { k: 'c' }], ['revelar']]); assert.ok(r.tipos.includes('correcta')); assert.strictEqual(pts(r.evs), 20); }
// Conexiones: un grupo bien, uno a una de acertar, cuatro fallos y fin
{ const g = w => [0, 1, 2, 3].map(k => ['marcar', { w: w * 4 + k }]); let r = run('conexiones', g(2).concat([['comprobar']])); assert.deepStrictEqual(r.st.hechos, [2]);
  r = run('conexiones', [['marcar', { w: 0 }], ['marcar', { w: 1 }], ['marcar', { w: 2 }], ['marcar', { w: 4 }], ['comprobar']]); assert.ok(r.tipos.includes('casi'));
  r = run('conexiones', Array(4).fill(0).flatMap(() => [['marcar', { w: 0 }], ['marcar', { w: 4 }], ['marcar', { w: 8 }], ['marcar', { w: 12 }], ['comprobar']])); assert.ok(r.st.fin && r.st.fallos === 4); }
// Mapa: gana el más cercano
{ const r = run('mapa', [['marcar', { j: 0, x: 10, y: 10 }], ['marcar', { j: 1, x: 50, y: 41 }], ['revelar']]); assert.deepStrictEqual(r.st.ganadores, [1]); }
// Cajas: elegir, abrir 3, la banca llama, no hay trato, trato
{ const r = run('cajas', [['elegir', { i: 0 }], ['abrir', { i: 1 }], ['abrir', { i: 2 }], ['abrir', { i: 3 }], ['noTrato'], ['llamar'], ['trato']]); assert.ok(r.tipos.includes('llama')); assert.ok(r.st.fin && r.st.trato > 0); }
// Bomba: explota a quien la tiene y le resta
{ const M = MODULOS.bomba, c = ctx('bomba'); let st = M.init(), r = M.aplicar(st, 'encender', {}, c); st = r.estado; assert.ok(r.programar && r.programar.accion === 'boom');
  r = M.aplicar(st, 'acierto', {}, c); st = r.estado; assert.strictEqual(st.portador, 1); c.ahora = st.finEn + 10; r = M.aplicar(st, 'boom', {}, c); assert.strictEqual(r.estado.explotado, 1); assert.ok(r.eventos.some(e => e.tipo === '_puntos' && e.j === 1 && e.delta < 0)); }
// Tres en raya: diagonal
{ const r = run('tresenraya', [['abrir', { i: 0 }], ['acierto'], ['abrir', { i: 1 }], ['fallo'], ['abrir', { i: 4 }], ['acierto'], ['abrir', { i: 2 }], ['fallo'], ['abrir', { i: 8 }], ['acierto']]); assert.strictEqual(r.st.ganador, 0); assert.deepStrictEqual(r.st.linea, [0, 4, 8]); }
// Hundir la flota: tocado y hundido de un barco entero
{ const { B } = MODULOS.flota.colocar(reglasCon('flota', {})); assert.strictEqual(B.length, 5); const b = B[B.length - 1];
  const r = run('flota', b.flatMap(c => [['acierto'], ['disparar', { c }]])); assert.ok(r.tipos.includes('hundido')); assert.ok(b.every(c => r.st.tiros[c] === 'h')); }
// Doble o nada: plantarse suma el bote; fallar lo pierde
{ let r = run('riesgo', [['acierto'], ['acierto'], ['acierto'], ['plantarse']]); assert.strictEqual(pts(r.evs), 40); r = run('riesgo', [['acierto'], ['acierto'], ['fallo']]); assert.strictEqual(pts(r.evs), 0); }
// Dados: la suma × 10 y una pregunta de la categoría del primer dado
{ const r = run('dados', [['tirar'], ['acierto']], ctx('dados', { reglas: Object.assign(reglasCon('dados', {}), { caras: '1=1, 2=2, 3=3, 4=4, 5=5, 6=6' }) })); assert.strictEqual(r.st.valor, r.st.tirada.reduce((a, b) => a + b) * 10); assert.strictEqual(String(EJEMPLOS.dados.items[r.st.idx].categoria), String(r.st.tirada[0])); }
// Encuesta y público: abren la votación y leen los votos
{ let r = run('encuesta', [['abrir'], ['apuesta', { j: 0, v: 72 }], ['apuesta', { j: 1, v: 40 }], ['revelar']]); assert.ok(r.tipos.includes('_votacion')); assert.strictEqual(r.st.real, 70); assert.deepStrictEqual(r.st.ganadores, [0]);
  r = run('publico', [['mostrar'], ['elegir', { k: 'a' }], ['revelar']]); assert.deepStrictEqual(r.st.marcador, [1, 1]); }
// Audio: cada acción cuenta como una reproducción nueva para la salida
{ const r = run('intro', [['escuchar'], ['mas'], ['resolver']]); assert.strictEqual(r.st.reproduccion, 3); assert.strictEqual(pts(r.evs), 40); }

// Con el motor: la votación de la encuesta se abre sin el rótulo general y la bomba explota sola
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f34-')); const al = new Almacen(dir); al.abrir(al.crear('F34'));
  const mk = (mod, reglas = {}) => new Partida({ almacen: al, episodio: { id: 'e' + mod, nombre: 'e', plantillaId: 'p', contenido: JSON.parse(JSON.stringify(EJEMPLOS[mod])), jugadores: [{ nombre: 'A' }, { nombre: 'B' }], rotulos: {}, crono: { segundos: 5 } }, plantilla: { id: 'p', nombre: 'p', modulo: mod, reglas, escena: {}, sonidos: {}, vmix: [] }, alEmitir: () => {} });
  const E = mk('encuesta'); E.ejecutar({ m: 'mod', a: 'abrir' }); assert.ok(E.estado.votacion.abierta && !E.estado.votacion.visible);
  E.votar(0, 'm1', E.estado.votacion.id); E.votar(1, 'm2', E.estado.votacion.id); E.votar(0, 'm3', E.estado.votacion.id);
  E.ejecutar({ m: 'mod', a: 'apuesta', args: { j: 1, v: 66 } }); E.ejecutar({ m: 'mod', a: 'revelar' }); assert.strictEqual(E.estado.mod.real, 66.7); assert.deepStrictEqual(E.estado.marcador.puntos, [0, 100]); E.cerrar();
  const Bo = mk('bomba', { minimo: 0.2, maximo: 0.3 }); Bo.ejecutar({ m: 'mod', a: 'encender' }); await new Promise(r => setTimeout(r, 600)); assert.strictEqual(Bo.estado.mod.explotado, 0); assert.deepStrictEqual(Bo.estado.marcador.puntos, [-50, 0]); Bo.cerrar();
  console.log('OK: 3.4 (los 25 concursos nuevos)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
