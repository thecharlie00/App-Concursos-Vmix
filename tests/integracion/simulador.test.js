// Ensayo sin vMix: al pulsar primero, el simulador de vMix recibe el corte a la cámara de ese jugador
const assert = require('assert'); const B = 'http://localhost:' + (process.env.PUERTO || 8770);
const j = async (u, o = {}) => (await fetch(B + u, Object.assign({ headers: { 'Content-Type': 'application/json' } }, o))).json();
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await j('/api/vmix/simulador', { method: 'POST', body: JSON.stringify({ encender: true, puerto: 0 }) });
  const p = await j('/api/proyecto'); const ep = p.episodios.find(e => /Preguntas/.test(e.nombre)), pl = p.plantillas.find(x => x.id === ep.plantillaId);
  ep.jugadores = [{ nombre: 'Ana', color: '#f00', camara: 'Cam 2' }, { nombre: 'Luis', color: '#00f', camara: '3' }];
  pl.vmix = [{ evento: 'pulsado', funcion: 'Cut', input: '{camara}', retardo: 0 }, { evento: 'pulsadorArmado', funcion: 'OverlayInput1Out', input: '' }];
  await j('/api/proyecto', { method: 'PUT', body: JSON.stringify(p) });
  await j('/api/directo/cargar', { method: 'POST', body: JSON.stringify({ episodio: ep.id }) });
  await j('/atajo/pulsador/armar'); await j('/atajo/pulsar/1'); await espera(500);
  let s = await j('/api/vmix/simulador'); assert.strictEqual(s.programa, 'Cam 3', 'corta a la cámara de Luis');
  await j('/atajo/pulsador/armar'); await j('/atajo/pulsar/0'); await espera(500);
  s = await j('/api/vmix/simulador'); assert.strictEqual(s.programa, 'Cam 2', 'corta a la cámara de Ana');
  assert.ok(s.log.some(l => l.funcion === 'OverlayInput1Out'));
  // En ensayo no se manda nada
  const n = s.log.length; await j('/atajo/ensayo/on'); await j('/atajo/pulsador/armar'); await j('/atajo/pulsar/1'); await espera(500);
  s = await j('/api/vmix/simulador'); assert.strictEqual(s.log.length, n); assert.strictEqual(s.programa, 'Cam 2');
  await j('/atajo/ensayo/off');
  const est = await j('/api/vmix/estado'); assert.ok(est.ok && est.entradas.length >= 4, 'el estado de vMix se lee del simulador');
  await j('/api/vmix/simulador', { method: 'POST', body: JSON.stringify({ encender: false }) });
  console.log('OK: el simulador de vMix recibe el corte a la cámara de quien pulsa'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
