'use strict';
// Fase 1.2 · Cada acción del motor valida su entrada: nada de NaN, Infinity ni valores fuera de rango en el estado
// que ve el público. Las marcadas `todo` son hallazgos abiertos (docs/calidad/FASE-1.md, PL-008).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Partida } = require('../../server/motor');
const { Almacen } = require('../../server/almacen');
const { EJEMPLOS } = require('../../server/modulos');
const { crearReloj } = require('../utilidades/reloj');

const al = new Almacen(fs.mkdtempSync(path.join(os.tmpdir(), 'val-'))); al.abrir(al.crear('Validación'));
let n = 0;
const nueva = () => new Partida({ almacen: al, reloj: crearReloj(), preroll: 0, alEmitir() {},
  episodio: { id: 'v' + (n++), nombre: 'v', plantillaId: 'p', contenido: { items: EJEMPLOS.preguntas.items }, jugadores: [{ nombre: 'A' }, { nombre: 'B' }], rotulos: {}, crono: { segundos: 30 } },
  plantilla: { id: 'p', nombre: 'p', modulo: 'preguntas', reglas: {}, escena: {}, sonidos: {}, vmix: [] } });
const finito = v => typeof v === 'number' && Number.isFinite(v);

test('PL-008 · el turno siempre es un jugador que existe (o -1)', { todo: 'PL-008 abierto' }, () => {
  for (const j of [99, -5, 'x', null, 1.5]) { const P = nueva(); P.ejecutar({ m: 'turno', j }); const t = P.estado.marcador.turno; assert.ok(Number.isInteger(t) && t >= -1 && t < 2, `turno ${JSON.stringify(j)} → ${t}`); P.cerrar(); }
});
test('PL-008 · los puntos nunca son NaN ni infinitos', { todo: 'PL-008 abierto' }, () => {
  for (const a of [{ m: 'puntos', j: 0, delta: '1e309' }, { m: 'puntos', j: 0, delta: 1e308 }, { m: 'puntos', j: 0, delta: 'abc' }, { m: 'setPuntos', j: 0, v: 'abc' }, { m: 'setPuntos', j: 0, v: Infinity }]) {
    const P = nueva(); P.ejecutar(a); if (a.delta === 1e308) P.ejecutar(a);
    assert.ok(P.estado.marcador.puntos.every(finito), `${JSON.stringify(a)} → ${JSON.stringify(P.estado.marcador.puntos)}`); P.cerrar();
  }
});
test('PL-008 · el crono no admite tiempos negativos ni absurdos', { todo: 'PL-008 abierto' }, () => {
  for (const s of [-5, 1e12, 'x']) { const P = nueva(); P.ejecutar({ m: 'crono', a: 'reiniciar', segundos: s }); const c = P.estado.crono; assert.ok(c.total > 0 && c.total <= 24 * 3600, `segundos ${s} → total ${c.total}`); P.cerrar(); }
});
test('acciones desconocidas o con nombres raros no cambian nada ni rompen', () => {
  for (const a of [{ m: 'desconocida' }, { m: 'mod', a: '__proto__' }, { m: 'mod', a: 'constructor' }, { m: 'mod', a: 'elegir', args: { k: '__proto__' } }, { m: 'comodin', j: 0, c: 99 }, null, 5, 'x']) {
    const P = nueva(); const antes = JSON.stringify(P.estado.marcador) + JSON.stringify(P.estado.mod); try { P.ejecutar(a); } catch (e) { assert.fail(`${JSON.stringify(a)} lanzó ${e.message}`); }
    assert.equal(JSON.stringify(P.estado.marcador) + JSON.stringify(P.estado.mod), antes, JSON.stringify(a)); P.cerrar();
  }
});
