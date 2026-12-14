// node --test: validarTransicion, migración, cuantización, curvas y compilador de transiciones (todo puro, sin DOM)
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../web/transicion-esquema');

const base = () => ({
  id: 'tr_a', nombre: 'Prueba', tipo: 'escena', duracionTotal: 1000, fps: 50,
  pistas: [{ id: 'p_1', tipo: 'visual', nombre: 'Todo', objetivo: 'mundo' }],
  keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'opacidad', valor: 0, easing: 'linear' }, { pistaId: 'p_1', tiempoMs: 1000, propiedad: 'opacidad', valor: 1 }],
  eventosMezclador: [], eventosAudio: []
});

test('validarTransicion acepta una transición correcta', () => {
  const r = E.validarTransicion(base());
  assert.equal(r.ok, true); assert.deepEqual(r.errores, []);
});

test('validarTransicion rechaza lo que pide el formato', () => {
  const casos = [
    [d => { d.keyframes[0].tiempoMs = 1200; }, /fuera de 0–1000/],
    [d => { d.keyframes[0].tiempoMs = -1; }, /fuera de 0–1000/],
    [d => { d.keyframes[0].pistaId = 'p_no'; }, /pista que no existe/],
    [d => { d.keyframes[0].propiedad = 'width'; }, /no permitida/],
    [d => { d.keyframes[0].easing = 'cubic-bezier(2,0,1,1)'; }, /Curva mal escrita/],
    [d => { d.keyframes[0].easing = 'rebota'; }, /Curva mal escrita/],
    [d => { d.duracionTotal = 30001; d.keyframes[1].tiempoMs = 30001; }, /máximo son 30000/],
    [d => { d.tipo = 'directo'; }, /punto de corte/],
    [d => { d.pistas[0].objetivo = 'selector'; d.pistas[0].selectorDOM = '<script>'; }, /selector no válido/],
    [d => { d.eventosMezclador.push({ tiempoMs: 5000, funcion: 'Cut' }); }, /Corte de mezclador/],
    [d => { d.fps = 24; }, /fps 24/]
  ];
  for (const [cambiar, msg] of casos) {
    const d = base(); cambiar(d); const r = E.validarTransicion(d);
    assert.equal(r.ok, false, String(msg)); assert.ok(r.errores.some(e => msg.test(e)), `${msg} en ${JSON.stringify(r.errores)}`);
  }
});

test('validarTransicion no modifica lo que recibe (pura)', () => {
  const d = base(), antes = JSON.stringify(d); E.validarTransicion(d); assert.equal(JSON.stringify(d), antes);
});

test('avisos: no acelerado por GPU, stinger sin cortes, cortes fuera del punto de corte', () => {
  const d = base(); d.keyframes.push({ pistaId: 'p_1', tiempoMs: 0, propiedad: 'recorte', valor: 0 }); d.tipo = 'directo'; d.puntoDeCorteMs = 500;
  let r = E.validarTransicion(d); assert.ok(r.ok); assert.ok(r.avisos.some(a => /tarjeta gráfica/.test(a))); assert.ok(r.avisos.some(a => /no tiene cortes/.test(a)));
  d.eventosMezclador.push({ tiempoMs: 700, plataforma: 'vmix', funcion: 'Cut' }); r = E.validarTransicion(d); assert.ok(r.avisos.some(a => /fuera del punto de corte/.test(a)));
});

test('cuantizar ajusta a la rejilla de fotogramas', () => {
  assert.equal(E.cuantizar(29, 50), 20); assert.equal(E.cuantizar(31, 50), 40); assert.equal(E.cuantizar(1000, 50), 1000);
  assert.equal(E.cuantizar(17, 30), 33); assert.equal(E.cuantizar(16, 30), 0); assert.equal(E.cuantizar(17, 60), 17); assert.equal(E.cuantizar(50, 25), 40);
});

test('normalizar cuantiza, recorta, pone IDs con prefijo y deja una definición válida', () => {
  const d = base(); delete d.id; d.keyframes[0].tiempoMs = 9; d.keyframes.push({ pistaId: 'p_1', tiempoMs: 2000, propiedad: 'x', valor: 99999 });
  const n = E.normalizar(d);
  assert.match(n.id, /^tr_[0-9a-z]{6,}/); assert.equal(n.schema, 1);
  assert.deepEqual(n.keyframes.map(k => [k.tiempoMs, k.propiedad, k.valor]), [[0, 'opacidad', 0], [1000, 'opacidad', 1], [1000, 'x', 4000]]);
  assert.ok(n.keyframes.every(k => /^k_/.test(k.id)));
  assert.equal(E.validarTransicion(n).ok, true);
  const s = E.normalizar(Object.assign(base(), { tipo: 'directo' })); assert.equal(s.puntoDeCorteMs, 500, 'un stinger sin punto de corte lo recibe a la mitad');
});

