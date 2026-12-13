'use strict';
// 3.16 · Filtro de respuestas: lo que reciben las salidas nunca lleva una solución sin revelar
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { MODULOS, EJEMPLOS } = require('../../server/modulos');
const { Partida } = require('../../server/motor');
const { Almacen } = require('../../server/almacen');
const { vistaPublica, eventosPublicos, OCULTA } = require('../../server/publico');
const { partesHueco, mulberry32 } = require('../../web/compartido');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-')); const al = new Almacen(dir); al.abrir(al.crear('Pub'));
const partidas = [];
const mk = (mod, items, reglas = {}) => { const P = new Partida({ almacen: al, episodio: { id: 'e' + mod, nombre: 'e', plantillaId: 'p', contenido: { items: JSON.parse(JSON.stringify(items)) }, jugadores: [{ nombre: 'A' }, { nombre: 'B' }], rotulos: {}, crono: { segundos: 30 } }, plantilla: { id: 'p', nombre: 'p', modulo: mod, reglas, escena: {}, sonidos: {}, vmix: [] }, alEmitir: () => {}, preroll: 0 }); partidas.push(P); return P; };
const vista = P => vistaPublica(P.plantilla.modulo, P.episodio.contenido.items, P.estado.mod, P.reglas);
const sinLetras = v => v === undefined || /^[^\p{L}\p{N}]*$/u.test(String(v).replace(/(^|\s)0(?=\s|$)/g, ''));

// Campos que al empezar (sin revelar nada) no pueden llegar a la pantalla, o solo enmascarados
const SECRETOS = {
  paneles: ['fecha'], preguntas: ['correcta'], escalera: ['correcta'], publico: ['correcta'], intruso: ['intruso', 'explicacion'],
  letras: ['frase'], ahorcado: ['palabra'], rosco: ['respuesta'], respuestas: ['respuestas'], lista: ['respuestas'], rara: ['respuestas'],
  tablero: ['respuesta', 'pregunta'], cifra: ['valor'], revelado: ['respuesta'], pistas: ['respuesta', 'pista2', 'pista3', 'pista4', 'pista5'],
  vf: ['correcta', 'explicacion'], duelo: ['respuesta'], parejas: ['a', 'b'], cadena: ['respuesta'], categorias: ['ejemplos'],
  conexiones: ['grupo', 'palabras'], apuesta: ['respuesta'], mezcla: ['nombre1', 'nombre2', 'nombre3'], zoom: ['respuesta'], silueta: ['respuesta'],
  logo: ['respuesta'], voz: ['respuesta'], intro: ['respuesta'], sonido: ['respuesta'], mapa: ['x', 'y'], bomba: ['respuesta'], tresenraya: ['respuesta'],
  flota: ['respuesta'], riesgo: ['respuesta'], dados: ['respuesta'], mimica: ['palabra']
};

test('al empezar, ningún concurso deja ver una solución', () => {
  for (const mod of Object.keys(MODULOS)) {
    const items = (EJEMPLOS[mod] || {}).items || []; if (!items.length) continue;
    const P = mk(mod, items), v = vista(P);
    assert.equal(v.items.length, items.length, `${mod}: mismas filas`);
    for (const f of SECRETOS[mod] || []) v.items.forEach((it, i) => assert.ok(sinLetras(it[f]), `${mod}: «${f}» de la fila ${i} se ve: ${JSON.stringify(it[f])}`));
    JSON.stringify(v); // siempre se puede mandar
  }
});

