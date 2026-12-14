'use strict';
// Fase 3.2 (y 7: reloj del PC de la salida desfasado) · Dos salidas en dos Chrome distintos, una con el reloj del
// sistema adelantado 10 minutos: mismo estado, misma hora y el mismo giro de la ruleta al mismo tiempo (± 1 fotograma).
// Mide con marcas de tiempo absolutas (performance.timeOrigin + performance.now(), que no depende de Date).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');

const FOTOGRAMA = 1000 / 50; // 20 ms a 50 fps (el más exigente de los habituales en realización europea)
const ADELANTO = 10 * 60 * 1000;
const pct = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)]; };
const MARCAS = `(() => { window.__m = []; new MutationObserver(() => window.__m.push(performance.timeOrigin + performance.now())).observe(document.getElementById('stage'), { subtree: true, childList: true, attributes: true, characterData: true }); window.__ang = [];
  const f = () => { const g = document.querySelector('.rueda .giro'); if (g) { const m = /rotate\\(([-\\d.]+)\\)/.exec(g.getAttribute('transform') || ''); if (m) window.__ang.push([performance.timeOrigin + performance.now(), Number(m[1])]); } requestAnimationFrame(f); }; requestAnimationFrame(f); })()`;

test('dos salidas (una con el reloj adelantado 10 min) van sincronizadas', { timeout: 180e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); const navA = await abrirNavegador(), navB = await abrirNavegador();
  try {
    await S.post('/api/directo/cargar', { episodio: 'ep_ruleta' });
    const A = await navA.pagina(null, { ancho: 1280, alto: 720 }), B = await navB.pagina(null, { ancho: 1280, alto: 720 });
    await B.enviar('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const real = Date.now.bind(Date), Orig = Date; Date.now = () => real() + ${ADELANTO}; window.Date = class extends Orig { constructor(...a) { if (!a.length) super(real() + ${ADELANTO}); else super(...a); } static now() { return real() + ${ADELANTO}; } }; })();` });
    await A.navegar(S.base + '/salida/principal?mute=1'); await B.navegar(S.base + '/salida/principal?mute=1');
    assert.ok(Math.abs(await B.evaluar('Date.now()') - Date.now() - ADELANTO) < 2000, 'el reloj de B está adelantado');
    await espera(2500); await A.evaluar(MARCAS); await B.evaluar(MARCAS);

    // 1) Cada acción cambia las dos salidas casi a la vez
    const dif = [];
    for (let k = 0; k < 20; k++) {
      const t0 = performance.timeOrigin + performance.now();
      await S.post('/api/directo/accion', { m: 'puntos', j: k % 2, delta: 1 }); await espera(300);
      const [ma, mb] = [await A.evaluar('window.__m'), await B.evaluar('window.__m')];
      const a = ma.find(t => t >= t0), b = mb.find(t => t >= t0); if (a && b) dif.push(Math.abs(a - b));
    }
    assert.ok(dif.length >= 15, 'pocas medidas');
    // 2) La ruleta gira igual: se compara el ángulo de B con el de A en los mismos instantes (interpolando)
    await A.evaluar('window.__ang = []'); await B.evaluar('window.__ang = []');
    await S.post('/api/directo/accion', { m: 'mod', a: 'girar' });
    const giro = (await S.get('/api/directo/estado')).estado.mod.giro; await espera(8500);
    const [aa, ab] = [await A.evaluar('window.__ang'), await B.evaluar('window.__ang')];
    // Cada muestra dice qué hora del servidor creía tener esa salida al pintarla: se despeja de la curva del giro
    // (ease-out cuártica, salida.js `angulo`). La diferencia entre esa hora y la hora real de la muestra es el desfase.
    const horaImplicita = ang => { const e = (ang - giro.desde) / (giro.hasta - giro.desde); if (!(e > 0.02 && e < 0.9)) return null; return giro.inicio + (1 - Math.pow(1 - e, 1 / 4)) * giro.dur; };
    const desfase = L => L.map(([t, a]) => { const h = horaImplicita(a); return h == null ? null : h - t; }).filter(x => x != null);
    const da = desfase(aa), db = desfase(ab), med = L => pct(L, 50);
    const desfasesMs = db.map(x => Math.abs(x - med(da)));
    // 3) El crono marca lo mismo en las dos
    await S.post('/api/directo/accion', { m: 'crono', a: 'visible', v: true }); await S.post('/api/directo/accion', { m: 'crono', a: 'iniciar' }); await espera(3300);
    const ca = await A.evaluar(`(document.querySelector('.crono') || {}).textContent || ''`), cb = await B.evaluar(`(document.querySelector('.crono') || {}).textContent || ''`);
    const fin = (await S.get('/api/directo/estado')).estado.mod;
    console.log(`# acción → DOM entre salidas: p50 ${pct(dif, 50).toFixed(1)} ms · p99 ${pct(dif, 99).toFixed(1)} ms · ruleta: hora implícita A−real ${med(da).toFixed(1)} ms, B−real ${med(db).toFixed(1)} ms → diferencia ${(med(db) - med(da)).toFixed(1)} ms; dispersión p99 de B ${pct(desfasesMs, 99).toFixed(1)} ms (${da.length}/${db.length} muestras) · crono A «${ca.trim()}» B «${cb.trim()}»`);
    assert.ok(pct(dif, 99) <= FOTOGRAMA * 2, `cambio de estado: p99 ${pct(dif, 99).toFixed(1)} ms entre salidas`);
    assert.ok(da.length > 20 && db.length > 20, `pocas muestras del giro (${da.length}, ${db.length})`);
    assert.ok(Math.abs(med(db) - med(da)) <= FOTOGRAMA, `ruleta: la salida B va ${(med(db) - med(da)).toFixed(1)} ms desfasada de la A`);
    assert.equal(ca.trim(), cb.trim(), 'el crono marca lo mismo en las dos salidas');
    assert.ok(fin.resultado != null || fin.angulo != null);
    assert.deepEqual([...A.errores, ...B.errores], []);
  } finally { await navA.cerrar(); await navB.cerrar(); await S.parar(); S.borrar(); }
});
