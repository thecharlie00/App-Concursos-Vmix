'use strict';
// Fase 4.3 · La vista previa del editor (la salida en modo «transicion=1», igual que en su iframe) enseña lo mismo que
// la salida real en 10 instantes de una transición. En la salida real la transición la lanza el servidor y se congela
// en cada instante cambiando su reloj (PLS.CON.ahora) y parando la línea de tiempo del documento (CDP Animation);
// en la vista previa se manda {tipo:'preview', def, tiempoMs} como hace el editor. Se compara píxel a píxel en un
// lienzo: fracción de píxeles que cambian (más de 48 en algún canal). Control: el mismo instante contra 300 ms más
// tarde tiene que dar mucha más diferencia (la medida distingue).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');

const D = 2400, ANCHO = 960, ALTO = 540, UMBRAL = 0.02;
const DEF = { id: 'tr_vp', nombre: 'Vista previa', tipo: 'directo', duracionTotal: D, puntoDeCorteMs: 1200,
  pistas: [{ id: 'p_1', objetivo: 'capa', capa: { color: '#1b3cff', color2: '#ff3d63', texto: 'Siguiente prueba' }, direccion: 'izquierda' }, { id: 'p_2', objetivo: 'mundo' }],
  keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'recorte', valor: 0, easing: 'cubic-bezier(0.7,0,0.84,0)' }, { pistaId: 'p_1', tiempoMs: 800, propiedad: 'recorte', valor: 100 },
    { pistaId: 'p_1', tiempoMs: 1600, propiedad: 'recorte', valor: 100, easing: 'ease-out' }, { pistaId: 'p_1', tiempoMs: D, propiedad: 'recorte', valor: 0 },
    { pistaId: 'p_1', tiempoMs: 0, propiedad: 'giro', valor: -4 }, { pistaId: 'p_1', tiempoMs: 1200, propiedad: 'giro', valor: 0 },
    { pistaId: 'p_2', tiempoMs: 0, propiedad: 'escala', valor: 1, easing: 'ease-in-out' }, { pistaId: 'p_2', tiempoMs: D, propiedad: 'escala', valor: 1.15 }] };

const COMPARAR = (a, b) => `(async () => {
  const carga = s => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/jpeg;base64,' + s; });
  const [A, B] = await Promise.all([carga(${JSON.stringify(a)}), carga(${JSON.stringify(b)})]);
  const c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data; x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 0; i < da.length; i += 4) if (Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])) > 48) n++;
  return n / (da.length / 4); })()`;

test('vista previa = salida real en 10 instantes de una transición', { timeout: 180e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); const nav = await abrirNavegador();
  try {
    const P = await S.get('/api/proyecto'); P.transiciones = [DEF]; await S.post('/api/proyecto', P, 'PUT');
    const def = (await S.get('/api/proyecto')).transiciones[0]; // la normalizada, como la recibe el editor
    await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(500);

    const A = await nav.pagina(`${S.base}/salida/principal?transicion=1&sesion=prueba&demo=pl_preguntas&episodio=ep_preguntas&mute=1`, { ancho: ANCHO, alto: ALTO });
    const B = await nav.pagina(`${S.base}/salida/principal?mute=1`, { ancho: ANCHO, alto: ALTO });
    const C = await nav.pagina('about:blank', { ancho: 200, alto: 200 });
    // Una pestaña de fondo no pinta fotogramas (ni requestAnimationFrame): cada página se trae al frente antes de usarla
    const frente = pg => pg.enviar('Page.bringToFront');
    await espera(2500);
    for (const pg of [A, B]) { await pg.enviar('Animation.enable'); await pg.enviar('Animation.setPlaybackRate', { playbackRate: 0 }); }

    await S.get('/atajo/transicion/tr_vp'); const T = (await S.get('/api/directo/estado')).estado.transicion;
    await frente(B); await B.esperarA(`document.querySelector('.tr-capa')`, 5000);
    await B.evaluar(`window.__t = 0; window.PLS.CON.ahora = () => window.__t; 1`);
        const foto = async pg => { await frente(pg); await espera(60); return (await pg.captura(null, { formato: 'jpeg', calidad: 90 })).toString('base64'); };
    const congelarB = async t => { await frente(B); await B.evaluar(`window.__t = ${T.inicio + t + 100}`); await espera(120); await B.evaluar(`window.__t = ${T.inicio + t}`); await espera(150); };
    const verA = async t => { await frente(A); await A.evaluar(`window.postMessage({ tipo: 'preview', def: ${JSON.stringify(def)}, tiempoMs: ${t} }, location.origin); 1`); await espera(200); };

    const filas = [];
    for (let q = 0; q < 10; q++) {
      const t = Math.round(100 + q * (D - 400) / 9); // 100 … 2100 ms
      await verA(t); await congelarB(t);
      const fa = await foto(A), fb = await foto(B);
      await frente(C); const dif = await C.evaluar(COMPARAR(fa, fb));
      const tB = await B.evaluar(`document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.classList.contains('tr-capa')).map(a => a.currentTime)[0]`);
      filas.push({ t, tSalida: tB, diferencia: +(dif * 100).toFixed(2) });
    }
    // Control: misma vista previa contra la salida 300 ms más tarde
    await verA(500); await congelarB(800); const fa = await foto(A), fb = await foto(B); await frente(C); const control = await C.evaluar(COMPARAR(fa, fb));
    console.log('  ' + filas.map(f => `${f.t} ms: ${f.diferencia} %`).join(' · ') + ` · control (500 vs 800 ms): ${(control * 100).toFixed(2)} %`);
    for (const f of filas) assert.ok(Math.abs(f.tSalida - f.t) < 1, `la salida no quedó congelada en ${f.t} ms (está en ${f.tSalida})`);
    assert.ok(control > 0.1, `el control debería diferir mucho (${(control * 100).toFixed(2)} %): la medida no distingue`);
    for (const f of filas) assert.ok(f.diferencia / 100 < UMBRAL, `a ${f.t} ms la vista previa difiere de la salida en ${f.diferencia} % de los píxeles`);
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
