'use strict';
// Fase 4.1 · Modelo de transiciones en sus extremos: 0 y 5000 fotogramas clave, mismo instante, tiempos fuera de
// rango, propiedades fuera de la lista blanca, curvas mal escritas, cuantización a 25/30/50/60 fps, migración y
// fuzzing de normalizar (nunca lanza, su salida siempre es válida y compila, y es idempotente).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../web/transicion-esquema');

const base = (extra = {}) => Object.assign({ duracionTotal: 1000, fps: 50, pistas: [{ id: 'p1', tipo: 'visual', objetivo: 'mundo', nombre: 'Mundo' }], keyframes: [] }, extra);
const kf = (tiempoMs, propiedad = 'opacidad', valor = 1, easing = 'linear', pistaId = 'p1') => ({ pistaId, tiempoMs, propiedad, valor, easing });
// Generador determinista (mulberry32) para el fuzzing
const azar = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

test('0 fotogramas clave: válida, con aviso, y el compilador no genera nada', () => {
  const r = E.validarTransicion(base());
  assert.ok(r.ok); assert.ok(r.avisos.some(a => /no tiene fotogramas/.test(a)));
  assert.deepEqual(E.compilar(E.normalizar(base())).pistas, []);
  const vacia = E.normalizar({}); assert.ok(E.validarTransicion(vacia).ok, 'una definición vacía se normaliza a algo válido');
});

test('5000 fotogramas clave: se valida en < 50 ms y normalizar deja el máximo (2000) sin lanzar', () => {
  const props = ['opacidad', 'x', 'y', 'giro'], kfs = [];
  for (let i = 0; i < 5000; i++) kfs.push(kf((Math.floor(i / 4) % 1500) * 20, props[i % 4], i % 7));
  const d = base({ duracionTotal: 30000, keyframes: kfs });
  let t = performance.now(); const r = E.validarTransicion(d); const ms = performance.now() - t;
  assert.ok(r.ok); assert.ok(ms < 50, `validar tardó ${ms.toFixed(1)} ms`);
  t = performance.now(); const n = E.normalizar(d); const msN = performance.now() - t;
  assert.equal(n.keyframes.length, E.LIMITES.keyframes); assert.ok(msN < 200, `normalizar tardó ${msN.toFixed(1)} ms`);
  t = performance.now(); const c = E.compilar(n); const msC = performance.now() - t;
  assert.ok(c.pistas[0].anims.length >= 2); assert.ok(msC < 300, `compilar tardó ${msC.toFixed(1)} ms`);
});

test('PL-028: pasar de los límites (2000 fotogramas, 50 pistas, 120 eventos) no da ni error ni aviso', { todo: 'PL-028 abierto' }, () => {
  const kfs = Array.from({ length: 2500 }, (_, i) => kf((i % 1500) * 20, i < 1500 ? 'opacidad' : 'x', 1));
  const r = E.validarTransicion(base({ duracionTotal: 30000, keyframes: kfs }));
  assert.ok(r.errores.length || r.avisos.some(a => /2000|límite|máximo/i.test(a)), 'debería avisar de que se perderán 500 fotogramas al guardar');
});

test('fotogramas en el mismo instante: se queda el primero, siempre el mismo', () => {
  const d = base({ keyframes: [kf(500, 'opacidad', 0.2), kf(500, 'opacidad', 0.9), kf(505, 'opacidad', 0.5)] }); // 505 → 500 a 50 fps
  assert.ok(E.validarTransicion(d).ok);
  const n = E.normalizar(d); const en500 = n.keyframes.filter(k => k.tiempoMs === 500);
  assert.equal(en500.length, 1); assert.equal(en500[0].valor, 0.2);
  assert.deepEqual(E.normalizar(d).keyframes.map(k => k.valor), n.keyframes.map(k => k.valor));
});