test('casos con secreto en el orden o en el estado', () => {
  // Antes o después: el orden del contenido es la solución; la pantalla lo recibe en el orden del tablero
  const items = EJEMPLOS.paneles.items, P = mk('paneles', items); let v = vista(P);
  assert.deepEqual(v.mod.perm, items.map((_, i) => i));
  assert.deepEqual(v.items.map(x => x.titulo), P.estado.mod.perm.map(i => items[i].titulo));
  assert.ok(v.items.every(x => x.pos === undefined && x.fecha === undefined));
  P.ejecutar({ m: 'mod', a: 'estado', args: { i: 2, v: 2 } }); if (P.estado.mod.e[2] !== 2) P.ejecutar({ m: 'mod', a: 'revelar', args: { i: 2 } });
  v = vista(P); const bp = P.estado.mod.perm.indexOf(2);
  if (P.estado.mod.e[2] === 2) { assert.equal(v.items[bp].pos, 2); assert.equal(v.items[bp].fecha, items[2].fecha); assert.equal(v.items.filter(x => x.pos != null).length, 1); }
  // Parejas: qué carta hay detrás solo se sabe al girarla
  const Q = mk('parejas', EJEMPLOS.parejas.items); v = vista(Q);
  assert.ok(v.mod.orden.every(k => k === -1)); assert.equal(v.mod.semilla, null);
  // Cajas: el reparto no se ve
  const C = mk('cajas', EJEMPLOS.cajas.items); v = vista(C); assert.ok(v.mod.reparto.every(x => x === -1));
  // Bomba: cuándo explota no se manda
  const B = mk('bomba', EJEMPLOS.bomba.items); B.estado.mod.finEn = Date.now() + 12345; B.estado.mod.restante = 12345; v = vista(B); assert.equal(v.mod.finEn, 0); assert.ok(v.mod.restante <= 1);
  // Flota: sin semilla; los barcos solo como tamaños
  const F = mk('flota', EJEMPLOS.flota.items, { semilla: 7 }); v = vista(F); assert.equal(v.reglas.semilla, null);
  assert.ok(v.mod.tablero.barcos.every(b => b.celdas === null && b.largo > 0));
  // Conexiones: sin el número de cada palabra (diría su grupo) y sin nombres de grupo
  const X = mk('conexiones', EJEMPLOS.conexiones.items); v = vista(X); assert.equal(v.mod.orden, null); assert.equal(v.mod.palabras.length, 16); assert.equal(v.mod.grupos.length, 0);
  // Ordena: el contenido de la ronda llega en el orden barajado; la solución, solo al enseñarla
  const O = mk('ordena', EJEMPLOS.ordena.items); v = vista(O); const r0 = O.estado.mod.baraja[0];
  assert.deepEqual(v.mod.baraja[0].map(i => v.items[i].texto), r0.map(i => EJEMPLOS.ordena.items[i].texto), 'las cartas son las mismas en el mismo sitio de la baraja');
  assert.deepEqual(v.mod.baraja[0], r0.slice().sort((a, b) => a - b), 'en la vista pública la baraja va en orden de lista: no dice nada');
  assert.equal(v.mod.sol, null); assert.ok(v.items.every(x => x.dato === undefined));
  // Hueco: la frase se ve, la palabra que falta no
  const H = mk('hueco', EJEMPLOS.hueco.items); v = vista(H);
  v.items.forEach((x, i) => { const p = partesHueco(x.frase), o = partesHueco(EJEMPLOS.hueco.items[i].frase); assert.equal(p.antes, o.antes); assert.ok(sinLetras(p.palabra)); assert.equal([...p.palabra].length, [...o.palabra].length); });
});

test('lo revelado sí llega', () => {
  const L = mk('letras', EJEMPLOS.letras.items), frase = EJEMPLOS.letras.items[0].frase;
  const letra = [...frase.toUpperCase()].find(c => /[A-Z]/.test(c));
  L.ejecutar({ m: 'mod', a: 'letra', args: { l: letra } });
  const v = vista(L); if (L.estado.mod.usadas.includes(letra)) assert.ok(v.items[0].frase.toUpperCase().includes(letra)); assert.ok(v.items[0].frase.includes(OCULTA) || L.estado.mod.resuelto);
  const Pq = mk('preguntas', EJEMPLOS.preguntas.items);
  for (const a of ['mostrar', 'opciones', 'resolver', 'revelar', 'correcta']) { const acc = Pq.acciones().find(x => x.id === a && x.activo !== false); if (acc) Pq.ejecutar({ m: 'mod', a: acc.id, args: acc.args || {} }); }
  if (Pq.estado.mod.fase === 'resuelta') assert.equal(vista(Pq).items[Pq.estado.mod.idx].correcta, EJEMPLOS.preguntas.items[Pq.estado.mod.idx].correcta);
});

