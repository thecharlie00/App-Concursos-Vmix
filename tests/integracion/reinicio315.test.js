// 3.15 (servidor de verdad, propio): preroll, latencia de vMix medida y compensada en el corte, alAbortar, y
// reiniciar el servidor con kill -9 en mitad de una transición (la retoma en su punto y el corte sale una sola vez).
'use strict';
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const PUERTO = 8900 + Math.floor(Math.random() * 80), PV = PUERTO + 500, B = 'http://127.0.0.1:' + PUERTO;
const DATOS = fs.mkdtempSync(path.join(os.tmpdir(), 'pl315-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
const j = async (u, o) => (await fetch(B + u, o && { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body || {}) })).json();

// vMix simulado y LENTO: contesta a los 40 ms. Apunta cuándo le llega cada función.
const llegadas = [];
const vs = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'), fn = u.searchParams.get('Function'); if (fn) llegadas.push({ fn, input: u.searchParams.get('Input'), t: Date.now() }); setTimeout(() => { res.writeHead(200, { 'Content-Type': 'text/xml' }); res.end('<vmix><version>27</version><inputs></inputs></vmix>'); }, 40); }).listen(PV);

let srv = null;
async function arrancar() {
  srv = spawn(process.execPath, [path.join(__dirname, '..', '..', 'server', 'index.js')], { env: Object.assign({}, process.env, { PUERTO: String(PUERTO), PLATOLIVE_DATOS: DATOS, PLATOLIVE_SIN_NAVEGADOR: '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', () => { }); srv.stderr.on('data', d => process.stderr.write(d));
  for (let i = 0; i < 60; i++) { try { if ((await fetch(B + '/api/info')).ok) return; } catch (e) { } await espera(100); }
  throw new Error('El servidor no arranca');
}
const matar = async () => { srv.kill('SIGKILL'); await new Promise(r => srv.once('exit', r)); };

(async () => {
  await arrancar();
  const P = await j('/api/proyecto'), ep = P.episodios.find(x => P.plantillas.some(p => p.id === x.plantillaId));
  P.ajustes.vmix = { ip: '127.0.0.1', puerto: PV }; P.ajustes.mezclador = 'vmix';
  P.transiciones = [
    { id: 'tr_stinger', nombre: 'Stinger', tipo: 'directo', duracionTotal: 1000, puntoDeCorteMs: 600, alAbortar: 'congelar', pistas: [{ id: 'p_1', objetivo: 'capa' }],
      keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'recorte', valor: 0 }, { pistaId: 'p_1', tiempoMs: 600, propiedad: 'recorte', valor: 100 }],
      eventosMezclador: [{ tiempoMs: 600, plataforma: 'vmix', funcion: 'Cut', input: 'Cam1', compensarLatencia: true }] },
    { id: 'tr_larga', nombre: 'Larga', tipo: 'escena', duracionTotal: 3000, pistas: [{ id: 'p_1', objetivo: 'mundo' }], keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }],
      eventosMezclador: [{ tiempoMs: 2000, plataforma: 'vmix', funcion: 'Fade', input: 'Cam2', compensarLatencia: false }] }
  ];
  await j('/api/proyecto', { method: 'PUT', body: P });
  await j('/api/directo/cargar', { body: { episodio: ep.id } });

  // Latencia: el vMix lento tarda ~40 ms en contestar → la mitad (~20 ms) es lo que se adelanta el corte
  const est = await j('/api/mezcladores/medir', { body: {} });
  assert.ok(est.vmix.latenciaMs >= 15 && est.vmix.latenciaMs < 80, 'latencia medida: ' + est.vmix.latenciaMs);
  const lat = est.vmix.latenciaMs;

  // Preroll de 120 ms y corte en el punto de corte, adelantado la latencia
  llegadas.length = 0; const t0 = Date.now(); await j('/atajo/transicion/tr_stinger');
  let e = (await j('/api/directo/estado')).estado; const T = e.transicion;
  assert.ok(T.inicio - t0 >= 100 && T.inicio - t0 <= 200, 'preroll ≈ 120 ms: ' + (T.inicio - t0));
  assert.strictEqual(T.finEn, T.inicio + 1000); assert.strictEqual(T.puntoDeCorteMs, 600); assert.strictEqual(T.alAbortar, 'congelar');
  await espera(1000);
  assert.strictEqual(llegadas.length, 1); const dt = llegadas[0].t - T.inicio;
  assert.ok(Math.abs(dt - (600 - lat)) <= 20, `corte en ${dt} ms; esperado ${600 - lat} ± 20 (un fotograma a 50 fps)`);

  // Cortar a mitad: el estado lleva la política (congelar) y la hora del corte
  await j('/atajo/transicion/tr_stinger'); await espera(300); await j('/atajo/transicion/cancelar');
  e = (await j('/api/directo/estado')).estado; assert.strictEqual(e.transicion.estado, 'cancelada'); assert.strictEqual(e.transicion.alAbortar, 'congelar'); assert.ok(e.transicion.cancelada > e.transicion.inicio);

  // kill -9 en mitad de una transición de 3 s; al volver se retoma en su punto y el corte de los 2 s sale una vez
  llegadas.length = 0; await j('/atajo/transicion/tr_larga'); const T2 = (await j('/api/directo/estado')).estado.transicion;
  await espera(600); await matar();
  await arrancar();
  e = (await j('/api/directo/estado')).estado;
  assert.strictEqual(e.transicion.id, 'tr_larga'); assert.strictEqual(e.transicion.estado, 'reproduciendo', 'se retoma'); assert.strictEqual(e.transicion.inicio, T2.inicio, 'en su punto exacto (misma hora de inicio)');
  await espera(Math.max(0, T2.inicio + 3000 - Date.now()) + 300);
  assert.strictEqual(llegadas.filter(x => x.fn === 'Fade').length, 1, 'el corte de los 2 s sale una sola vez');
  assert.ok(Math.abs(llegadas[0].t - (T2.inicio + 2000)) <= 30, 'y a su hora: ' + (llegadas[0].t - T2.inicio));
  e = (await j('/api/directo/estado')).estado; assert.strictEqual(e.transicion.estado, 'terminada');

  // Reiniciar cuando ya ha acabado: queda en su estado final, no se repite nada
  llegadas.length = 0; await matar(); await arrancar(); await espera(300);
  e = (await j('/api/directo/estado')).estado; assert.strictEqual(e.transicion.estado, 'terminada'); assert.strictEqual(llegadas.length, 0);

  // vMix apagado: la transición sigue igual (no se bloquea la emisión)
  vs.close(); await j('/atajo/transicion/tr_stinger'); await espera(1300);
  e = (await j('/api/directo/estado')).estado; assert.strictEqual(e.transicion.estado, 'terminada', 'sin vMix también acaba');

  await matar(); fs.rmSync(DATOS, { recursive: true, force: true });
  console.log('OK: 3.15 (preroll, latencia medida y compensada, alAbortar, reinicio con kill -9 en mitad, vMix apagado)');
  process.exit(0);
})().catch(async e => { console.error(e); try { srv && srv.kill('SIGKILL'); } catch (er) { } process.exit(1); });