test('tiempos fuera de rango o que no son números: error', () => {
  for (const t of [-1, 1001, NaN, Infinity, -Infinity, '12abc', undefined, {}, [1, 2]]) {
    const r = E.validarTransicion(base({ keyframes: [kf(t)] }));
    assert.equal(r.ok, false, `tiempo ${String(t)}`); assert.ok(r.errores.some(e => /fuera de/.test(e)));
  }
  for (const [campo, lista] of [['eventosMezclador', [{ tiempoMs: 2000, plataforma: 'vmix', funcion: 'Cut' }]], ['eventosAudio', [{ tiempoMs: -5, sonidoId: 'synth:whoosh' }]], ['marcadores', [{ tiempoMs: 'x' }]]])
    assert.equal(E.validarTransicion(base({ [campo]: lista })).ok, false, campo);
  assert.equal(E.validarTransicion(base({ duracionTotal: 30001 })).ok, false);
  assert.equal(E.validarTransicion(base({ duracionTotal: -1 })).ok, false);
  assert.equal(E.validarTransicion(base({ fps: 24 })).ok, false);
  assert.equal(E.validarTransicion(base({ tipo: 'directo' })).ok, false, 'stinger sin punto de corte');
  assert.equal(E.validarTransicion(base({ puntoDeCorteMs: 1500 })).ok, false);
  // normalizar lo deja dentro (no rechaza: el guardado automático no puede caerse)
  const n = E.normalizar(base({ keyframes: [kf(-50), kf(99999)], duracionTotal: 99999 }));
  assert.ok(E.validarTransicion(n).ok); assert.equal(n.duracionTotal, 30000);
});

test('propiedades fuera de la lista blanca: error', () => {
  for (const p of ['width', 'left', 'transform', 'background', 'innerHTML', '', null, 42])
    assert.equal(E.validarTransicion(base({ keyframes: [kf(0, p)] })).ok, false, String(p));
  assert.equal(E.validarTransicion(base({ pistas: [{ id: 'p1', objetivo: 'body' }] })).ok, false);
  assert.equal(E.validarTransicion(base({ pistas: [{ id: 'p1', objetivo: 'selector', selectorDOM: '<img onerror=x>' }] })).ok, false);
});

test('PL-027: los nombres heredados de Object (__proto__, constructor, toString…) no pasan como propiedad', { todo: 'PL-027 abierto' }, () => {
  for (const p of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    const d = base({ keyframes: [kf(0, p), kf(500)] });
    assert.equal(E.validarTransicion(d).ok, false, `${p} se acepta`);
    assert.doesNotThrow(() => E.compilar(E.normalizar(d)), `${p}: el compilador lanza y la transición entera se pierde`);
  }
});

test('curvas mal escritas: error; las válidas se aceptan', () => {
  const malas = ['cubic-bezier(2,0,0,1)', 'cubic-bezier(0,0,1)', 'cubic-bezier(0,NaN,1,1)', 'cubic-bezier(-0.1,0,1,1)', 'cubic-bezier(0,99,1,1)', 'steps(0)', 'steps(1,jump-none)', 'steps(1000)', 'steps(3,medio)',
    'url(x)', 'ease-in;color:red', 'var(--x)', 'linear(0, 1)', 'spring', 'ease-inout'];
  for (const e of malas) assert.equal(E.validarTransicion(base({ keyframes: [kf(0, 'opacidad', 1, e)] })).ok, false, e);
  const buenas = ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'cubic-bezier(0.34, 1.56, 0.64, 1)', 'cubic-bezier(0,-2,1,3)', 'steps(6,jump-end)', 'steps(4)', 'steps(2,jump-none)', 'steps(3,start)'];
  for (const e of buenas) assert.ok(E.validarTransicion(base({ keyframes: [kf(0, 'opacidad', 1, e)] })).ok, e);
  assert.equal(E.normalizar(base({ keyframes: [kf(0, 'opacidad', 1, 'url(x)')] })).keyframes[0].easing, 'linear');
});

