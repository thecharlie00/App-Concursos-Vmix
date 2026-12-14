'use strict';
// Fase 4.1 · El compilador de transiciones contra el navegador de verdad: se compilan definiciones al azar (todas las
// propiedades, todas las curvas, 25/30/50/60 fps), se ponen en un elemento con element.animate() como hace la salida,
// y en instantes que NO caen en la rejilla se compara getComputedStyle con el valor calculado de forma independiente:
//  - opacity, filter y clip-path: WAAPI aplica la curva de cada tramo; debe coincidir con evaluarEasing (± 0,002).
//  - transform: se compone a mano translate → rotate → scale con DOMMatrix desde los valores de cada propiedad. Como
//    el compilador muestrea al fotograma, el error admitido es lo que se mueve el elemento en ese fotograma.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { abrirNavegador } = require('../utilidades/cdp');

const ESQUEMA = fs.readFileSync(path.join(__dirname, '../../web/transicion-esquema.js'), 'utf8');

const PRUEBA = (semilla, n) => `(() => {
  const E = window.PLTE; let s = ${semilla};
  const r = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const uno = a => a[Math.floor(r() * a.length)];
  const curvas = E.EASINGS.map(e => e[0]).concat(['ease', 'cubic-bezier(0.36,0,0.66,-0.56)', 'steps(3,jump-start)', 'steps(4,jump-both)', 'steps(3,jump-none)']);
  const props = ['opacidad', 'x', 'y', 'giro', 'escala', 'escalaX', 'escalaY', 'desenfoque', 'recorte'];
  const fallos = []; let comparaciones = 0, peorT = 0;
  for (let i = 0; i < ${n}; i++) {
    const fps = uno(E.FPS_VALIDOS), D = 400 + Math.floor(r() * 2600), kfs = [];
    const usar = props.filter(() => r() < 0.55); if (!usar.length) usar.push('x');
    for (const p of usar) { const P = E.PROPIEDADES[p], k = 2 + Math.floor(r() * 4);
      for (let j = 0; j < k; j++) kfs.push({ pistaId: 'p1', tiempoMs: j === 0 && r() < 0.5 ? 0 : r() * D, propiedad: p, valor: P.min + r() * Math.min(P.max - P.min, p === 'giro' ? 720 : p === 'x' || p === 'y' ? 1600 : P.max - P.min), easing: uno(curvas) }); }
    const def = E.normalizar({ id: 'tr_c' + i, duracionTotal: D, fps, pistas: [{ id: 'p1', objetivo: 'mundo', direccion: uno(E.DIRECCIONES) }], keyframes: kfs });
    const C = E.compilar(def), el = document.createElement('div'); el.style.cssText = 'position:absolute;width:100px;height:100px;background:red'; document.body.appendChild(el);
    const an = C.pistas[0].anims.map(a => { const x = el.animate(a.frames, { duration: Math.max(1, C.D), fill: 'both', easing: 'linear' }); x.pause(); return x; });
    const porProp = {}; def.keyframes.forEach(k => (porProp[k.propiedad] = porProp[k.propiedad] || []).push(k));
    const V = (p, t) => E.valorEn(porProp[p], t, E.PROPIEDADES[p].def);
    const M = t => new DOMMatrix().translate(V('x', t), V('y', t)).rotate(V('giro', t)).scale(V('escala', t) * V('escalaX', t), V('escala', t) * V('escalaY', t));
    const f = 1000 / def.fps;
    for (let q = 0; q < 10; q++) {
      const t = Math.min(def.duracionTotal, (q + 0.37) / 10 * def.duracionTotal); // casi nunca en la rejilla
      an.forEach(a => { a.currentTime = t; });
      const cs = getComputedStyle(el), dif = (a, b, tol, que) => { comparaciones++; if (!(Math.abs(a - b) <= tol)) fallos.push({ i, fps, t: Math.round(t), que, navegador: a, calculado: b, tol }); };
      const c01 = v => Math.min(1, Math.max(0, v)), c100 = v => Math.min(100, Math.max(0, v)); // lo que se ve: CSS recorta opacidad a 0–1 y un inset a 0–100 %
      if (porProp.opacidad) dif(Number(cs.opacity), c01(V('opacidad', t)), 0.002, 'opacidad');
      if (porProp.desenfoque) dif(Number((/blur\\(([-\\d.e]+)px\\)/.exec(cs.filter) || [])[1]), Math.max(0, V('desenfoque', t)), 0.05, 'desenfoque'); // un rebote por debajo de 0 se ve como 0
      if (porProp.recorte) { const esp = (E.recorteCss(V('recorte', t), def.pistas[0].direccion).match(/[\\d.]+/g) || []).map(Number), nav = (cs.clipPath.match(/-?[\\d.]+/g) || []).map(Number).map(c100);
        // Chrome abrevia inset() como margin: (a) (a b) (a b c) (a b c d)
        const [A, B = A, C = A, Dd = B] = nav, tam = [A, B, C, Dd];
        for (let z = 0; z < 4; z++) dif(tam[z], esp[z], 0.05, 'recorte[' + z + '] ' + cs.clipPath); }
      if (['x', 'y', 'giro', 'escala', 'escalaX', 'escalaY'].some(p => porProp[p])) {
        // Entre dos muestras, WAAPI interpola cada función (translate, rotate, scale) en lineal: se recalcula aquí con
        // los valores de cada propiedad en esas dos muestras y se compone a mano. Así se prueba el orden de composición
        // y los valores sin fiarse del texto que genera el compilador (que podría girar al revés en giros rápidos).
        const S = C.pistas[0].anims.find(a => a.prop === 'transform').frames.map(fr => Math.round(fr.offset * C.D * 1e6) / 1e6); // sin el error de coma flotante del offset (379,9999… → 380)
        let k = S.findIndex(x => x >= t); if (k <= 0) k = 1; const s0 = S[k - 1], s1 = S[k], u = s1 > s0 ? (t - s0) / (s1 - s0) : 0;
        const L = g => g(s0) + (g(s1) - g(s0)) * u, P = p => t => V(p, t);
        // la escala general multiplica a la horizontal y a la vertical: lo que se interpola es el producto
        const esp = new DOMMatrix().translate(L(P('x')), L(P('y'))).rotate(L(P('giro'))).scale(L(t => V('escala', t) * V('escalaX', t)), L(t => V('escala', t) * V('escalaY', t)));
        const nav = new DOMMatrix(cs.transform === 'none' ? undefined : cs.transform);
        for (const c of ['a', 'b', 'c', 'd', 'e', 'f']) dif(nav[c], esp[c], c === 'e' || c === 'f' ? 0.02 : 2e-3 * Math.max(1, Math.abs(esp[c])), 'transform.' + c);
        // Y cada muestra está a lo sumo un fotograma (más el redondeo al ms) de la anterior
        for (let z = 1; z < S.length; z++) if (S[z] - S[z - 1] > f + 1) fallos.push({ i, fps, que: 'hueco entre muestras', de: S[z - 1], a: S[z] });
      }
    }
    an.forEach(a => a.cancel()); el.remove();
  }
  return { fallos: fallos.slice(0, 12), nFallos: fallos.length, comparaciones };
})()`;

