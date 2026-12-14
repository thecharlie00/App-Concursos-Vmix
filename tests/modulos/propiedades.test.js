'use strict';
// Fase 2.4 · Pruebas basadas en propiedades: 10 000 acciones al azar (válidas e inválidas, del concurso y del motor, con
// el reloj simulado avanzando) contra cada concurso, comprobando los invariantes de tests/utilidades/fuzz.js tras
// cada una. Si algo falla, la secuencia se reduce al caso mínimo y se guarda en tests/fixtures/regresiones/ para que
// quede como prueba de regresión.
//   PLATOLIVE_FUZZ_N   acciones por concurso (10 000; `tests/ejecutar.js --rapido` usa 1 000)
//   PLATOLIVE_FUZZ_SEMILLA   semilla (1 por defecto: el resultado es siempre el mismo)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { MODULOS } = require('../../server/modulos');
const { fuzz, reproducir } = require('../utilidades/fuzz');

const N = Number(process.env.PLATOLIVE_FUZZ_N || 10000), SEMILLA = Number(process.env.PLATOLIVE_FUZZ_SEMILLA || 1);
const DIR = path.join(__dirname, '..', 'fixtures', 'regresiones');

for (const mod of Object.keys(MODULOS)) {
  test(`${mod}: ${N} acciones al azar (semilla ${SEMILLA}) sin romper ningún invariante`, { timeout: 10 * 60e3 }, () => {
    const r = fuzz(mod, { semilla: SEMILLA, n: N });
    if (!r.ok) {
      fs.mkdirSync(DIR, { recursive: true });
      const f = path.join(DIR, `${mod}-${r.fallo.invariante}-s${SEMILLA}.json`);
      fs.writeFileSync(f, JSON.stringify({ modulo: mod, invariante: r.fallo.invariante, detalle: r.fallo.detalle, pasos: r.fallo.minimo }, null, 1));
      assert.fail(`${mod}: invariante «${r.fallo.invariante}» roto en el paso ${r.fallo.paso}: ${r.fallo.detalle}\nCaso mínimo (${r.fallo.minimo.length} pasos) guardado en ${path.relative(process.cwd(), f)}:\n${JSON.stringify(r.fallo.minimo).slice(0, 1500)}`);
    }
  });
}

test('PL-008 · también con las entradas que hoy rompen el motor (turno, puntos y crono sin validar)', () => {
  for (const mod of ['preguntas', 'rosco', 'tablero']) { const r = fuzz(mod, { semilla: 1, n: Math.min(2000, N), conocidos: true }); assert.ok(r.ok, r.ok ? '' : `${mod}: ${r.fallo.invariante}: ${r.fallo.detalle} · mínimo: ${JSON.stringify(r.fallo.minimo)}`); }
});

test('casos mínimos guardados de fallos anteriores (regresiones)', () => {
  let n = 0;
  for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(x => x.endsWith('.json')) : []) {
    const c = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); if (c.abierto) continue; n++;
    const r = reproducir(c.modulo, c.pasos); assert.equal(r, null, `${f}: vuelve a fallar: ${r && r.detalle}`);
  }
  assert.ok(n >= 0);
});

test('el propio fuzzing detecta un invariante roto y lo reduce a un caso mínimo', () => {
  // PL-008 ya está arreglado: para comprobar que el detector y el shrinking funcionan se mete a propósito un fallo en el
  // motor (el turno sin validar, como antes de la 3.17) solo durante esta prueba.
  const { Partida } = require('../../server/motor'), orig = Partida.prototype._ejecutar;
  Partida.prototype._ejecutar = function (acc, o) { if (acc && acc.m === 'turno') { this.estado.marcador.turno = Number(acc.j); this.alEmitir(this.estado, []); return; } return orig.call(this, acc, o); };
  let r; try { r = fuzz('preguntas', { semilla: 1, n: Math.max(1000, Math.min(3000, N)), conocidos: true }); } finally { Partida.prototype._ejecutar = orig; }
  assert.equal(r.ok, false, 'debería encontrar el fallo metido a propósito');
  assert.ok(['turno', 'numeros', 'esquema'].includes(r.fallo.invariante), r.fallo.invariante);
  assert.ok(r.fallo.minimo.length <= 3, 'el caso mínimo debería ser de 1 a 3 pasos, es de ' + r.fallo.minimo.length);
  { Partida.prototype._ejecutar = function (acc, o) { if (acc && acc.m === 'turno') { this.estado.marcador.turno = Number(acc.j); this.alEmitir(this.estado, []); return; } return orig.call(this, acc, o); }; try { assert.ok(reproducir('preguntas', r.fallo.minimo), 'el caso mínimo reproduce el fallo'); } finally { Partida.prototype._ejecutar = orig; } }
});
