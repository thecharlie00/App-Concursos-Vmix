'use strict';
// Capturas del Directo y de la salida de cada concurso a mitad de partida (para la valoración de la Fase 3.5).
//   node tests/utilidades/capturas-concursos.js [carpeta]   (por defecto, una carpeta temporal)
const DIR = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'capturas-'));
const { arrancar, espera } = require('./servidor');
const { abrirNavegador } = require('./cdp');
const { guion } = require('./guion');
const { MODULOS } = require('../../server/modulos');
(async () => { const S = await arrancar(); await S.sembrar(); const nav = await abrirNavegador();
 const sal = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1280, alto: 720 });
 const ctl = await nav.pagina(S.base + '/#directo', { ancho: 1440, alto: 900 }); await espera(1500);
 for (const m of Object.keys(MODULOS)) { await S.post('/api/directo/cargar', { episodio: 'ep_' + m }); await espera(600);
   for (const a of guion(m, { pasos: 4, semilla: 2 })) { await S.post('/api/directo/accion', a); await espera(150); }
   await espera(1300); await sal.captura(`${DIR}/${m}-s.png`); await ctl.captura(`${DIR}/${m}-c.png`); }
 console.log('Capturas en', DIR, '· errores en la salida:', sal.errores.length, '· en el control:', ctl.errores.length); await nav.cerrar(); await S.parar(); S.borrar(); process.exit(0); })();
