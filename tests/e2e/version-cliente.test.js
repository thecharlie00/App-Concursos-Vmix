'use strict';
// Fase 8 · Cliente viejo contra servidor nuevo: una pantalla (Browser Input de vMix) y la app de control se abren con
// la versión «anterior»; se actualiza el programa (se para y arranca la nueva en el mismo puerto y con los mismos datos)
// sin tocar las pestañas. ¿Se reconectan? ¿Siguen con el código viejo? ¿Se recargan solas o avisan al operador?
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const RAIZ = path.join(__dirname, '..', '..');
const H = {};

function copiaVieja() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plt-vieja-'));
  for (const d of ['server', 'web']) fs.cpSync(path.join(RAIZ, d), path.join(dir, d), { recursive: true });
  fs.copyFileSync(path.join(RAIZ, 'package.json'), path.join(dir, 'package.json'));
  fs.symlinkSync(path.join(RAIZ, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
  const idx = path.join(dir, 'server', 'index.js');
  fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace(/const VERSION = '[^']+'/, "const VERSION = '3.0.0-vieja'"));
  fs.appendFileSync(path.join(dir, 'web', 'comun.js'), '\n;window.__CODIGO_VIEJO = true;\n');
  return dir;
}

test('cliente con la versión anterior abierto mientras se actualiza el programa', { timeout: 120e3 }, async () => {
  const vieja = copiaVieja(); let S = await arrancar({ raiz: vieja }); const datos = S.datos, puerto = S.puerto; let nav;
  try {
    assert.match(fs.readFileSync(path.join(vieja, 'server', 'index.js'), 'utf8'), /3\.0\.0-vieja/, 'la copia vieja lleva su versión');
    await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' });
    nav = await abrirNavegador();
    const sal = await nav.pagina(S.base + '/salida/principal', { ancho: 1280, alto: 720 }); await espera(1500);
    const app = await nav.pagina(S.base + '/#directo', { ancho: 1440, alto: 900 }); await espera(2000);
    for (const pg of [sal, app]) await pg.evaluar('window.__marca = 1; 1');
    H.antes = { salidaVieja: await sal.evaluar('!!window.__CODIGO_VIEJO'), appVersion: await app.evaluar(`document.querySelector('#ver') && document.querySelector('#ver').textContent`) };
    // actualización: fuera la vieja, dentro la nueva (mismo puerto y datos)
    await S.parar(); await espera(800);
    S = await arrancar({ datos, puerto }); const ver = (await S.get('/api/info')).version;
    await espera(7000);
    await sal.enviar('Page.bringToFront'); await espera(300);
    const est = async pg => pg.evaluar(`({ marca: window.__marca === 1, viejo: !!window.__CODIGO_VIEJO, ver: (document.querySelector('#ver') || {}).textContent || null, avisoVersion: /versi[oó]n|actualiza|recarga/i.test(document.body.innerText) })`);
    H.despues = { servidor: ver, salida: await est(sal), app: await est(app) };
    // ¿la pantalla vieja sigue recibiendo y pintando el directo nuevo?
    const ctl = await S.cliente({ rol: 'control' }); const cx = await ctl.esperar(m => m.t === 'conexiones', 5000).catch(() => null); ctl.cerrar();
    H.despues.conexionesTrasActualizar = cx ? Object.fromEntries(Object.entries(cx).filter(([k, v]) => typeof v === 'number' || Array.isArray(v)).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])) : null;
    console.log('  ' + JSON.stringify(H));
    assert.ok(H.despues.salida.marca && H.despues.app.marca, 'medido sin recargar a mano');
  } finally { if (nav) await nav.cerrar(); await S.parar(); S.borrar(); fs.rmSync(vieja, { recursive: true, force: true }); }
});
test('PL-063: tras actualizar el programa, las pantallas y la app abiertas se recargan solas o el Directo avisa', { todo: 'PL-063 abierto' }, () => {
  assert.ok(H.despues, 'sin medir');
  const s = H.despues.salida, a = H.despues.app;
  assert.ok((!s.marca || !s.viejo) && (!a.marca || a.avisoVersion), 'siguen con el código viejo y nadie avisa: ' + JSON.stringify(H.despues));
});
