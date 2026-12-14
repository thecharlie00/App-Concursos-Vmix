'use strict';
// Fase 4.2 · Transiciones en una salida de verdad (Chrome):
//  - una salida que se conecta a mitad de una transición entra en su punto (± 1 fotograma);
//  - cortar a mitad aplica alAbortar (saltarAlFinal, revertir, congelar);
//  - lanzar otra transición encima de una activa aplica la política de la primera (PL-030);
//  - reiniciar el servidor (kill -9) a mitad no deja capas repetidas ni animaciones a medias.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');

const D = 3000;
const capa = (id, alAbortar) => ({ id, nombre: id, tipo: 'escena', duracionTotal: D, alAcabar: 'mantener', alAbortar, pistas: [{ id: 'p_1', objetivo: 'capa', capa: { color: '#000000' } }],
  keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'opacidad', valor: 0, easing: 'linear' }, { pistaId: 'p_1', tiempoMs: D, propiedad: 'opacidad', valor: 1 }] });
const MODOS = ['saltarAlFinal', 'revertir', 'congelar'];
// Lo que se ve en la salida: capas de transición, su opacidad y las animaciones vivas
const VER = `(() => { const c = [...document.querySelectorAll('.tr-capa')]; const an = document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.classList && a.effect.target.classList.contains('tr-capa'));
  return { capas: c.length, opacidad: c.length ? Number(getComputedStyle(c[0]).opacity) : null, anims: an.length, corriendo: an.filter(a => a.playState === 'running').length, t: an.length ? an[0].currentTime : null, ahora: Date.now() }; })()`;

async function preparar(S) {
  await S.sembrar();
  const p = await S.get('/api/proyecto');
  p.transiciones = MODOS.map(m => capa('tr_' + m, m)).concat([{ id: 'tr_otra', nombre: 'Otra', tipo: 'elemento', duracionTotal: 600, pistas: [{ id: 'p_1', objetivo: 'marcador' }],
    keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'y', valor: 80 }, { pistaId: 'p_1', tiempoMs: 600, propiedad: 'y', valor: 0 }] }]);
  const r = await S.post('/api/proyecto', p, 'PUT'); assert.ok(r && !r.error, JSON.stringify(r));
  await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(400);
}
const lanzar = async (S, id) => { await S.get('/atajo/transicion/' + id); return (await S.get('/api/directo/estado')).estado.transicion; };
const limpiar = async (S, pg) => { await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await pg.esperarA(`!document.querySelector('.tr-capa')`, 5000); await espera(300); };

test('transiciones en la salida: entrar a mitad, alAbortar al cortar y al lanzar otra, y reinicio del servidor', { timeout: 240e3 }, async () => {
  const S = await arrancar(); const nav = await abrirNavegador(); let S2 = null;
  try {
    await preparar(S);
    const pg = await nav.pagina(null, { ancho: 1280, alto: 720 });

    // 1) Entrar a mitad: la transición ya lleva 1,2 s cuando se abre la salida
    const T = await lanzar(S, 'tr_congelar'); await espera(1200);
    await pg.navegar(S.base + '/salida/principal?mute=1');
    await pg.esperarA(`document.querySelector('.tr-capa') && document.getAnimations().length`, 8000); await espera(300);
    let v = await pg.evaluar(VER); const transcurrido = v.ahora - T.inicio;
    console.log(`  entra a mitad: animación en ${v.t.toFixed(1)} ms, servidor en ${transcurrido} ms (diferencia ${(v.t - transcurrido).toFixed(1)} ms)`);
    assert.equal(v.capas, 1); assert.ok(Math.abs(v.t - transcurrido) <= 20 + 15, `entra en ${v.t} ms y debería en ${transcurrido} ms`);
    assert.ok(Math.abs(v.opacidad - transcurrido / D) < 0.03, `opacidad ${v.opacidad}`);
    await espera(D); v = await pg.evaluar(VER);
    assert.deepEqual([v.capas, v.anims, v.opacidad], [1, 0, 1], 'al acabar se queda puesta («mantener») y sin animaciones vivas');
    await limpiar(S, pg);

    // 2) Cortar a mitad con cada política
    const esperado = { saltarAlFinal: o => o === 1, revertir: o => o === null, congelar: o => o > 0.28 && o < 0.42 };
    const tras = {};
    for (const modo of MODOS) {
      await lanzar(S, 'tr_' + modo); await espera(1100); await S.get('/atajo/transicion/cancelar'); await espera(400);
      v = await pg.evaluar(VER); tras.cortar = tras.cortar || {}; tras.cortar[modo] = v;
      assert.ok(esperado[modo](v.opacidad), `cortar con ${modo}: ${JSON.stringify(v)}`); assert.equal(v.corriendo, 0, `cortar con ${modo}: nada sigue animándose`);
      await limpiar(S, pg);
    }

    // 3) Lanzar otra transición encima de la activa: la primera debería acabar según su alAbortar
    for (const modo of MODOS) {
      await lanzar(S, 'tr_' + modo); await espera(1100); await lanzar(S, 'tr_otra'); await espera(900);
      v = await pg.evaluar(VER); tras.encima = tras.encima || {}; tras.encima[modo] = { capas: v.capas, opacidad: v.opacidad };
      await limpiar(S, pg);
    }
    console.log('  lanzar otra encima:', JSON.stringify(tras.encima));
    assert.ok(tras.encima.revertir.capas === 0, 'revertir: la capa se va');

    // 4) kill -9 a mitad; el servidor vuelve en el mismo puerto y la salida se reconecta sola
    const T4 = await lanzar(S, 'tr_saltarAlFinal'); await espera(700); await S.matar();
    S2 = await arrancar({ datos: S.datos, puerto: S.puerto });
    await pg.esperarA(`document.getAnimations().some(a => a.playState === 'running')`, 10000).catch(() => null); await espera(300);
    v = await pg.evaluar(VER);
    console.log(`  tras kill -9: ${JSON.stringify(v)} · servidor en ${v.ahora - T4.inicio} ms`);
    assert.equal(v.capas, 1, 'una sola capa: la vieja no se queda debajo');
    if (v.ahora - T4.inicio < D) { assert.ok(v.anims >= 1); assert.ok(Math.abs(v.t - (v.ahora - T4.inicio)) <= 35, 'retoma en su punto'); }
    await espera(D); v = await pg.evaluar(VER);
    assert.deepEqual([v.capas, v.corriendo, v.opacidad], [1, 0, 1], 'acaba bien tras el reinicio');
    assert.deepEqual(pg.errores.filter(e => !/WebSocket|ERR_CONNECTION|Failed to load|net::/i.test(e)), [], 'sin errores en la consola de la salida');

    // PL-030 (abierto): lanzar otra encima ignora alAbortar de la primera (se comprueba en una prueba «todo» aparte)
    global.__encima = tras.encima;
  } finally { await nav.cerrar(); if (S2) await S2.parar(); else await S.parar(); S.borrar(); }
});

test('PL-030: lanzar otra transición encima aplica el alAbortar de la primera', { todo: 'PL-030 abierto' }, () => {
  const e = global.__encima; assert.ok(e, 'la prueba anterior no llegó a medirlo');
  assert.equal(e.saltarAlFinal.opacidad, 1, `saltarAlFinal + mantener: debería quedarse tapando; queda ${JSON.stringify(e.saltarAlFinal)}`);
  assert.ok(e.congelar.capas === 1 && e.congelar.opacidad > 0.28 && e.congelar.opacidad < 0.42, `congelar: debería quedarse en su fotograma; queda ${JSON.stringify(e.congelar)}`);
});