test('cuantización: con 25, 30, 50 y 60 fps todos los tiempos caen en la rejilla (± 0,5 ms)', () => {
  const r = azar(7);
  for (const fps of [25, 30, 50, 60]) {
    const f = 1000 / fps, kfs = Array.from({ length: 300 }, (_, i) => kf(r() * 5000, ['opacidad', 'x', 'giro'][i % 3], r()));
    const n = E.normalizar(base({ fps, duracionTotal: 5000 + r() * 37, keyframes: kfs, puntoDeCorteMs: r() * 5000, tipo: 'directo',
      eventosMezclador: [{ tiempoMs: r() * 5000, plataforma: 'vmix', funcion: 'Cut' }], eventosAudio: [{ tiempoMs: r() * 5000, sonidoId: 'synth:whoosh' }], marcadores: [{ tiempoMs: r() * 5000 }] }));
    const tiempos = [n.duracionTotal, n.puntoDeCorteMs, ...n.keyframes.map(k => k.tiempoMs), ...n.eventosMezclador.map(e => e.tiempoMs), ...n.eventosAudio.map(e => e.tiempoMs), ...n.marcadores.map(m => m.tiempoMs)];
    for (const t of tiempos) { const d = Math.abs(t - Math.round(t / f) * f); assert.ok(d <= 0.5, `${fps} fps: ${t} ms está a ${d.toFixed(2)} ms de su fotograma`); }
    assert.ok(Number.isInteger(n.duracionTotal));
    // El compilador muestrea a esa rejilla
    const c = E.compilar(Object.assign({}, n, { keyframes: n.keyframes.filter(k => k.propiedad === 'x') }));
    const offs = c.pistas[0].anims[0].frames.map(fr => fr.offset * n.duracionTotal);
    for (let i = 1; i < offs.length; i++) assert.ok(offs[i] - offs[i - 1] <= f + 1, `${fps} fps: hueco de ${(offs[i] - offs[i - 1]).toFixed(1)} ms entre muestras`);
  }
});