test('compilador = navegador: opacidad, desenfoque, barrido y transform en 10 instantes de 120 transiciones al azar', { timeout: 120e3 }, async () => {
  const nav = await abrirNavegador();
  try {
    const pg = await nav.pagina('about:blank', { ancho: 800, alto: 600 });
    await pg.evaluar(ESQUEMA + ';1');
    const semilla = Number(process.env.PLATOLIVE_FUZZ_SEMILLA) || 5, n = Number(process.env.PLATOLIVE_RAPIDO) ? 30 : 120;
    const r = await pg.evaluar(PRUEBA(semilla, n));
    console.log(`  ${r.comparaciones} comparaciones, ${r.nFallos} fuera de tolerancia`);
    assert.equal(r.nFallos, 0, JSON.stringify(r.fallos, null, 1));
    assert.ok(r.comparaciones > n * 10);
    // El orden de composición no es conmutativo: con giro y traslación a la vez, cambiar el orden daría otra matriz
    const orden = await pg.evaluar(`(() => { const E = window.PLTE; const d = E.normalizar({ duracionTotal: 1000, pistas: [{ id: 'p1', objetivo: 'mundo' }], keyframes: [{ pistaId: 'p1', tiempoMs: 0, propiedad: 'x', valor: 300 }, { pistaId: 'p1', tiempoMs: 0, propiedad: 'giro', valor: 90 }, { pistaId: 'p1', tiempoMs: 0, propiedad: 'escalaX', valor: 2 }] });
      const el = document.createElement('div'); document.body.appendChild(el); const a = el.animate(E.compilar(d).pistas[0].anims[0].frames, { duration: 1000, fill: 'both' }); a.pause(); a.currentTime = 500;
      const m = new DOMMatrix(getComputedStyle(el).transform), bien = new DOMMatrix().translate(300, 0).rotate(90).scale(2, 1), mal = new DOMMatrix().scale(2, 1).rotate(90).translate(300, 0);
      return { e: m.e, bienE: bien.e, malE: mal.e, f: m.f, bienF: bien.f, malF: mal.f }; })()`);
    assert.ok(Math.abs(orden.e - orden.bienE) < 0.01 && Math.abs(orden.f - orden.bienF) < 0.01, JSON.stringify(orden));
    assert.ok(Math.abs(orden.f - orden.malF) > 100, 'la prueba distingue el orden');
  } finally { await nav.cerrar(); }
});
