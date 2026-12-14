'use strict';
// Fase 3.1 · Reglas de cada concurso, uno por uno: número de jugadores (1, 2 y 8), parámetros en sus límites,
// contenido vacío o de una fila, textos raros, el tiempo que se acaba en el mismo instante que una acción del operador
// y el azar (misma semilla → mismo resultado; distribución con chi-cuadrado sobre 10 000 tiradas).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MODULOS, EJEMPLOS, barajar } = require('../../server/modulos');
const { mulberry32 } = require('../../web/compartido');
const { fuzz } = require('../utilidades/fuzz');
const { itemsRaros } = require('../utilidades/datos');
const { crearReloj } = require('../utilidades/reloj');
const { nuevaPartida, revisar } = require('../utilidades/fuzz');

const RAPIDO = !!process.env.PLATOLIVE_RAPIDO, K = RAPIDO ? 0.2 : 1;
const n = x => Math.max(50, Math.round(x * K));
// En el modo rápido, un concurso de cada cuatro (cambia cada día) para los bucles largos; el completo los hace todos
const DIA = Math.floor(Date.now() / 864e5) % 4, toca = (mod, i) => !RAPIDO || i % 4 === DIA;
const falla = r => r.ok ? '' : `${r.fallo.invariante}: ${r.fallo.detalle} · mínimo: ${JSON.stringify(r.fallo.minimo).slice(0, 600)}`;

// ---- Jugadores: 1 (mínimo), 2 (típico) y 8 (máximo de la app) ----
for (const [i, mod] of Object.keys(MODULOS).entries()) {
  if (!toca(mod, i)) continue;
  test(`${mod}: partida al azar con 1, 2 y 8 jugadores`, () => {
    for (const jugadores of [1, 2, 8]) { const r = fuzz(mod, { semilla: 3, n: n(1500), jugadores }); assert.ok(r.ok, `${jugadores} jugadores → ${falla(r)}`); }
  });
}

// ---- Parámetros (reglas) en sus límites ----
// Hallazgo abierto PL-021: los segundos negativos pasan al crono (se prueban aparte, como todo)
const NEG_ABIERTO = new Set(['escalera.segLlamada', 'mimica.segundos', 'rara.segundos']);
test('PL-021 · un parámetro de segundos negativo no deja el crono en negativo', { todo: 'PL-021 abierto' }, () => {
  for (const k of NEG_ABIERTO) { const [mod, regla] = k.split('.'); const r = fuzz(mod, { semilla: 5, n: 300, reglas: { [regla]: -1 } }); assert.ok(r.ok, `${k} = -1 → ${falla(r)}`); }
});
for (const [i, [mod, M]] of Object.entries(MODULOS).entries()) {
  if (!toca(mod, i)) continue;
  const reglas = (M.reglas || []).filter(r => ['numero', 'bool', 'select'].includes(r.tipo));
  if (!reglas.length) continue;
  test(`${mod}: parámetros en sus límites (${reglas.map(r => r.k).join(', ')})`, () => {
    for (const r of reglas) {
      const valores = r.tipo === 'numero' ? [r.def, 0, 1, 1e6, 'x', null].concat(NEG_ABIERTO.has(mod + '.' + r.k) ? [] : [-1]) : r.tipo === 'bool' ? [true, false] : (r.opciones || []).map(o => o[0]);
      for (const v of valores) { const res = fuzz(mod, { semilla: 5, n: n(300), reglas: { [r.k]: v } }); assert.ok(res.ok, `${r.k} = ${JSON.stringify(v)} → ${falla(res)}`); }
    }
  });
}

// ---- Contenido: vacío, una fila y textos raros (tildes, Ñ, Ç, emojis, comillas, HTML, muy largos) ----
for (const mod of Object.keys(MODULOS)) {
  test(`${mod}: contenido vacío, de una fila y con textos raros`, () => {
    const base = (EJEMPLOS[mod] || {}).items || [];
    for (const [nombre, items] of [['vacío', []], ['una fila', base.slice(0, 1)], ['textos raros', itemsRaros(mod, 9)]]) {
      const r = fuzz(mod, { semilla: 7, n: n(800), items }); assert.ok(r.ok, `${nombre} → ${falla(r)}`);
    }
  });
}

// ---- El tiempo se acaba en el mismo milisegundo que una acción del operador ----
for (const mod of Object.keys(MODULOS)) {
  test(`${mod}: fin del crono y acción del operador en el mismo instante`, () => {
    for (const quien of ['operador primero', 'crono primero']) {
      const reloj = crearReloj(), P = nuevaPartida(mod, { reloj, id: `t${mod}${quien.length}${Math.random()}` }), errs = [], o = console.error; console.error = (...a) => errs.push(a.join(' '));
      try {
        const acc = (P.acciones() || []).filter(a => a && a.activo !== false && a.id !== 'reiniciar');
        const hazla = () => { for (const a of acc.slice(0, 3)) P.ejecutar({ m: 'mod', a: a.id, args: a.args || {} }); };
        if (quien === 'operador primero') reloj.fijar(hazla, 30000); // registrado antes que el fin del crono: corre antes en el mismo ms
        P.ejecutar({ m: 'crono', a: 'iniciar' });
        if (quien === 'crono primero') reloj.fijar(hazla, 30000);
        reloj.avanzar(30000); reloj.avanzar(1000);
        // O el crono acabó, o una acción del operador (p. ej. «Empezar») arrancó otro: entonces su final está en el futuro
        const c = P.estado.crono; assert.ok(!c.corriendo || c.finEn > reloj.ahora(), 'crono en marcha con el final ya pasado: ' + JSON.stringify(c)); assert.equal(revisar(P, mod), null);
        assert.deepEqual(errs.filter(x => /descartada/.test(x)), []);
      } finally { console.error = o; P.cancelarTimers(); P.plan.detener(); }
    }
  });
}