test('migración: una 3.14 (sin schema) llega al formato actual; migrar dos veces no cambia nada', () => {
  const vieja = { id: 'tr_vieja', nombre: 'Vieja', duracionTotal: 800, pistas: [{ id: 'p1', objetivo: 'mundo' }], keyframes: [kf(0), kf(800, 'opacidad', 0)], eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:whoosh', fadeMs: 120 }] };
  const m = E.migrarTransicion(vieja);
  assert.equal(m.schema, E.SCHEMA); assert.equal(m.eventosAudio[0].fadeInMs, 120); assert.equal(m.eventosAudio[0].fadeMs, undefined); assert.equal(m.fps, 50); assert.equal(m.alAbortar, 'saltarAlFinal');
  assert.deepEqual(E.migrarTransicion(m), m); assert.equal(vieja.schema, undefined, 'pura');
  const n = E.normalizar(vieja); assert.equal(n.eventosAudio[0].fadeInMs, 120); assert.ok(E.validarTransicion(n).ok);
});

test('fuzzing de normalizar (3000 definiciones basura): nunca lanza, lo que sale es válido, compila y es idempotente', () => {
  const r = azar(Number(process.env.PLATOLIVE_FUZZ_SEMILLA) || 11), uno = a => a[Math.floor(r() * a.length)];
  const raros = [null, undefined, NaN, -1, 0, 1e9, '', 'x', '<b>', {}, [], true, '50', -0, Infinity];
  const valor = () => r() < 0.3 ? uno(raros) : r() < 0.5 ? r() * 9000 - 1000 : r() * 2;
  const props = Object.keys(E.PROPIEDADES).concat(['width', 'left', null]); // sin los nombres de PL-027
  const N = Number(process.env.PLATOLIVE_RAPIDO) ? 600 : 3000;
  for (let i = 0; i < N; i++) {
    const nP = Math.floor(r() * 4), pistas = Array.from({ length: nP }, (_, j) => r() < 0.1 ? uno(raros) : { id: r() < 0.9 ? 'p' + j : uno(raros), tipo: uno(['visual', 'audio', 'mezclador', 'x', undefined]), objetivo: uno(Object.keys(E.OBJETIVOS).concat(['x', undefined])), selectorDOM: uno(['.a', '', '<x>', undefined]), capa: r() < 0.5 ? { color: uno(['#ff0000', 'rojo', 3]), texto: uno(['Hola', '<b>x</b>', undefined]) } : uno(raros), direccion: uno(E.DIRECCIONES.concat(['x'])) });
    const d = r() < 0.03 ? uno(raros) : {
      id: r() < 0.8 ? 'tr_' + i : uno(raros), nombre: uno(['T', '', '<script>', undefined, 5]), tipo: uno(['escena', 'elemento', 'directo', 'x', undefined]), fps: uno([25, 30, 50, 60, 24, '50', undefined]),
      duracionTotal: valor(), puntoDeCorteMs: valor(), alAcabar: uno(['limpiar', 'mantener', 'x']), alAbortar: uno(E.ABORTAR.concat(['x', undefined])), interrumpible: uno([true, false, 'no', undefined]), etiquetas: r() < 0.5 ? ['A', 'a', ' b ', 3, null] : uno(raros), schema: uno([1, undefined, 0, 99]),
      pistas, keyframes: Array.from({ length: Math.floor(r() * 30) }, () => r() < 0.05 ? uno(raros) : { pistaId: 'p' + Math.floor(r() * 4), tiempoMs: valor(), propiedad: uno(props), valor: r() < 0.2 ? uno(['#00ff00', 'x', null]) : valor(), easing: uno(['linear', 'ease', 'steps(3)', 'cubic-bezier(0,2,1,-1)', 'basura', undefined]) }),
      eventosMezclador: Array.from({ length: Math.floor(r() * 4) }, () => ({ tiempoMs: valor(), plataforma: uno(['vmix', 'obs', 'x']), funcion: uno(['Cut', 'escena', 'a b;c', '', undefined]), input: uno(['1', undefined]) })),
      eventosAudio: Array.from({ length: Math.floor(r() * 3) }, () => ({ tiempoMs: valor(), sonidoId: uno(['synth:whoosh', 'rec:abc', 'http://x', undefined]), volumen: valor(), fadeInMs: valor(), pan: valor() })),
      marcadores: r() < 0.5 ? [{ tiempoMs: valor(), nombre: 'M' }, null] : uno(raros)
    };
    let n;
    assert.doesNotThrow(() => { n = E.normalizar(d); }, `normalizar lanza con la definición ${i}`);
    if (n === null) { assert.ok(!d || typeof d !== 'object'); continue; }
    // Lo único que normalizar deja inválido a propósito: una pista de selector sin selector (el editor lo enseña como error
    // mientras se escribe; en la salida esa pista se salta con un aviso)
    const v = E.validarTransicion(n), errs = v.errores.filter(e => !/selector no válido/.test(e));
    assert.ok(!errs.length, `definición ${i}: normalizada pero inválida: ${errs.join('; ')}`);
    assert.doesNotThrow(() => E.compilar(n), `compilar lanza con la definición ${i}`);
    assert.deepEqual(E.normalizar(n), n, `definición ${i}: normalizar no es idempotente`);
  }
});

test('los puntos de corte de las plantillas de stinger caen con la pantalla tapada del todo', () => {
  for (const d of E.plantillas().filter(p => p.tipo === 'directo')) {
    const kfs = p => d.keyframes.filter(k => k.propiedad === p).sort((a, b) => a.tiempoMs - b.tiempoMs);
    const f = 1000 / d.fps;
    for (const t of [d.puntoDeCorteMs - f, d.puntoDeCorteMs, d.puntoDeCorteMs + f]) {
      assert.equal(E.valorEn(kfs('recorte'), t, 100), 100, `«${d.nombre}» no tapa del todo a ${t} ms (corte en ${d.puntoDeCorteMs})`);
      assert.ok(E.valorEn(kfs('opacidad'), t, 1) >= 1);
    }
  }
});

test('PL-029: un stinger cuyo punto de corte no está tapado no da ni aviso', { todo: 'PL-029 abierto' }, () => {
  const d = E.normalizar({ tipo: 'directo', duracionTotal: 1000, puntoDeCorteMs: 100, pistas: [{ id: 'p1', objetivo: 'capa', capa: { color: '#000000' } }],
    keyframes: [kf(0, 'recorte', 0), kf(500, 'recorte', 100), kf(1000, 'recorte', 0)], eventosMezclador: [{ tiempoMs: 100, plataforma: 'vmix', funcion: 'Cut' }] });
  const r = E.validarTransicion(d);
  assert.ok(r.avisos.some(a => /tapa|cubre|corte/i.test(a) && !/fuera del punto/.test(a)), 'el corte (a 100 ms) se vería: la capa solo cubre el 20 %');
});
