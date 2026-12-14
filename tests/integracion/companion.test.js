// El módulo de Companion: con un Companion de mentira, comprueba que lee el estado, define acciones y las manda al programa
const assert = require('assert'), path = require('path'), Module = require('module');
const B = 'http://localhost:' + (process.env.PUERTO || 8770);
let Clase = null; const rec = {};
const falso = { InstanceStatus: { Ok: 'ok', Connecting: 'c', ConnectionFailure: 'f', AuthenticationFailure: 'a' }, combineRgb: (r, g, b) => (r << 16) + (g << 8) + b, runEntrypoint: C => { Clase = C; },
  InstanceBase: class { updateStatus(s, m) { rec.estado = s; } log() { } setActionDefinitions(d) { rec.acciones = d; } setFeedbackDefinitions(d) { rec.feedbacks = d; } setVariableDefinitions(d) { rec.vdefs = d; } setPresetDefinitions(d) { rec.presets = d; } setVariableValues(v) { rec.vars = Object.assign(rec.vars || {}, v); } checkFeedbacks() { } } };
const orig = Module._load; Module._load = function (req, ...r) { return req === '@companion-module/base' ? falso : orig.call(this, req, ...r); };
require(path.join(__dirname, '../../companion/main.js'));
const espera = ms => new Promise(r => setTimeout(r, ms));
const j = async u => (await fetch(B + u)).json();
(async () => {
  const m = new Clase(); await m.init({ host: '127.0.0.1', port: Number(process.env.PUERTO || 8770), pin: '', cada: 200 }); await espera(700);
  assert.strictEqual(rec.estado, 'ok'); assert.ok(rec.vars.episodio, 'variable episodio');
  assert.ok(rec.acciones.mod.options[0].choices.length > 0, 'acciones del concurso cargado');
  await j('/atajo/cargar/' + encodeURIComponent('Ejemplo · Preguntas con opciones')); await espera(500); assert.ok(rec.vars.nombre_2, 'hay jugadores');
  const antes = (await j('/atajo/estado')).turno;
  await rec.acciones.pulsador.callback({ options: { v: 'armar' } }); await espera(300);
  assert.ok((await j('/atajo/estado')).pulsador.armado, 'arma el pulsador');
  assert.ok(rec.feedbacks.pulsadorArmado.callback({ options: {} }), 'feedback pulsador armado');
  await rec.acciones.pulsar.callback({ options: { j: 1 } }); await espera(500);
  assert.ok(rec.vars.ganador && rec.vars.ganador === rec.vars.nombre_2, 'variable ganador');
  assert.ok(rec.feedbacks.ganador.callback({ options: { j: 1 } }));
  await rec.acciones.puntos.callback({ options: { j: 0, n: -50 } }); await espera(400);
  assert.strictEqual(Number(rec.vars.puntos_1), -50);
  assert.ok(Object.keys(rec.presets).length > 20);
  await m.destroy(); console.log('OK: módulo de Companion (estado, variables, feedbacks y acciones)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
