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
test('PL-038: /salida/capa deja ver lo de debajo (fondo transparente de verdad)', () => {
  assert.ok(medido, 'la prueba anterior no llegó a medirlo');
  assert.ok(medido.capa > 0.5, `solo el ${(medido.capa * 100).toFixed(1)} % de los píxeles es transparente: el html tiene fondo negro`);
});

// 3.18 · Rosco «sobre la cámara»: la salida principal deja ver la cámara (sin letrero ni fondo), con el rosco y la
// definición dentro de la pantalla y con la letra al tamaño de tele
test('rosco «sobre la cámara»: la salida principal es transparente y el rosco cabe entero', { timeout: 90e3 }, async () => {
  const S = await arrancar(); const nav = await abrirNavegador();
  try {
    for (const col of ['centro', 'izquierda', 'derecha']) {
      await S.sembrar({ reglas: { rosco: { sobreCamara: true, colocacion: col } } });
      await S.post('/api/directo/cargar', { episodio: 'ep_rosco' }); await espera(300);
      const t = await transparencia(nav, S.base + '/salida/principal?mute=1');
      const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1280, alto: 720 }); await espera(2500);
      const caja = await pg.evaluar(`(() => { const st = document.getElementById('stage').getBoundingClientRect(), k = 1920 / st.width; const fuera = [...document.querySelectorAll('.ro .disco, .ro .def, .ro .cuenta')].filter(e => { const r = e.getBoundingClientRect(); return r.left < st.left - 1 || r.top < st.top - 1 || r.right > st.right + 1 || r.bottom > st.bottom + 1; }).length;
        return { fuera, letrero: !!document.querySelector('.marquee') && getComputedStyle(document.querySelector('.marquee')).display !== 'none', discos: document.querySelectorAll('.ro .disco').length }; })()`);
      await pg.cerrar();
      console.log(`  ${col}: ${(t * 100).toFixed(1)} % transparente · ${JSON.stringify(caja)}`);
      assert.ok(t > 0.5, `${col}: la cámara se ve (más de la mitad de la imagen transparente)`); assert.equal(caja.fuera, 0, `${col}: nada se sale de la pantalla`); assert.equal(caja.letrero, false, `${col}: sin letrero`); assert.ok(caja.discos >= 20);
      const P = await S.get('/api/proyecto'); P.plantillas = P.plantillas.filter(x => !x.id.startsWith('pl_')); P.episodios = P.episodios.filter(x => !x.id.startsWith('ep_')); await S.pedir('/api/proyecto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(P) });
    }
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
