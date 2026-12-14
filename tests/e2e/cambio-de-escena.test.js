'use strict';
// PL-016 · Si llega un episodio nuevo (o cualquier `completo`) mientras la salida hace la animación de cambio de
// diseño (marcador que aparece o desaparece, dividido/completo), la salida lanza un error y se queda sin dibujar.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');

test('PL-016 · cargar otro episodio justo después de enseñar el marcador no deja la salida rota', { todo: 'PL-016 abierto', timeout: 120e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); const nav = await abrirNavegador();
  try {
    await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' });
    const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1280, alto: 720 }); await espera(1500);
    for (let k = 0; k < 3; k++) {
      await S.post('/api/directo/accion', { m: 'marcador', v: k % 2 === 0 });   // empieza la animación de cambio (380 ms)
      await espera(100);
      await S.post('/api/directo/cargar', { episodio: k % 2 ? 'ep_preguntas' : 'ep_rosco' }); // llega un completo en medio
      await espera(1200);
    }
    await S.post('/api/directo/accion', { m: 'puntos', j: 0, delta: 1 }); await espera(1200);
    const txt = await pg.evaluar(`document.getElementById('stage').textContent`);
    assert.ok(!/Ningún episodio en directo/.test(txt), 'la salida enseña «Ningún episodio en directo» con un episodio cargado');
    assert.ok(!(await pg.evaluar(`!!document.querySelector('.fuera')`)), 'animación de salida a medias');
    assert.deepEqual(pg.errores, [], 'errores en la salida');
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
