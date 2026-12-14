'use strict';
/* OBS falso: servidor obs-websocket v5 con el saludo (Hello, op 0), la autenticación real (sha256 de clave+sal y luego
 * del resultado+reto, en base64) y un registro con hora de cada petición. Se puede hacer lento, que falle o que corte
 * la conexión (para probar la reconexión con espera creciente). modo({ rechazar: true }) corta cada intento nada más
 * conectar, para medir la espera entre reintentos.
 *
 *   const o = await crearObsFalso({ clave: 'secreta' });  // { puerto, peticiones, modo(...), cortar(), cerrar() }
 */
const { WebSocketServer } = require('ws');
const crypto = require('crypto');
const { hora } = require('./vmix-falso');
const sha = s => crypto.createHash('sha256').update(s).digest('base64');

function crearObsFalso({ clave = '', escenas = ['Juego', 'Camara', 'Pausa'] } = {}) {
  const peticiones = [], conexiones = []; let config = { retraso: 0, falla: false }, actual = escenas[0], intentos = 0;
  const salt = crypto.randomBytes(8).toString('base64'), challenge = crypto.randomBytes(8).toString('base64');
  const srv = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  srv.on('connection', ws => {
    intentos++; conexiones.push({ t: hora(), tipo: 'conecta' });
    if (config.rechazar) { conexiones.push({ t: hora(), tipo: 'rechaza' }); return ws.terminate(); } // OBS «cerrado»: acepta el TCP y corta
    ws.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1, authentication: clave ? { salt, challenge } : undefined } }));
    ws.on('close', () => conexiones.push({ t: hora(), tipo: 'cierra' }));
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw); } catch (e) { return ws.close(4002, 'Invalid JSON'); }
      if (m.op === 1) {
        if (clave && (!m.d || m.d.authentication !== sha(sha(clave + salt) + challenge))) return ws.close(4009, 'Authentication failed');
        return ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }));
      }
      if (m.op !== 6) return;
      const { requestType: t, requestId, requestData: d = {} } = m.d; peticiones.push({ t: hora(), tipo: t, datos: d });
      const responder = () => {
        if (ws.readyState !== 1) return;
        if (config.falla) return ws.send(JSON.stringify({ op: 7, d: { requestType: t, requestId, requestStatus: { result: false, code: 500, comment: 'Fallo simulado' } } }));
        let r = {};
        if (t === 'GetSceneList') r = { currentProgramSceneName: actual, scenes: escenas.slice().reverse().map(sceneName => ({ sceneName })) };
        if (t === 'SetCurrentProgramScene' && escenas.includes(d.sceneName)) { actual = d.sceneName; ws.send(JSON.stringify({ op: 5, d: { eventType: 'CurrentProgramSceneChanged', eventData: { sceneName: actual } } })); }
        if (t === 'GetVideoSettings') r = { baseWidth: 1920, baseHeight: 1080 };
        ws.send(JSON.stringify({ op: 7, d: { requestType: t, requestId, requestStatus: { result: true, code: 100 }, responseData: r } }));
      };
      if (config.retraso) setTimeout(responder, config.retraso); else responder();
    });
  });
  return new Promise(ok => srv.on('listening', () => ok({
    puerto: srv.address().port, peticiones, conexiones,
    intentos: () => intentos,
    modo(c) { config = Object.assign({ retraso: 0, falla: false, rechazar: false }, c); },
    escena: () => actual,
    /** Corta todas las conexiones como si OBS se cerrara (el cliente debe reconectar solo) */
    cortar() { srv.clients.forEach(c => c.terminate()); },
    cerrar: () => new Promise(r => { srv.clients.forEach(c => c.terminate()); srv.close(() => r()); })
  })));
}
module.exports = { crearObsFalso, sha };