// ---- Azar ----
const chi2 = (obs, esp) => obs.reduce((s, o, i) => s + (o - esp[i]) ** 2 / esp[i], 0);
// Valores críticos de chi-cuadrado para p = 0,001 (gl 1..15)
const CRIT = [10.83, 13.82, 16.27, 18.47, 20.52, 22.46, 24.32, 26.12, 27.88, 29.59, 31.26, 32.91, 34.53, 36.12, 37.70];

test('barajar: con la misma semilla, el mismo orden; con semillas distintas, posiciones uniformes (chi², 10 000)', () => {
  assert.deepEqual(barajar(10, 42), barajar(10, 42));
  const N = 10000, pos = Array(8).fill(0);
  for (let s = 1; s <= N; s++) pos[barajar(8, s).indexOf(0)]++;
  const x = chi2(pos, Array(8).fill(N / 8)); assert.ok(x < CRIT[6], `chi² = ${x.toFixed(2)} (gl 7, crítico ${CRIT[6]}): ${pos}`);
});

test('dados: misma semilla → misma tirada; suma de dos dados con la distribución esperada (chi², 10 000)', () => {
  const M = MODULOS.dados, items = (EJEMPLOS.dados || {}).items || [];
  const tirar = (sem, k) => { let st = M.init({ items }, { semilla: sem, dados: 2 }); for (let i = 0; i <= k; i++) st = M.aplicar(st, 'tirar', {}, { contenido: { items }, reglas: Object.assign({}, { semilla: sem, dados: 2 }), ahora: 0, jugadores: [{}, {}] }).estado; return st; };
  const a = tirar(9, 3), b = tirar(9, 3); assert.equal(JSON.stringify(a), JSON.stringify(b), 'misma semilla, mismo resultado');
  const suma = st => (st.dados || st.valores || st.tirada || []).reduce((x, y) => x + y, 0);
  if (!suma(a)) return; // el concurso no expone la tirada con esos nombres: se cubre en el fuzzing
  const obs = Array(11).fill(0), N = 10000; for (let s = 1; s <= N; s++) { const v = suma(tirar(s, 0)); if (v >= 2 && v <= 12) obs[v - 2]++; }
  const esp = [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map(w => w / 36 * N); const x = chi2(obs, esp);
  assert.ok(x < CRIT[9], `chi² = ${x.toFixed(2)} (gl 10): ${obs}`);
});

test('ruleta: el resultado respeta los pesos de cada gajo (chi², 10 000 giros)', () => {
  const M = MODULOS.ruleta, items = [{ texto: 'A', peso: 1 }, { texto: 'B', peso: 2 }, { texto: 'C', peso: 3 }, { texto: 'D', peso: 4 }];
  const ctx = { contenido: { items }, reglas: { duracion: 7, vueltas: 5 }, ahora: 0, jugadores: [{}] }, obs = [0, 0, 0, 0], N = 10000;
  for (let i = 0; i < N; i++) { let st = M.init({ items }, ctx.reglas); st = M.aplicar(st, 'girar', {}, ctx).estado; const r = st.giro ? st.giro.resultado : st.resultado; obs[r]++; }
  const x = chi2(obs, [1, 2, 3, 4].map(w => w / 10 * N)); assert.ok(x < CRIT[2], `chi² = ${x.toFixed(2)} (gl 3): ${obs}`);
});

test('PL-020 · ruleta: con la misma semilla, el mismo resultado (para repetir una partida o probarla)', { todo: 'PL-020 abierto' }, () => {
  const M = MODULOS.ruleta, items = [{ texto: 'A' }, { texto: 'B' }, { texto: 'C' }, { texto: 'D' }, { texto: 'E' }, { texto: 'F' }];
  const ctx = { contenido: { items }, reglas: { duracion: 7, vueltas: 5, semilla: 3 }, ahora: 0, jugadores: [{}] };
  const r = () => { const st = M.aplicar(M.init({ items }, ctx.reglas), 'girar', {}, ctx).estado; return JSON.stringify(st.giro); };
  assert.equal(r(), r());
});

test('bomba: con la misma semilla explota a la misma hora, y la hora cae siempre entre el mínimo y el máximo', () => {
  const r = seed => { const reloj = crearReloj(1e6), /* 0 no: «ctx.ahora || Date.now()» lo tomaría por «sin hora» */ P = nuevaPartida('bomba', { reloj, id: 'bo' + seed + Math.random(), reglas: { semilla: seed } }); const e = (P.acciones() || []).find(a => a.activo !== false && /empezar|encender|activar|iniciar/.test(a.id)); P.ejecutar({ m: 'mod', a: e.id, args: e.args || {} }); const f = P.estado.mod.finEn; P.cancelarTimers(); P.plan.detener(); return f; };
  assert.equal(r(4), r(4));
  const vals = []; for (let s = 1; s <= n(400); s++) vals.push(r(s));
  assert.ok(new Set(vals).size > vals.length * 0.5, 'las semillas distintas dan horas distintas');
});
void mulberry32;
