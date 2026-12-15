// PlatóLive 3.9: OBS Studio por obs-websocket 5 (servidor de mentira con contraseña) y automatizaciones.
const assert = require('assert'), { WebSocketServer } = require('ws'), { sha } = require('../../server/obs');
const PUERTO = Number(process.env.PUERTO || 8770), B = 'http://localhost:' + PUERTO, POBS = PUERTO + 1006;
const espera = ms => new Promise(r => setTimeout(r, ms));
const j = async (u, o) => (await fetch(B + u, o && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body || {}) })).json();
const post = (u, body) => j(u, { body });

(async () => {
  // OBS de mentira: Hello con reto, comprueba la contraseña y responde a las peticiones
  const CLAVE = 'secreta', salt = 'sal123', challenge = 'reto456';
  const pedidas = [], escenas = ['Juego', 'Cámara', 'Pausa'], inputs = [], items = { Juego: ['Confeti'] }, visibles = {};
  let actual = 'Juego';
  const srv = new WebSocketServer({ port: POBS });
  srv.on('connection', ws => {
    ws.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1, authentication: { salt, challenge } } }));
    ws.on('message', raw => {
      const m = JSON.parse(raw);
      if (m.op === 1) { if (m.d.authentication !== sha(sha(CLAVE + salt) + challenge)) return ws.close(4009, 'Authentication failed'); return ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } })); }
      if (m.op !== 6) return;
      const { requestType: t, requestId, requestData: d = {} } = m.d; pedidas.push({ t, d });
      const ok = (r = {}) => ws.send(JSON.stringify({ op: 7, d: { requestType: t, requestId, requestStatus: { result: true, code: 100 }, responseData: r } }));
      const mal = (code, comment) => ws.send(JSON.stringify({ op: 7, d: { requestType: t, requestId, requestStatus: { result: false, code, comment } } }));
      if (t === 'GetSceneList') return ok({ currentProgramSceneName: actual, scenes: escenas.slice().reverse().map(sceneName => ({ sceneName })) });
      if (t === 'SetCurrentProgramScene') { if (!escenas.includes(d.sceneName)) return mal(600, 'No source was found'); actual = d.sceneName; ok(); return ws.send(JSON.stringify({ op: 5, d: { eventType: 'CurrentProgramSceneChanged', eventData: { sceneName: actual } } })); }
      if (t === 'GetSceneItemId') { const l = items[d.sceneName] || []; const i = l.indexOf(d.sourceName); return i < 0 ? mal(600, 'No scene items were found') : ok({ sceneItemId: i + 1 }); }
      if (t === 'GetSceneItemEnabled') return ok({ sceneItemEnabled: !!visibles[d.sceneName + d.sceneItemId] });
      if (t === 'SetSceneItemEnabled') { visibles[d.sceneName + d.sceneItemId] = d.sceneItemEnabled; return ok(); }
      if (t === 'GetVideoSettings') return ok({ baseWidth: 2560, baseHeight: 1440 });
      if (t === 'GetInputList') return ok({ inputs: inputs.map(inputName => ({ inputName })) });
      if (t === 'CreateInput') { inputs.push(d.inputName); (items[d.sceneName] = items[d.sceneName] || []).push(d.inputName); return ok({ sceneItemId: items[d.sceneName].length }); }
      if (t === 'SetInputSettings' || t === 'SetSceneItemTransform' || t === 'SaveReplayBuffer' || t === 'StartRecord') return ok();
      if (t === 'CreateSceneItem') { (items[d.sceneName] = items[d.sceneName] || []).push(d.sourceName); return ok(); }
      mal(204, 'Unknown request');
    });
  });

  // Contraseña mala: avisa y no reintenta
  let o = await post('/api/obs', { accion: 'conectar', host: '127.0.0.1', puerto: POBS, clave: 'mala' }); await espera(400);
  o = await j('/api/obs'); assert.ok(!o.conectado); assert.ok(/contraseña/.test(o.error), o.error);
  o = await post('/api/obs', { accion: 'conectar', clave: CLAVE }); await espera(400);
  o = await j('/api/obs'); assert.ok(o.conectado, o.error); assert.deepStrictEqual(o.escenas, escenas); assert.strictEqual(o.escena, 'Juego');
  assert.ok(o.hayClave && !('clave' in o), 'la contraseña no sale por la API');

  // Atajos
  assert.ok((await j('/atajo/obs/escena/' + encodeURIComponent('Cámara'))).ok); await espera(100);
  assert.strictEqual(actual, 'Cámara'); assert.strictEqual((await j('/api/obs')).escena, 'Cámara', 'OBS avisa del cambio de escena');
  assert.ok((await j('/atajo/obs/escena/NoExiste')).error);
  await j('/atajo/obs/fuente/Juego/Confeti/on'); assert.strictEqual(visibles.Juego1, true);
  await j('/atajo/obs/fuente/Juego/Confeti'); assert.strictEqual(visibles.Juego1, false, 'sin on/off alterna');
  await j('/atajo/obs/repeticion'); assert.ok(pedidas.some(p => p.t === 'SaveReplayBuffer'));

  // Añadir las salidas como fuentes de navegador, ajustadas al lienzo
  o = await post('/api/obs', { accion: 'anadir', escena: 'Juego', salidas: ['capa', 'principal'] }); assert.ok(!o.error, o.error);
  assert.deepStrictEqual(o.hechas, ['PlatóLive · Grafismo (transparente)', 'PlatóLive · Concurso completo']);
  const ci = pedidas.filter(p => p.t === 'CreateInput'); assert.strictEqual(ci.length, 2);
  assert.strictEqual(ci[0].d.inputKind, 'browser_source'); assert.strictEqual(ci[0].d.inputSettings.url, `http://localhost:${PUERTO}/salida/capa`); assert.ok(ci[0].d.inputSettings.reroute_audio);
  const tr = pedidas.find(p => p.t === 'SetSceneItemTransform'); assert.strictEqual(tr.d.sceneItemTransform.boundsWidth, 2560);
  await post('/api/obs', { accion: 'anadir', escena: 'Pausa', salidas: ['capa'] });
  assert.strictEqual(pedidas.filter(p => p.t === 'CreateInput').length, 2, 'la segunda vez reutiliza la fuente');
  assert.ok(pedidas.some(p => p.t === 'CreateSceneItem' && p.d.sceneName === 'Pausa'));

  // Automatizaciones: un acierto del concurso cambia de escena y, con retardo, vuelve
  const P = await j('/api/proyecto'), ep = P.episodios.find(x => x.nombre === 'Ejemplo · Preguntas con opciones');
  P.ajustes.mezclador = 'obs'; await fetch(B + '/api/proyecto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(P) }); // las órdenes de OBS solo van si el proyecto usa OBS
  await j('/atajo/cargar/' + encodeURIComponent(ep.id)); await espera(250);
  await j('/atajo/reiniciar'); await espera(150); // 3.17 (PL-017): desde el principio (otra prueba puede haberla dejado resuelta)
  await post('/api/obs', { automatizaciones: [{ evento: 'correcta', hacer: 'obs/escena/Pausa' }, { evento: 'correcta', hacer: 'obs/escena/Juego', retardo: 300 }, { evento: '', hacer: 'x' }] });
  assert.strictEqual((await j('/api/obs')).automatizaciones.length, 2, 'se descartan las incompletas');
  await j('/atajo/obs/escena/' + encodeURIComponent('Cámara')); await j('/atajo/mod/mostrarPregunta'); await j('/atajo/mod/mostrarOpciones'); /* 3.17 (PL-017): en orden, como en el panel */ await j('/atajo/mod/revelar'); await espera(150);
  assert.strictEqual(actual, 'Pausa'); await espera(350); assert.strictEqual(actual, 'Juego', 'segunda orden con retardo');

  o = await post('/api/obs', { accion: 'desconectar' }); assert.ok(!o.conectado && !o.auto);
  srv.close(); console.log('OK: 3.9 (OBS: contraseña, escenas, fuentes, repetición, añadir salidas y automatizaciones)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
