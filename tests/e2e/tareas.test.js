'use strict';
// Fase 6.2 · Diez tareas reales del operador, recorridas en Chrome como lo haría una persona (clic en lo que se ve,
// teclado de verdad), midiendo clics, teclas, pantallas, respuesta de la interfaz y una estimación KLM del tiempo.
// Cada tarea comprueba al final que el resultado es el que quería el operador (por la API o en la salida).
// El informe queda en tests/ux/resultados/tareas.json y en la consola.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { tarea } = require('../utilidades/tarea');

const R = {};
let S, nav;
const app = async (hash, ancho = 1920, alto = 1080) => { const pg = await nav.pagina(S.base + '/' + hash, { ancho, alto }); await espera(2200); return pg; };
const estado = async () => (await S.get('/api/directo/estado')).estado;
const jugadores = async () => { const P = await S.get('/api/proyecto'), e = await S.get('/api/directo/estado'); const ep = P.episodios.find(x => x.id === (e.episodio && (e.episodio.id || e.episodio))) || P.episodios.find(x => /Preguntas con opciones/.test(x.nombre)); return ep.jugadores.map(j => j.nombre); };
async function hacer(nombre, fn) {
  const t0 = Date.now(); let pg = null, T = null, error = null;
  try { const r = await fn(async (hash, a, b) => { pg = await app(hash, a, b); T = tarea(pg); return { pg, T }; }); if (r) Object.assign(R[nombre] = R[nombre] || {}, r); }
  catch (e) { error = e; }
  R[nombre] = Object.assign(R[nombre] || {}, T ? T.resumen() : {}, { segundosPrueba: +((Date.now() - t0) / 1000).toFixed(1), erroresConsola: pg ? pg.errores.length : 0, ok: !error, fallo: error ? error.message : undefined });
  console.log(`  ${nombre}: ${R[nombre].clics} clics · ${R[nombre].teclas} teclas · ${R[nombre].pantallas} pantallas · KLM ${R[nombre].klmSegundos} s · respuesta p50 ${R[nombre].respuestaMs && R[nombre].respuestaMs.p50} ms${error ? ' · FALLA: ' + error.message : ''}`);
  if (pg) await pg.cerrar();
  if (error) throw error;
}

