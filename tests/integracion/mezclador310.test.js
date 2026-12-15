// PlatóLive 3.10: el mismo proyecto sirve con vMix, con OBS o con los dos. Las acciones de cada concurso van al mezclador elegido,
// {camara} usa la entrada de vMix o la escena / fuente de OBS de cada jugador, y «Encajar en OBS» coloca las cámaras en su marco.
const assert = require('assert'), http = require('http'), { WebSocketServer } = require('ws');
const PUERTO = Number(process.env.PUERTO || 8770), B = 'http://localhost:' + PUERTO, POBS = PUERTO + 1007, PVMIX = PUERTO + 1008;
const espera = ms => new Promise(r => setTimeout(r, ms));
// 3.17 (PL-010): al guardar el proyecto, se sigue desde la revisión que devuelve el servidor (como hace la app)
const j = async (u, o) => { const r = await (await fetch(B + u, o && { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body || {}) })).json(); if (o && o.method === 'PUT' && o.body && r && r.revision != null) o.body.revision = r.revision; return r; };

(async () => {
  // vMix de mentira (API HTTP) y OBS de mentira (sin contraseña)
  const vmix = [], obs = [];
  const vs = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); if (u.searchParams.get('Function')) vmix.push(Object.fromEntries(u.searchParams)); res.writeHead(200, { 'Content-Type': 'text/xml' }); res.end('<vmix><version>27</version><edition>4K</edition><inputs></inputs></vmix>'); }).listen(PVMIX);
  const os = new WebSocketServer({ port: POBS });
  os.on('connection', ws => { ws.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.5.0' } }));
    ws.on('message', raw => { const m = JSON.parse(raw); if (m.op === 1) return ws.send(JSON.stringify({ op: 2, d: {} })); if (m.op !== 6) return;
      const { requestType: t, requestId, requestData: d = {} } = m.d; obs.push({ t, d });
      const r = t === 'GetSceneList' ? { currentProgramSceneName: 'Plató', scenes: [{ sceneName: 'Cam Ana' }, { sceneName: 'Plató' }] }
        : t === 'GetSceneItemId' ? { sceneItemId: d.sourceName === 'Webcam Ana' ? 7 : 8 } : t === 'GetVideoSettings' ? { baseWidth: 1280, baseHeight: 720 }
        : t === 'GetSceneItemList' ? { sceneItems: [{ sceneItemId: 7, sourceName: 'Webcam Ana' }, { sceneItemId: 9, sourceName: 'PlatóLive · Grafismo (transparente)' }, { sceneItemId: 8, sourceName: 'Webcam Bea' }] } : {};
      if (t === 'GetSceneItemId' && d.sourceName === 'No existe') return ws.send(JSON.stringify({ op: 7, d: { requestId, requestStatus: { result: false, code: 600, comment: 'No scene items were found' } } }));
      ws.send(JSON.stringify({ op: 7, d: { requestId, requestStatus: { result: true, code: 100 }, responseData: r } })); }); });

  // Proyecto: preguntas con una acción para vMix y otra para OBS, y cámaras de los jugadores en los dos
  const P = await j('/api/proyecto'); const ep = P.episodios.find(x => x.nombre === 'Ejemplo · Preguntas con opciones'), pl = P.plantillas.find(x => x.id === ep.plantillaId);
  pl.vmix = [{ evento: 'correcta', funcion: 'Cut', input: '{camara}', retardo: 0 }, { mezclador: 'obs', evento: 'correcta', funcion: 'escena', input: '{camara}', retardo: 0 }, { mezclador: 'obs', evento: 'correcta', funcion: 'mostrar', input: 'Confeti', valor: 'Plató' }];
  ep.jugadores[0].camara = '3'; ep.jugadores[0].escenaObs = 'Cam Ana'; ep.jugadores[0].fuenteObs = 'Webcam Ana';
  P.ajustes.vmix = { ip: '127.0.0.1', puerto: PVMIX }; P.ajustes.mezclador = 'vmix';
  assert.ok(!(await j('/api/proyecto', { method: 'PUT', body: P })).error);
  assert.strictEqual((await j('/api/proyecto')).ajustes.mezclador, 'vmix', 'el mezclador se guarda en el proyecto');
  await j('/api/obs', { body: { accion: 'conectar', host: '127.0.0.1', puerto: POBS, clave: '', automatizaciones: [] } }); await espera(300);

  const ronda = async () => { await j('/atajo/cargar/' + encodeURIComponent(ep.id)); await espera(200); await j('/atajo/reiniciar'); await espera(150); vmix.length = 0; obs.length = 0; await j('/atajo/mod/mostrarPregunta'); await j('/atajo/mod/mostrarOpciones'); /* 3.17 (PL-017): en orden, como en el panel */ await j('/atajo/mod/revelar'); await espera(300); };
  const obsPide = t => obs.filter(x => x.t === t);
  // Solo vMix: corta a la entrada 3 del jugador con turno; OBS no recibe nada
  await ronda();
  assert.deepStrictEqual(vmix.map(x => [x.Function, x.Input]), [['Cut', '3']]); assert.strictEqual(obsPide('SetCurrentProgramScene').length, 0);
  // Solo OBS: escena del jugador y la fuente «Confeti» en la escena «Plató»; vMix no recibe nada
  P.ajustes.mezclador = 'obs'; await j('/api/proyecto', { method: 'PUT', body: P }); await ronda();
  assert.strictEqual(vmix.length, 0, 'con OBS no se habla con vMix');
  assert.deepStrictEqual(obsPide('SetCurrentProgramScene').map(x => x.d.sceneName), ['Cam Ana']);
  assert.deepStrictEqual(obsPide('SetSceneItemEnabled').map(x => [x.d.sceneName, x.d.sceneItemEnabled]), [['Plató', true]]);
  // Los dos
  P.ajustes.mezclador = 'ambos'; await j('/api/proyecto', { method: 'PUT', body: P }); await ronda();
  assert.strictEqual(vmix.length, 1); assert.strictEqual(obsPide('SetCurrentProgramScene').length, 1);
  // Ninguno: no sale nada
  P.ajustes.mezclador = 'ninguno'; await j('/api/proyecto', { method: 'PUT', body: P }); await ronda();
  assert.strictEqual(vmix.length + obsPide('SetCurrentProgramScene').length, 0);
  // Ensayo: tampoco
  P.ajustes.mezclador = 'ambos'; await j('/api/proyecto', { method: 'PUT', body: P });
  await j('/atajo/cargar/' + encodeURIComponent(ep.id)); await espera(200); await j('/atajo/reiniciar'); await j('/atajo/ensayo/on'); await espera(150); vmix.length = 0; obs.length = 0; await j('/atajo/mod/mostrarPregunta'); await j('/atajo/mod/mostrarOpciones'); /* 3.17 (PL-017): en orden, como en el panel */ await j('/atajo/mod/revelar'); await espera(300);
  assert.strictEqual(vmix.length + obsPide('SetCurrentProgramScene').length, 0, 'en ensayo no se manda nada'); await j('/atajo/ensayo/off');

  // Encajar en OBS: posición y caja escaladas al lienzo de 1280×720, recorte a la caja y el grafismo encima
  obs.length = 0;
  const x = await j('/api/obs', { body: { accion: 'encajar', escena: 'Plató', items: [{ fuente: 'Webcam Ana', x: 120, y: 780, w: 480, h: 270 }, { fuente: 'No existe', x: 0, y: 0, w: 10, h: 10 }] } });
  assert.deepStrictEqual(x.hechas, ['Webcam Ana']); assert.deepStrictEqual(x.faltan, ['No existe']);
  const tr = obsPide('SetSceneItemTransform')[0].d; assert.strictEqual(tr.sceneItemId, 7);
  assert.deepStrictEqual([tr.sceneItemTransform.positionX, tr.sceneItemTransform.positionY, tr.sceneItemTransform.boundsWidth, tr.sceneItemTransform.boundsHeight], [80, 520, 320, 180]);
  assert.strictEqual(tr.sceneItemTransform.boundsType, 'OBS_BOUNDS_SCALE_OUTER'); assert.ok(tr.sceneItemTransform.cropToBounds);
  assert.deepStrictEqual(obsPide('SetSceneItemIndex').map(y => [y.d.sceneItemId, y.d.sceneItemIndex]), [[9, 2]], 'el grafismo queda arriba del todo');

  await j('/api/obs', { body: { accion: 'desconectar' } }); os.close(); vs.close();
  console.log('OK: 3.10 (vMix, OBS, los dos o ninguno; {camara} en cada mezclador; ensayo; encajar en OBS)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
