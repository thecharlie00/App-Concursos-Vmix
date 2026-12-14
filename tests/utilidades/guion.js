'use strict';
/* Guiones de juego deterministas: para un concurso, una secuencia de acciones que de verdad cambian el estado, sacada
 * de jugar en una Partida en memoria con semilla fija. Sirve para repetir la MISMA partida en el servidor real, en
 * varias copias (con y sin filtro), en el navegador, etc.
 *
 *   guion('paneles', { pasos: 14, semilla: 7 }) → [{ m: 'mod', a: 'revelar', args: { i: 3 } }, …]
 */
const fs = require('fs'), os = require('os'), path = require('path');
const R = path.join(__dirname, '..', '..');
const { MODULOS, EJEMPLOS } = require(path.join(R, 'server/modulos'));
const { Partida } = require(path.join(R, 'server/motor'));
const { Almacen } = require(path.join(R, 'server/almacen'));
const { mulberry32 } = require(path.join(R, 'web/compartido'));

const ACC_DATOS = ['revelar', 'iluminar', 'letra', 'voltear', 'colocar', 'abrir', 'elegir', 'destapar', 'marcar', 'acierto', 'encontrar', 'apuesta', 'responder', 'comprobar'];
const FINAL = ['resolver', 'revelarTodas', 'solucion', 'rendirse', 'terminar', 'mostrarTodas', 'mostrarBarcos', 'fallaResolver', 'separar', 'ordenar', 'plantarse'];
let al = null;

function guion(mod, { pasos = 14, semilla = 7, items = null, reglas = {} } = {}) {
  if (!al) { al = new Almacen(fs.mkdtempSync(path.join(os.tmpdir(), 'guion-'))); al.abrir(al.crear('Guion')); }
  const its = items || (EJEMPLOS[mod] || {}).items || [];
  const errOrig = console.error; console.error = () => {};
  const P = new Partida({ almacen: al, preroll: 0, episodio: { id: 'g', nombre: 'g', plantillaId: 'p', contenido: { items: JSON.parse(JSON.stringify(its)) }, jugadores: [{ nombre: 'A' }, { nombre: 'B' }], rotulos: {}, crono: { segundos: 30 } }, plantilla: { id: 'p', nombre: 'p', modulo: mod, reglas, escena: {}, sonidos: {}, vmix: [] }, alEmitir() {} });
  const rnd = mulberry32(semilla + mod.length), g = [];
  try {
    for (let k = 0; k < 1500 && g.length < pasos; k++) {
      const acc = (P.acciones() || []).filter(a => a && a.id && a.activo !== false && !['reiniciar', 'anterior', 'barajar', 'pausar', 'girar'].includes(a.id) && !(g.length < pasos * 0.7 && FINAL.includes(a.id)) && !(a.id === 'siguiente' && rnd() < 0.85));
      let a;
      if (acc.length && rnd() < 0.5) { const x = acc[Math.floor(rnd() * acc.length)]; a = { m: 'mod', a: x.id, args: x.args || {} }; }
      else { const n = Math.floor(rnd() * 20); a = { m: 'mod', a: ACC_DATOS[Math.floor(rnd() * ACC_DATOS.length)], args: { i: n % Math.max(1, its.length), k: rnd() < 0.5 ? n % 16 : 'abcd'[n % 4], l: 'AEIOURSTLNCDM'[n % 13], c: Math.floor(rnd() * 36), w: n % 16, p: n, j: n % 2, v: Math.floor(rnd() * 100) } }; }
      const antes = JSON.stringify(P.estado.mod); P.ejecutar(a); if (JSON.stringify(P.estado.mod) !== antes) g.push(a);
    }
  } finally { console.error = errOrig; try { P.cerrar(); } catch (e) { } }
  return g;
}
module.exports = { guion };