test('migrarTransicion lleva una 3.14 (sin schema) al formato actual sin perder datos', () => {
  const vieja = { id: 'trx1', nombre: 'Vieja', duracionTotal: 800, pistas: [], keyframes: [], eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:ding', fadeMs: 300 }] };
  const m = E.migrarTransicion(vieja);
  assert.equal(m.schema, 1); assert.equal(m.alAbortar, 'saltarAlFinal'); assert.equal(m.fps, 50);
  assert.equal(m.eventosAudio[0].fadeInMs, 300); assert.equal('fadeMs' in m.eventosAudio[0], false);
  assert.equal(vieja.schema, undefined, 'no toca el original');
  assert.equal(E.normalizar(vieja).eventosAudio[0].fadeInMs, 300);
});

test('curvas: lineal, bézier con rebote y escalones', () => {
  assert.equal(E.evaluarEasing('linear')(0.3), 0.3);
  const ei = E.evaluarEasing('ease-in-out'); assert.ok(Math.abs(ei(0.5) - 0.5) < 1e-3); assert.ok(ei(0.25) < 0.25);
  const rebote = E.evaluarEasing('cubic-bezier(0.34,1.56,0.64,1)'); assert.ok(Math.max(...[0.5, 0.6, 0.7, 0.8].map(rebote)) > 1, 'se pasa de 1');
  const st = E.evaluarEasing('steps(4,jump-end)'); assert.deepEqual([0, 0.24, 0.26, 0.99, 1].map(st), [0, 0, 0.25, 0.75, 1]);
  assert.equal(E.easingOk('steps(3, jump-start)'), 'steps(3,jump-start)'); assert.equal(E.easingOk('nada'), 'linear');
});

test('valorEn interpola con la curva del tramo que sale de cada fotograma', () => {
  const ks = [{ tiempoMs: 0, valor: 0, easing: 'linear' }, { tiempoMs: 100, valor: 10, easing: 'steps(2,jump-end)' }, { tiempoMs: 300, valor: 30 }];
  assert.equal(E.valorEn(ks, -5, 99), 0); assert.equal(E.valorEn(ks, 50, 99), 5); assert.equal(E.valorEn(ks, 150, 99), 10); assert.equal(E.valorEn(ks, 250, 99), 20); assert.equal(E.valorEn(ks, 999, 99), 30);
  assert.equal(E.valorEn([], 10, 7), 7);
});

test('compilador: transform en orden translate → rotate → scale, muestreado al fotograma', () => {
  const d = E.normalizar({ duracionTotal: 100, fps: 50, pistas: [{ id: 'p_1', objetivo: 'mundo' }], keyframes: [
    { pistaId: 'p_1', tiempoMs: 0, propiedad: 'x', valor: 100 }, { pistaId: 'p_1', tiempoMs: 100, propiedad: 'x', valor: 0, easing: 'linear' },
    { pistaId: 'p_1', tiempoMs: 0, propiedad: 'giro', valor: 90 }, { pistaId: 'p_1', tiempoMs: 0, propiedad: 'escala', valor: 2 }, { pistaId: 'p_1', tiempoMs: 0, propiedad: 'escalaY', valor: 0.5 },
    { pistaId: 'p_1', tiempoMs: 0, propiedad: 'opacidad', valor: 0, easing: 'ease-out' }, { pistaId: 'p_1', tiempoMs: 100, propiedad: 'opacidad', valor: 1 }] });
  d.keyframes.find(k => k.propiedad === 'x' && k.tiempoMs === 0).easing = 'linear';
  const C = E.compilar(d), A = C.pistas[0].anims, tr = A.find(a => a.prop === 'transform'), op = A.find(a => a.prop === 'opacidad');
  assert.deepEqual(tr.frames.map(f => f.offset), [0, 0.2, 0.4, 0.6, 0.8, 1], 'una muestra por fotograma (20 ms)');
  assert.equal(tr.frames[0].transform, 'translate(100px, 0px) rotate(90deg) scale(2, 1)');
  assert.equal(tr.frames[2].transform, 'translate(60px, 0px) rotate(90deg) scale(2, 1)');
  assert.match(tr.frames[0].transform, /^translate\(.*\) rotate\(.*\) scale\(.*\)$/);
  assert.deepEqual(op.frames.map(f => [f.offset, f.opacity, f.easing]), [[0, 0, 'ease-out'], [1, 1, 'linear']], 'el easing va en el fotograma del que sale el tramo');
  // escala 2 × escalaY 0.5 = 1 en vertical
  assert.ok(tr.frames.every(f => /scale\(2, 1\)/.test(f.transform)));
});

test('compilador: pistas silenciadas fuera, fotogramas rellenos al principio y al final, barrido por dirección', () => {
  const d = E.normalizar({ duracionTotal: 1000, pistas: [{ id: 'p_a', objetivo: 'capa', direccion: 'derecha' }, { id: 'p_b', objetivo: 'zona', silenciada: true }],
    keyframes: [{ pistaId: 'p_a', tiempoMs: 200, propiedad: 'recorte', valor: 0 }, { pistaId: 'p_a', tiempoMs: 600, propiedad: 'recorte', valor: 100 }, { pistaId: 'p_b', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }] });
  const C = E.compilar(d); assert.equal(C.pistas.length, 1, 'la silenciada no se compila');
  const fr = C.pistas[0].anims[0].frames;
  assert.deepEqual(fr.map(f => f.offset), [0, 0.2, 0.6, 1]);
  assert.equal(fr[0].clipPath, 'inset(0% 0% 0% 100%)'); assert.equal(fr[3].clipPath, 'inset(0% 0% 0% 0%)');
  assert.equal(E.recorteCss(50, 'centro'), 'inset(25% 25% 25% 25%)');
});

test('las cinco plantillas de partida son válidas', () => {
  for (const t of E.plantillas()) { const r = E.validarTransicion(t); assert.equal(r.ok, true, `${t.nombre}: ${r.errores}`); }
});
