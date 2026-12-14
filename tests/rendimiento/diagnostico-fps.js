// Diagnóstico: fotogramas de la salida en reposo y con las animaciones de fondo en pausa (node tests/rendimiento/diagnostico-fps.js)
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
(async () => { const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' });
 const nav = await abrirNavegador(); const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1920, alto: 1080 }); await espera(2000);
 const fps = () => pg.evaluar(`new Promise(ok => { const f=[]; const g=t=>{f.push(t); if(f.length<180) requestAnimationFrame(g); else ok((f.length-1)/((f[f.length-1]-f[0])/1000));}; requestAnimationFrame(g); })`);
 console.log('reposo', (await fps()).toFixed(1));
 const anim = await pg.evaluar(`document.getAnimations().length + ' animaciones; infinitas: ' + document.getAnimations().filter(a=>a.effect && a.effect.getTiming().iterations===Infinity).length`); console.log(anim);
 await pg.evaluar(`document.getAnimations().forEach(a=>a.pause()); 0`); console.log('animaciones de fondo en pausa', (await fps()).toFixed(1));
 const props = await pg.evaluar(`[...new Set(document.getAnimations().filter(a=>a.effect&&a.effect.getTiming().iterations===Infinity).flatMap(a=>{try{return a.effect.getKeyframes().flatMap(k=>Object.keys(k).filter(x=>!['offset','easing','composite','computedOffset'].includes(x)))}catch(e){return []}}))].join(',')`); console.log('propiedades animadas en bucle:', props);
 await nav.cerrar(); await S.parar(); S.borrar(); })();
