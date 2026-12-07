// Prueba de resistencia: miles de acciones al azar en cada concurso sin que nada falle
const assert = require('assert'); const os = require('os'); const path = require('path'); const fs = require('fs');
const { Almacen } = require('../server/almacen'); const { Partida } = require('../server/motor'); const { MODULOS, EJEMPLOS } = require('../server/modulos');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuzz-')); const al = new Almacen(dir); al.abrir(al.crear('Fuzz'));
const errores = []; const ce = console.error; console.error = (...a) => errores.push(a.join(' '));
const ACC = ['iluminar', 'revelar', 'tapar', 'siguiente', 'anterior', 'revelarTodas', 'ordenar', 'reiniciar', 'girar', 'girarA', 'parar', 'mostrarPregunta', 'mostrarOpciones', 'elegir', 'cincuenta', 'ocultar', 'ir',
  'letra', 'resolver', 'abrir', 'mostrarRespuesta', 'acierto', 'fallo', 'cerrar', 'devolver', 'mas', 'menos', 'descubrir', 'empezar', 'pasa', 'quitarFallo', 'nada'];
const COMUNES = [{ m: 'presentar' }, { m: 'escena', v: 'portada' }, { m: 'escena', v: 'juego' }, { m: 'diseno', v: 'dividido' }, { m: 'deshacer' }, { m: 'turno', j: 1 }, { m: 'puntos', j: 0, delta: 50 }, { m: 'crono', a: 'iniciar' }, { m: 'crono', a: 'pausar' }, { m: 'rotulo', k: 'invitado', visible: false }, { m: 'reiniciar' }, { m: 'loquesea' }, null, 'texto'];
let r = 1; const rnd = n => { r = (r * 16807) % 2147483647; return r % n; };
const randArg = () => [undefined, -1, 0, 1, 2, 99, 'x', 'a', 'B', 'ñ', null, 3.5][rnd(12)];
for (const mod of Object.keys(MODULOS)) {
  const pl = { id: 'p' + mod, nombre: mod, modulo: mod, reglas: { duracion: .05, vueltas: 1, modo: ['casillas', 'pixelado'][rnd(2)] }, escena: {}, sonidos: {}, vmix: [] };
  for (const items of [JSON.parse(JSON.stringify(EJEMPLOS[mod].items)), [], [EJEMPLOS[mod].items[0]]]) {
    const ep = { id: 'e' + mod + items.length, nombre: 'ep', plantillaId: pl.id, contenido: { items }, jugadores: [{ nombre: 'A' }, { nombre: 'B' }], rotulos: {}, crono: { segundos: 5 } };
    const P = new Partida({ almacen: al, episodio: ep, plantilla: pl, alEmitir: () => {} });
    for (let k = 0; k < 1500; k++) {
      const acc = rnd(4) ? { m: 'mod', a: ACC[rnd(ACC.length)], args: { i: randArg(), k: ['a', 'b', 'c', 'd', 'z'][rnd(5)], l: ['A', 'Ñ', 'é', '1', ''][rnd(5)] } } : COMUNES[rnd(COMUNES.length)];
      P.ejecutar(acc); JSON.stringify(P.estado); assert.ok(P.acciones());
    }
    P.cancelarTimers();
  }
}
console.error = ce;
if (errores.length) { console.error(errores.slice(0, 5).join('\n')); process.exit(1); }
console.log('OK: prueba de resistencia sin errores (' + Object.keys(MODULOS).length + ' concursos × 3 contenidos × 1500 acciones)');
process.exit(0);