const ACC_DATOS = ['revelar', 'iluminar', 'tapar', 'letra', 'voltear', 'colocar', 'abrir', 'elegir', 'destapar', 'marcar', 'acierto', 'encontrar', 'disparar', 'apuesta', 'responder', 'comprobar', 'quitar', 'estado'];
test('paseo al azar por todos los concursos: el filtro nunca falla y los secretos de estado no se escapan', () => {
  const rnd = mulberry32(316);
  for (const mod of Object.keys(MODULOS)) {
    const items = (EJEMPLOS[mod] || {}).items || []; if (!items.length) continue;
    const P = mk(mod, items, { semilla: 99 });
    for (let k = 0; k < 300; k++) {
      const acc = (P.acciones() || []).filter(a => a && a.id && a.activo !== false && a.id !== 'reiniciar');
      if (acc.length && rnd() < 0.5) { const a = acc[Math.floor(rnd() * acc.length)]; P.ejecutar({ m: 'mod', a: a.id, args: a.args || {} }); }
      else { // las acciones que llevan datos (letra, carta, caja, casilla…) no salen en la lista de botones: se prueban a ciegas
        const n = Math.floor(rnd() * 20), args = { i: n, k: rnd() < 0.5 ? n % 16 : 'abcd'[n % 4], l: 'AEIOURSTLNCDM'[n % 13], c: Math.floor(rnd() * 64), w: n % 16, p: n, j: n % 2, v: Math.floor(rnd() * 100), texto: 'x' };
        P.ejecutar({ m: 'mod', a: ACC_DATOS[Math.floor(rnd() * ACC_DATOS.length)], args }); }
      const v = vista(P), m = P.estado.mod; JSON.stringify(v); eventosPublicos(v, [{ tipo: 'x', i: 0 }]);
      if (mod === 'cajas') v.mod.reparto.forEach((x, i) => assert.ok(x === -1 || m.abiertas.includes(i) || (m.fin && i === m.propia), 'caja sin abrir'));
      if (mod === 'parejas') v.mod.orden.forEach((x, p) => assert.ok(x === -1 || m.fin || m.abiertas.includes(p) || m.hechas.includes(Math.floor(m.orden[p] / 2)), 'carta sin girar'));
      if (['preguntas', 'publico'].includes(mod)) v.items.forEach((it, i) => assert.ok(it.correcta === undefined || (i === m.idx && ['resuelta', 'revelada'].includes(m.fase)), `${mod}: correcta antes de tiempo (${m.fase})`));
      if (mod === 'vf') v.items.forEach((it, i) => assert.ok(it.correcta === undefined || m.res[i], 'vf antes de tiempo'));
      if (mod === 'bomba') assert.equal(v.mod.finEn, 0);
      if (mod === 'rosco') v.items.forEach((it, i) => assert.ok(it.respuesta === undefined || m.terminado || m.e[i], 'rosco antes de tiempo'));
    }
  }
});

test('si el filtro de un concurso falla, se oculta el contenido (antes vacío que una respuesta)', () => {
  const errOrig = console.error; console.error = () => {};
  try { const v = vistaPublica('vf', [{ afirmacion: 'x', correcta: 'v' }], null, {}); assert.ok(v.items.every(it => it.correcta === undefined)); }
  finally { console.error = errOrig; }
});

test.after(() => { partidas.forEach(P => { try { P.cerrar(); } catch (e) { } }); });
