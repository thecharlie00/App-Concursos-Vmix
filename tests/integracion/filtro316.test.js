// 3.16 (servidor de verdad, propio): lo que llega por WebSocket a cada papel. Las salidas, el recinto, la vista previa
// y la prueba del editor nunca reciben una respuesta sin revelar; el control y el presentador, todo.
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const WebSocket = require('ws');
const PUERTO = 8990 + Math.floor(Math.random() * 80), B = 'http://127.0.0.1:' + PUERTO;
const DATOS = fs.mkdtempSync(path.join(os.tmpdir(), 'pl316-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
const j = async (u, o) => (await fetch(B + u, o && { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body || {}) })).json();

function cliente(params) {
  const ws = new WebSocket(`ws://127.0.0.1:${PUERTO}/ws?` + new URLSearchParams(params)), msgs = [];
  ws.on('message', d => { try { msgs.push(JSON.parse(String(d))); } catch (e) { } });
  return new Promise((res, rej) => { ws.on('open', () => res({ ws, msgs, todo: () => msgs.map(m => JSON.stringify(m)).join('\n') })); ws.on('error', rej); });
}

let srv = null;
(async () => {
  srv = spawn(process.execPath, [path.join(__dirname, '..', '..', 'server', 'index.js')], { env: Object.assign({}, process.env, { PUERTO: String(PUERTO), PLATOLIVE_DATOS: DATOS, PLATOLIVE_SIN_NAVEGADOR: '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', () => { }); srv.stderr.on('data', () => { });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(B + '/api/info')).ok) break; } catch (e) { } await espera(100); }

  // Un episodio de preguntas con respuestas que se reconocen al buscarlas en el texto
  const P = await j('/api/proyecto');
  P.plantillas.push({ id: 'pl_vf', nombre: 'VF', modulo: 'vf', reglas: {}, escena: {}, sonidos: {}, vmix: [] });
  P.plantillas.push({ id: 'pl_ros', nombre: 'Rosco', modulo: 'rosco', reglas: {}, escena: {}, sonidos: {}, vmix: [] });
  P.episodios.push({ id: 'ep_vf', nombre: 'VF', plantillaId: 'pl_vf', contenido: { items: [{ afirmacion: 'Uno', correcta: 'v', explicacion: 'EXPLICACIONSECRETA1' }, { afirmacion: 'Dos', correcta: 'f', explicacion: 'EXPLICACIONSECRETA2' }] }, jugadores: [{ nombre: 'A' }], rotulos: {}, crono: { segundos: 30 } });
  P.episodios.push({ id: 'ep_ros', nombre: 'Rosco', plantillaId: 'pl_ros', contenido: { items: [{ letra: 'A', tipo: 'empieza', definicion: 'def a', respuesta: 'RESPUESTASECRETAA' }, { letra: 'B', tipo: 'empieza', definicion: 'def b', respuesta: 'RESPUESTASECRETAB' }] }, jugadores: [{ nombre: 'A' }], rotulos: {}, crono: { segundos: 30 } });
  await j('/api/proyecto', { method: 'PUT', body: P });
  await j('/api/directo/cargar', { body: { episodio: 'ep_vf' } }); await espera(200);

  const sal = await cliente({ rol: 'salida', salida: 'principal' }), pre = await cliente({ rol: 'preview' }), rec = await cliente({ rol: 'recinto' });
  const ctl = await cliente({ rol: 'control' }), raro = await cliente({ rol: 'cualquiercosa' });
  await espera(300);
  for (const c of [sal, pre, rec, raro]) {
    assert.ok(!/EXPLICACIONSECRETA/.test(c.todo()), 'una pantalla pública recibe la explicación antes de tiempo');
    const comp = c.msgs.find(m => m.t === 'completo'); assert.ok(comp && comp.ctx.publico, 'vista pública'); assert.deepStrictEqual(comp.acciones, [], 'sin botones');
    assert.ok(comp.ctx.episodio.contenido.items.every(it => it.correcta === undefined));
  }
  assert.ok(/EXPLICACIONSECRETA1/.test(ctl.todo()), 'el control lo ve todo');
  assert.ok(!ctl.msgs.find(m => m.t === 'completo').ctx.publico);

  // Al responder la primera, a las pantallas solo les llega la primera
  await j('/api/directo/accion', { body: { m: 'mod', a: 'verdadero' } }); await espera(250);
  assert.ok(/EXPLICACIONSECRETA1/.test(sal.todo()), 'la revelada llega');
  assert.ok(!/EXPLICACIONSECRETA2/.test(sal.todo()), 'la siguiente no');
  const conFilas = sal.msgs.filter(m => m.t === 'estado' && m.items); assert.ok(conFilas.length >= 1, 'las filas reveladas van con el estado');
  assert.ok(sal.msgs.filter(m => m.t === 'estado').every(m => Array.isArray(m.acciones) && !m.acciones.length));

  // Con la variable de pruebas apagada nada cambia para el control; y el presentador lo ve todo (si está autorizado)
  await j('/api/directo/cargar', { body: { episodio: 'ep_ros' } }); await espera(300);
  assert.ok(!/RESPUESTASECRETA/.test(sal.todo() + pre.todo() + rec.todo()), 'rosco: ninguna respuesta al cargar');
  assert.ok(/RESPUESTASECRETAA/.test(ctl.todo()));
  await j('/api/directo/accion', { body: { m: 'mod', a: 'empezar' } }); await j('/api/directo/accion', { body: { m: 'mod', a: 'acierto' } }); await espera(250);
  // Desde la Fase 3: la respuesta de una letra acertada no llega (ninguna pantalla pública la pinta, web/salida.js solo enseña la del fallo)
  assert.ok(!/RESPUESTASECRETA/.test(sal.todo()), 'la acertada no llega');
  await j('/api/directo/accion', { body: { m: 'mod', a: 'fallo' } }); await espera(250);
  assert.ok(/RESPUESTASECRETAB/.test(sal.todo()), 'la fallada llega para enseñarla'); assert.ok(!/RESPUESTASECRETAA/.test(sal.todo()), 'la acertada sigue sin llegar');

  // La prueba del editor: la vista previa recibe la vista pública; los botones (controles=1), todo
  const dprev = await cliente({ rol: 'demo', demo: 'pl_ros', episodio: 'ep_ros', sesion: 'S1' }); await espera(300);
  const dctl = await cliente({ rol: 'demo', demo: 'pl_ros', episodio: 'ep_ros', sesion: 'S1', controles: '1' }); await espera(300);
  assert.ok(!/RESPUESTASECRETA/.test(dprev.todo()), 'vista previa de la prueba sin respuestas');
  assert.ok(/RESPUESTASECRETAA/.test(dctl.todo()), 'los botones de la prueba ven todo');
  dctl.ws.send(JSON.stringify({ t: 'accion', a: { m: 'mod', a: 'empezar' } })); await espera(200);
  assert.ok(dctl.msgs.some(m => m.t === 'estado' && m.acciones && m.acciones.length), 'los botones de la prueba siguen recibiendo acciones');
  assert.ok(!dprev.msgs.some(m => m.t === 'estado' && m.acciones && m.acciones.length));

  [sal, pre, rec, ctl, raro, dprev, dctl].forEach(c => c.ws.close());
  console.log('OK: 3.16 (filtro de respuestas: salidas, vista previa, recinto y prueba del editor sin soluciones; control completo)');
  srv.kill('SIGKILL'); process.exit(0);
})().catch(e => { console.error(e); if (srv) srv.kill('SIGKILL'); process.exit(1); });