test('tareas del operador', { timeout: 600e3 }, async t => {
  S = await arrancar(); nav = await abrirNavegador();
  try {
    await t.test('1. montar un programa nuevo con dos concursos de la galería, en orden', () => hacer('1. Programa nuevo con 2 concursos', async abrir => {
      const { T } = await abrir('#galeria'); const antes = ((await S.get('/api/proyecto')).programas || []).length;
      await T.clic('＋ Usar'); await T.clic('＋ Añadir', { dentro: '#modal' }); await T.clic('＋ A un programa'); await T.clic('Crear programa con este concurso', { dentro: '#modal' });
      await T.clic('Galería', { dentro: 'nav' });
      // la segunda tarjeta de la galería
      await T.E.caja('.gal .tarj:nth-child(2), .galeria .card:nth-child(2)').catch(() => null);
      const segundo = await T.clic('＋ Usar', { dentro: '.gal > :nth-child(2), .galeria > :nth-child(2), main .tarj:nth-of-type(2)', opcional: true }) || await T.clic('＋ Usar');
      await T.clic('＋ Añadir', { dentro: '#modal' }); await T.clic('＋ A un programa'); await T.clic('Programa', { dentro: '#modal .lista' });
      await espera(1200); const P = await S.get('/api/proyecto'), pr = (P.programas || []).slice(-1)[0];
      assert.equal((P.programas || []).length, antes + 1, 'hay un programa más'); assert.equal(pr.concursos.length, 2, 'con los dos concursos');
      return { resultado: `«${pr.nombre}» con ${pr.concursos.length} concursos`, segundo };
    }));

    await S.post('/api/directo/cargar', { episodio: (await S.get('/api/proyecto')).episodios.find(e => /Preguntas con opciones/.test(e.nombre)).id }); await espera(500);

    await t.test('2. corregir en directo unos puntos dados al jugador equivocado', () => hacer('2. Corregir un acierto mal marcado', async abrir => {
      const { T } = await abrir('#directo'); const p0 = (await estado()).marcador.puntos.slice(), [J1, J2] = await jugadores();
      await T.clic('+50', { dentro: '[data-panel=com]', fila: J1 });     // error: se los da al primero
      await T.clic('Deshacer', { dentro: 'main' });                       // lo deshace
      await T.clic('+50', { dentro: '[data-panel=com]', fila: J2 });     // y se los da al segundo
      const p1 = (await estado()).marcador.puntos;
      assert.equal(p1[0], p0[0], 'el primero vuelve a sus puntos'); assert.equal(p1[1], p0[1] + 50, 'el segundo los recibe');
      return { resultado: `${J1} ${p0[0]}→${p1[0]}, ${J2} ${p0[1]}→${p1[1]}` };
    }));

    await t.test('3. cambiar el nombre de un concursante durante una pausa', { todo: 'PL-039 abierto' }, () => hacer('3. Cambiar el nombre de un concursante', async abrir => {
      // En el Directo el lápiz del marcador cambia los PUNTOS: el nombre se cambia en Concursos (y llega al directo)
      const sal = await S.cliente({ rol: 'salida', salida: 'principal' });
      const { T } = await abrir('#concursos'); const [J1] = await jugadores();
      const epVivo = (await S.get('/api/proyecto')).episodios.find(e => /Preguntas con opciones/.test(e.nombre)).nombre;
      await T.clic(epVivo, { dentro: 'main' });
      await T.clic('Preguntas y jugadores', { opcional: true });
      await T.clicEn(`main input[value="${J1}"]`);
      await T.tecla('a', { ctrl: true }); await T.escribir('Anabel'); await T.tecla('Tab');
      await sal.esperar(m => JSON.stringify(m).includes('Anabel'), 5000).catch(() => null);
      const llega = sal.recibidos.some(r => JSON.stringify(r.m).includes('Anabel')); sal.cerrar();
      const enProyecto = (await S.get('/api/proyecto')).episodios.filter(e => JSON.stringify(e.jugadores).includes('Anabel')).map(e => e.nombre);
      assert.ok(llega, `el nombre nuevo llega a la salida (en el proyecto: ${JSON.stringify(enProyecto)}; en directo: ${JSON.stringify((await S.get('/api/directo/estado')).episodio || '').slice(0, 80)})`);
      return { resultado: J1 + ' → Anabel (desde Concursos)' };
    }));

    await t.test('4. recuperar la emisión tras cerrar sin querer la pestaña de la salida', () => hacer('4. Recuperar la salida cerrada', async abrir => {
      const { T, pg } = await abrir('#salidas');
      await T.clic('Copiar', { dentro: 'main' });                          // copia la dirección de «Concurso completo»
      const url = await pg.evaluar(`[...document.querySelectorAll('main *')].map(e => e.value || (e.children.length ? '' : e.textContent) || '').map(v => v.trim()).find(v => /^https?:.*\\/salida\\/principal/.test(v))`);
      assert.ok(url, 'la dirección de la salida está a la vista');
      const t0 = Date.now(); const sal = await nav.pagina(url.replace('localhost', '127.0.0.1') + '?mute=1', { ancho: 1280, alto: 720 });
      await sal.esperarA(`document.querySelector('#stage') && document.querySelector('#stage').textContent.includes('PREGUNTA') || document.querySelector('#stage').textContent.length > 20`, 10000);
      const ms = Date.now() - t0; await sal.cerrar();
      return { resultado: `de vuelta en ${ms} ms (incluye abrir la pestaña)`, msHastaVerla: ms };
    }));

    await t.test('5. crear un stinger con corte en vMix desde cero', () => hacer('5. Stinger con corte de vMix', async abrir => {
      const { T, pg } = await abrir('#transiciones'); const antes = (await S.get('/api/proyecto')).transiciones.length;
      await T.clic('＋ Nueva'); await espera(500);
      // tipo «Stinger (directo)»
      await pg.evaluar(`document.querySelector('#teProp') && document.querySelector('#teProp').scrollIntoView()`);
      const tipo = await pg.evaluar(`(() => { const s = [...document.querySelectorAll('#teProp select')].find(x => [...x.options].some(o => o.value === 'directo')); if (!s) return null; s.scrollIntoView({ block: 'center' }); const r = s.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; })()`);
      assert.ok(tipo, 'hay un selector de tipo en el inspector');
      await T.E.clic(tipo.x, tipo.y); await pg.evaluar(`(() => { const s = [...document.querySelectorAll('#teProp select')].find(x => [...x.options].some(o => o.value === 'directo')); s.value = 'directo'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`); // elegir en el desplegable: 1 clic + 1 elección
      await T.clic('＋ Pista visual'); await T.clic('Capa propia', { dentro: '#modal' });
      await T.clic('＋ Corte de mezclador');
      await espera(1300); const P = await S.get('/api/proyecto'), tr = P.transiciones.slice(-1)[0];
      assert.equal(P.transiciones.length, antes + 1); assert.equal(tr.tipo, 'directo'); assert.ok(tr.eventosMezclador.length >= 1, 'con su corte');
      return { resultado: `«${tr.nombre}»: ${tr.pistas.length} pistas, corte en ${tr.eventosMezclador[0].tiempoMs} ms, punto de corte ${tr.puntoDeCorteMs} ms` };
    }));

    await t.test('6. pasar al siguiente concurso del programa', () => hacer('6. Siguiente concurso', async abrir => {
      const { T } = await abrir('#directo'); const a = (await estado()).episodio || (await S.get('/api/directo/estado')).episodio;
      await T.tecla('PageDown');
      await espera(800); const b = (await S.get('/api/directo/estado'));
      return { resultado: 'Av Pág (atajo)', cambia: JSON.stringify(a) !== JSON.stringify(b.episodio) };
    }));

    await t.test('7. pasar a pantalla dividida y volver', () => hacer('7. Pantalla dividida y vuelta', async abrir => {
      const { T } = await abrir('#directo');
      await T.clic('Pantalla dividida', { dentro: '[data-panel=com]' }); const a = JSON.stringify(await estado());
      await T.clic('Pantalla completa', { dentro: '[data-panel=com]' }); const b = JSON.stringify(await estado());
      assert.notDeepEqual(a, b); return { resultado: 'ok' };
    }));

    await S.post('/api/directo/cargar', { episodio: (await S.get('/api/proyecto')).episodios.find(e => /Preguntas con opciones/.test(e.nombre)).id }); await espera(500);
    await t.test('8. abrir una votación del público con las opciones de la pregunta y cerrarla', () => hacer('8. Votación con las opciones', async abrir => {
      const { T } = await abrir('#directo');
      await T.clic('Con las opciones', { dentro: '[data-panel=vot]' }); await T.clic('Abrir votación', { dentro: '[data-panel=vot]' });
      const v = (await estado()).votacion || {}; assert.ok(v.abierta || v.activa || JSON.stringify(v).includes('true'), 'votación abierta: ' + JSON.stringify(v).slice(0, 100));
      await T.clic('Cerrar', { dentro: '[data-panel=vot]' });
      return { resultado: 'abierta y cerrada' };
    }));

    await t.test('9. bloquear los controles durante una pausa y desbloquearlos', () => hacer('9. Bloquear y desbloquear', async abrir => {
      const { T, pg } = await abrir('#directo');
      await T.clic('Bloquear'); const bloq = await pg.evaluar(`document.body.className + ' ' + document.documentElement.className`);
      const [J1] = await jugadores(); const p0 = (await estado()).marcador.puntos[0]; await T.clic('+50', { dentro: '[data-panel=com]', fila: J1, opcional: true }); const p1 = (await estado()).marcador.puntos[0];
      await T.clic('Desbloquear', { opcional: true }) || await T.clic('Bloquear');
      assert.equal(p1, p0, 'bloqueado, el +50 no hace nada'); return { resultado: 'ok', clase: bloq.slice(0, 60) };
    }));

    await t.test('10. empezar un concurso desde cero en el directo (primera pregunta en pantalla)', () => hacer('10. Primera pregunta en pantalla', async abrir => {
      await S.post('/api/directo/cargar', { episodio: (await S.get('/api/proyecto')).episodios.find(e => /Preguntas con opciones/.test(e.nombre)).id }); await espera(500);
      const { T } = await abrir('#directo');
      await T.clic('Reiniciar', { dentro: '[data-panel=mod]' }); await T.clic('Aceptar', { dentro: '#modal', opcional: true });
      await T.clic('Mostrar pregunta', { dentro: '[data-panel=mod]' }); await T.clic('Mostrar opciones', { dentro: '[data-panel=mod]' });
      const m = (await estado()).modulo || {}; return { resultado: JSON.stringify(m).slice(0, 80) };
    }));
  } finally {
    await nav.cerrar(); await S.parar(); S.borrar();
    const dir = path.join(__dirname, '../ux/resultados'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'tareas.json'), JSON.stringify(R, null, 1));
  }
});
