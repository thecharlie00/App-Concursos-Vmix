'use strict';
// Fase 6.3 · «Solo grafismo (fondo transparente)»: /salida/capa tiene que dejar ver lo que haya debajo (cámaras, otra
// entrada de vMix u OBS). Chrome con fondo por defecto transparente (como el Browser Input de vMix o la fuente de
// navegador de OBS) y se mide la fracción de píxeles transparentes con el concurso en pantalla (PL-038).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');

async function transparencia(nav, url) {
  const pg = await nav.pagina(null, { ancho: 960, alto: 540 });
  await pg.enviar('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await pg.navegar(url); await espera(2500);
  const png = (await pg.captura(null, { formato: 'png' })).toString('base64'); await pg.cerrar();
  const C = await nav.pagina('about:blank', { ancho: 100, alto: 100 });
  const f = await C.evaluar(`(async () => { const i = new Image(); await new Promise(o => { i.onload = o; i.src = 'data:image/png;base64,${png}'; });
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let t = 0, n = 0; for (let k = 0; k < d.length; k += 4 * 13) { n++; if (d[k + 3] < 10) t++; } return t / n; })()`);
  await C.cerrar(); return f;
}

let medido = null;
test('la salida /salida/capa con un concurso en pantalla: fracción de píxeles transparentes', { timeout: 60e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); const nav = await abrirNavegador();
  try {
    medido = { capa: await transparencia(nav, S.base + '/salida/capa?mute=1'), principal: await transparencia(nav, S.base + '/salida/principal?mute=1') };
    console.log('  transparentes: capa ' + (medido.capa * 100).toFixed(1) + ' % · principal ' + (medido.principal * 100).toFixed(1) + ' %');
    assert.equal(medido.principal, 0, 'la salida con fondo es opaca, como debe');
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
test('PL-038: /salida/capa deja ver lo de debajo (fondo transparente de verdad)', { todo: 'PL-038 abierto' }, () => {
  assert.ok(medido, 'la prueba anterior no llegó a medirlo');
  assert.ok(medido.capa > 0.5, `solo el ${(medido.capa * 100).toFixed(1)} % de los píxeles es transparente: el html tiene fondo negro`);
});
