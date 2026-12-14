'use strict';
// Las utilidades de prueba funcionan contra el programa de verdad: servidor, clientes WebSocket nativos, vMix y OBS
// falsos y Chrome por CDP. Si esto falla, no te fíes de ninguna otra prueba de integración.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { crearVmixFalso } = require('../utilidades/vmix-falso');
const { crearObsFalso } = require('../utilidades/obs-falso');
const { abrirNavegador } = require('../utilidades/cdp');
const { proyectoEnorme, itemsRaros } = require('../utilidades/datos');

let S, V, O;
test.before(async () => { S = await arrancar(); V = await crearVmixFalso(); O = await crearObsFalso({ clave: 'secreta' }); });
test.after(async () => { await S.parar(); S.borrar(); await V.cerrar(); await O.cerrar(); });

test('servidor y clientes nativos: sembrar, cargar y recibir estado', async () => {
  const mods = await S.sembrar(); assert.ok(mods.length >= 43);
  const ctl = await S.cliente({ rol: 'control' }), sal = await S.cliente({ rol: 'salida', salida: 'principal' });
  await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' });
  const c = await sal.esperar(m => m.t === 'completo' && m.ctx && m.ctx.episodio && m.ctx.episodio.id === 'ep_preguntas', 5000, 0);
  assert.ok(c.ctx.publico, 'la salida recibe la vista pública');
  const n = ctl.recibidos.length; await S.post('/api/directo/accion', { m: 'puntos', j: 0, delta: 5 });
  await ctl.esperar(m => m.t === 'estado' && m.estado.marcador.puntos[0] === 5, 3000, n);
  ctl.cerrar(); sal.cerrar();
});

test('vMix falso: registra cada función con su hora y simula lento, error y sin respuesta', async () => {
  const p = await S.get('/api/proyecto'); p.ajustes.vmix = Object.assign({}, p.ajustes.vmix, { ip: '127.0.0.1', puerto: V.puerto }); await S.post('/api/proyecto', p, 'PUT');
  let r = await S.post('/api/vmix/funcion', { funcion: 'Cut' }); assert.ok(r.ok, JSON.stringify(r));
  assert.equal(V.funciones('Cut').length, 1); assert.ok(V.funciones('Cut')[0].t > 0);
  V.modo({ error: 500 }); r = await S.post('/api/vmix/funcion', { funcion: 'Fade' }); assert.ok(!r.ok);
  V.modo({ retraso: 300 }); const t0 = Date.now(); r = await S.post('/api/vmix/funcion', { funcion: 'Fade' }); assert.ok(r.ok); assert.ok(Date.now() - t0 >= 280);
  V.modo({ mudo: true }); r = await S.post('/api/vmix/funcion', { funcion: 'Cut' }); assert.ok(!r.ok && /no responde|tiempo/i.test(r.error || ''), JSON.stringify(r));
  V.modo({});
});

test('OBS falso: autenticación real, registro y reconexión tras un corte', async () => {
  let r = await S.post('/api/obs', { accion: 'conectar', host: '127.0.0.1', puerto: O.puerto, clave: 'secreta' });
  for (let i = 0; i < 40 && !(await S.get('/api/obs')).conectado; i++) await espera(50);
  assert.ok((await S.get('/api/obs')).conectado, 'conecta con la clave buena');
  assert.ok(O.peticiones.some(x => x.tipo === 'GetSceneList'));
  const antes = O.intentos(); O.cortar();
  for (let i = 0; i < 60 && O.intentos() === antes; i++) await espera(100);
  assert.ok(O.intentos() > antes, 'vuelve a conectar solo');
  r = await S.post('/api/obs', { accion: 'desconectar' }); void r;
});

test('Chrome por CDP: la salida dibuja el concurso sin errores', async () => {
  const nav = await abrirNavegador();
  try {
    const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1280, alto: 720 });
    await pg.esperarA("document.querySelector('.stage, #stage, body') && document.body.innerText.length > 0");
    await espera(500);
    const png = await pg.captura(); assert.ok(png.length > 5000);
    assert.deepEqual(pg.errores, []);
    const m = await pg.metricas(); assert.ok(m.JSHeapUsedSize > 0);
  } finally { await nav.cerrar(); }
});

test('generador de datos: textos raros y proyecto enorme válido', () => {
  const it = itemsRaros('preguntas', 3); assert.ok(it.length > 0);
  const { proyecto, almacen } = proyectoEnorme({ concursos: 5, preguntasPorConcurso: 20, transiciones: 10 });
  assert.equal(proyecto.plantillas.length, 5); assert.equal(proyecto.transiciones.length, 10);
  almacen.abrir(proyecto.id); assert.equal(almacen.proyecto.episodios.length, 5);
});
