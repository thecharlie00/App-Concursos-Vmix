'use strict';
/*
 * OBS Studio por obs-websocket 5 (viene de serie en OBS 28 o posterior: Herramientas → Ajustes del servidor WebSocket).
 * Cambiar de escena, mostrar u ocultar fuentes, grabar, guardar la repetición, silenciar…
 * y añadir las salidas de PlatóLive como fuentes de navegador en un clic.
 */
const WebSocket = require('ws'), crypto = require('crypto');
const sha = t => crypto.createHash('sha256').update(t).digest('base64');

function crearObs({ leer, alEstado }) {
  let ws = null, reintento = null, n = 0, quiere = false, espera = 1000; // reintentos: 1 s, 2 s, 4 s… hasta 30 s
  const pend = new Map();
  let estado = { conectado: false, error: '', escenas: [], escena: '', version: '' };
  const avisar = c => { estado = Object.assign({}, estado, c); try { alEstado(estado); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } };
  function conectar() {
    desconectar(); const c = leer() || {}; quiere = true;
    const url = `ws://${c.host || '127.0.0.1'}:${Number(c.puerto) || 4455}`;
    let sock; try { sock = ws = new WebSocket(url, { handshakeTimeout: 5000 }); } catch (e) { return avisar({ conectado: false, error: e.message }); }
    sock.on('message', raw => {
      let m; try { m = JSON.parse(raw); } catch (e) { return; }
      if (m.op === 0) { // Hello: si OBS tiene contraseña, manda reto y sal
        const d = { rpcVersion: 1, eventSubscriptions: 4 /* escenas */ };
        if (m.d.authentication) d.authentication = sha(sha(String(c.clave || '') + m.d.authentication.salt) + m.d.authentication.challenge);
        sock.send(JSON.stringify({ op: 1, d })); estado.version = m.d.obsWebSocketVersion || '';
      } else if (m.op === 2) { espera = 1000; avisar({ conectado: true, error: '' }); refrescar().catch(() => { /* no es crítico: si falla, se sigue sin ello */ }); }
      else if (m.op === 5 && m.d.eventType === 'CurrentProgramSceneChanged') avisar({ escena: m.d.eventData.sceneName });
      else if (m.op === 5 && /^Scene(Created|Removed|NameChanged)$/.test(m.d.eventType)) refrescar().catch(() => { /* no es crítico: si falla, se sigue sin ello */ });
      else if (m.op === 7) { const p = pend.get(m.d.requestId); if (!p) return; pend.delete(m.d.requestId); clearTimeout(p.t); const st = m.d.requestStatus || {}; st.result ? p.ok(m.d.responseData || {}) : p.mal(new Error(st.comment || 'OBS no ha podido hacerlo (código ' + st.code + ')')); }
    });
    sock.on('close', (codigo, motivo) => {
      if (ws !== sock) return; ws = null;
      for (const p of pend.values()) p.mal(new Error('Se ha cortado la conexión con OBS')); pend.clear();
      const err = codigo === 4009 ? 'La contraseña de OBS no es correcta' : estado.conectado ? 'Se ha perdido la conexión con OBS' : (estado.error || 'No se encuentra OBS. ¿Está abierto y con el servidor WebSocket activado?');
      avisar({ conectado: false, error: err });
      if (quiere && codigo !== 4009) { reintento = setTimeout(conectar, espera); espera = Math.min(30000, espera * 2); }
    });
    sock.on('error', e => { estado.error = /ECONNREFUSED/.test(e.message) ? 'No se encuentra OBS. ¿Está abierto y con el servidor WebSocket activado?' : 'OBS: ' + e.message; });
  }
  function desconectar() { quiere = false; clearTimeout(reintento); if (ws) { const w = ws; ws = null; try { w.close(); } catch (e) { /* ya estaba cerrada */ } } if (estado.conectado) avisar({ conectado: false }); }
  function pedir(requestType, requestData) {
    return new Promise((ok, mal) => {
      if (!ws || !estado.conectado) return mal(new Error('OBS no está conectado'));
      const requestId = 'r' + (++n), t = setTimeout(() => { pend.delete(requestId); mal(new Error('OBS no contesta')); }, 6000);
      pend.set(requestId, { ok, mal, t }); ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
    });
  }
  async function refrescar() { const r = await pedir('GetSceneList'); avisar({ escenas: (r.scenes || []).map(s => s.sceneName).reverse(), escena: r.currentProgramSceneName || '' }); }
  async function itemId(escena, fuente) { const r = await pedir('GetSceneItemId', { sceneName: escena, sourceName: fuente }); return r.sceneItemId; }
  // Órdenes con la misma sintaxis que los atajos: escena/<nombre>, fuente/<escena>/<fuente>/on|off|alternar, grabar/on|off, repeticion, silenciar/<audio>/on|off|alternar, stream/on|off
  async function orden(partes) {
    const [q, a, b, c] = partes.map(x => decodeURIComponent(x || ''));
    if (q === 'escena') return pedir('SetCurrentProgramScene', { sceneName: a });
    if (q === 'fuente') {
      const esc = a === '*' || !a ? estado.escena : a, id = await itemId(esc, b);
      let v = c === 'on' ? true : c === 'off' ? false : null;
      if (v === null) v = !(await pedir('GetSceneItemEnabled', { sceneName: esc, sceneItemId: id })).sceneItemEnabled;
      return pedir('SetSceneItemEnabled', { sceneName: esc, sceneItemId: id, sceneItemEnabled: v });
    }
    if (q === 'grabar') return pedir(a === 'off' ? 'StopRecord' : a === 'pausa' ? 'ToggleRecordPause' : 'StartRecord');
    if (q === 'stream') return pedir(a === 'off' ? 'StopStream' : 'StartStream');
    if (q === 'repeticion') return pedir('SaveReplayBuffer');
    if (q === 'silenciar') return a && (b === 'on' || b === 'off') ? pedir('SetInputMute', { inputName: a, inputMuted: b === 'on' }) : pedir('ToggleInputMute', { inputName: a });
    if (q === 'media') return pedir('TriggerMediaInputAction', { inputName: a, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_' + ({ parar: 'STOP', pausa: 'PAUSE' }[b] || 'RESTART') });
    throw new Error('Orden de OBS desconocida: ' + q);
  }
  // Añade (o actualiza) las salidas de PlatóLive como fuentes de navegador en una escena
  async function anadirSalidas(escena, salidas) {
    escena = escena || estado.escena; if (!escena) throw new Error('Elige una escena');
    const hechas = []; let lienzo = { baseWidth: 1920, baseHeight: 1080 };
    try { lienzo = await pedir('GetVideoSettings'); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
    for (const s of salidas) {
      const ajustes = { url: s.url, width: 1920, height: 1080, reroute_audio: true, shutdown: false, restart_when_active: false, css: '' };
      const lista = (await pedir('GetInputList', { inputKind: 'browser_source' })).inputs || [];
      if (lista.some(i => i.inputName === s.nombre)) {
        await pedir('SetInputSettings', { inputName: s.nombre, inputSettings: ajustes });
        try { await itemId(escena, s.nombre); } catch (e) { await pedir('CreateSceneItem', { sceneName: escena, sourceName: s.nombre }); }
      } else await pedir('CreateInput', { sceneName: escena, inputName: s.nombre, inputKind: 'browser_source', inputSettings: ajustes, sceneItemEnabled: s.visible !== false });
      // Que ocupe todo el lienzo
      try { const id = await itemId(escena, s.nombre); await pedir('SetSceneItemTransform', { sceneName: escena, sceneItemId: id, sceneItemTransform: { positionX: 0, positionY: 0, boundsType: 'OBS_BOUNDS_STRETCH', boundsWidth: lienzo.baseWidth || 1920, boundsHeight: lienzo.baseHeight || 1080 } }); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
      hechas.push(s.nombre);
    }
    return hechas;
  }
  // Encaja las cámaras de OBS en los huecos de la salida (coordenadas de 1920×1080) y deja el grafismo de PlatóLive por encima
  async function encajar(escena, items, capa) {
    escena = escena || estado.escena; if (!escena) throw new Error('Elige una escena');
    let lz = { baseWidth: 1920, baseHeight: 1080 }; try { lz = await pedir('GetVideoSettings'); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
    const sx = (lz.baseWidth || 1920) / 1920, sy = (lz.baseHeight || 1080) / 1080, hechas = [], faltan = [];
    for (const it of items) {
      let id; try { id = await itemId(escena, it.fuente); } catch (e) { faltan.push(it.fuente); continue; }
      await pedir('SetSceneItemTransform', { sceneName: escena, sceneItemId: id, sceneItemTransform: { alignment: 5, positionX: Math.round(it.x * sx), positionY: Math.round(it.y * sy), rotation: 0,
        boundsType: 'OBS_BOUNDS_SCALE_OUTER', boundsAlignment: 0, boundsWidth: Math.max(2, Math.round(it.w * sx)), boundsHeight: Math.max(2, Math.round(it.h * sy)), cropToBounds: true, cropLeft: 0, cropRight: 0, cropTop: 0, cropBottom: 0 } });
      hechas.push(it.fuente);
    }
    if (capa) try { const l = (await pedir('GetSceneItemList', { sceneName: escena })).sceneItems || [], c = l.find(x => x.sourceName === capa); if (c) await pedir('SetSceneItemIndex', { sceneName: escena, sceneItemId: c.sceneItemId, sceneItemIndex: l.length - 1 }); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
    return { hechas, faltan };
  }
  return { encajar, conectar, desconectar, orden, anadirSalidas, refrescar, pedir, estado: () => estado };
}
module.exports = { crearObs, sha };
