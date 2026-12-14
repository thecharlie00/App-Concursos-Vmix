'use strict';
// 3.16.1 · Con la red local abierta y sin PIN, el Directo avisa de forma fija; con PIN, el aviso desaparece.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');

test('aviso de red local sin PIN en el Directo', { timeout: 60e3 }, async () => {
  const S = await arrancar({ env: { PLATOLIVE_RED: '1' } }); const nav = await abrirNavegador();
  try {
    const pg = await nav.pagina(S.base + '/#directo', { ancho: 1366, alto: 768 });
    await pg.esperarA(`document.querySelector('.aviso-red')`);
    assert.match(await pg.evaluar(`document.querySelector('.aviso-red').textContent`), /Red local sin PIN/);
    await S.post('/api/ajustes/pin', { pin: '123456' });
    await pg.enviar('Page.reload'); await espera(2000);
    assert.equal(await pg.evaluar(`!!document.querySelector('.aviso-red')`), false, 'con PIN no hay aviso');
    assert.deepEqual(pg.errores, []);
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
