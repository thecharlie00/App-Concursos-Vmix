'use strict';
/*
 * Funciones nativas de Twitch con la cuenta del streamer (opcional):
 *  - Encuestas de Twitch: la votación de PlatóLive abre a la vez una encuesta nativa y suma sus votos.
 *  - Predicciones con puntos de canal («¿Acertará?»): se crean, se bloquean y se resuelven desde el Directo.
 *  - Puntos de canal, bits, suscripciones y raids (EventSub por WebSocket): avisos en pantalla y acciones del concurso.
 * Hace falta una aplicación propia en dev.twitch.tv (gratis) y conectar la cuenta una vez (OAuth en el navegador).
 * El token se queda en este ordenador; nunca sale de él salvo hacia la API de Twitch.
 */
const WebSocket = require('ws');
const API = process.env.PLATOLIVE_TWITCH_API || 'https://api.twitch.tv/helix';
const ID = process.env.PLATOLIVE_TWITCH_ID || 'https://id.twitch.tv/oauth2';
const EVENTSUB = process.env.PLATOLIVE_TWITCH_EVENTSUB || 'wss://eventsub.wss.twitch.tv/ws';
const SCOPES = ['channel:manage:polls', 'channel:manage:predictions', 'channel:read:redemptions', 'bits:read', 'channel:read:subscriptions', 'moderator:read:followers', 'user:write:chat'];

function crearTwitch({ alEvento, alEstado, leer, guardar }) {
  let ws = null, sesion = null, reintento = null, estado = { conectado: false, login: '', error: '', eventos: false };
  const cfg = () => leer() || {};
  const avisar = (cambios) => { estado = Object.assign({}, estado, cambios); try { alEstado(estado); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } };
  async function api(metodo, ruta, cuerpo) {
    const c = cfg(); if (!c.token || !c.clientId) throw new Error('Twitch no está conectado');
    const r = await fetch(API + ruta, { method: metodo, headers: { Authorization: 'Bearer ' + c.token, 'Client-Id': c.clientId, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(8000) });
    const t = await r.text(); let j = {}; try { j = t ? JSON.parse(t) : {}; } catch (e) { /* contenido no válido: se ignora */ }
    if (!r.ok) { const msg = j.message || t || ('HTTP ' + r.status); if (r.status === 401) avisar({ conectado: false, error: 'La conexión con Twitch ha caducado: vuelve a conectar la cuenta' }); throw new Error(msg); }
    return j;
  }
  // Dirección para conectar la cuenta (flujo implícito: el token vuelve en el # de /twitch/vuelta)
  function urlConectar(clientId, vuelta) {
    return `${ID}/authorize?response_type=token&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(vuelta)}&scope=${encodeURIComponent(SCOPES.join(' '))}&force_verify=true`;
  }
  async function validar(token) {
    const r = await fetch(ID + '/validate', { headers: { Authorization: 'OAuth ' + token }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('Twitch no ha aceptado el permiso. Vuelve a conectar.');
    return r.json(); // { client_id, login, user_id, scopes, expires_in }
  }
  async function guardarToken(token) {
    const v = await validar(token), c = cfg();
    if (c.clientId && v.client_id && v.client_id !== c.clientId) throw new Error('El permiso es de otra aplicación de Twitch');
    guardar(Object.assign({}, c, { token, login: v.login, userId: v.user_id, clientId: c.clientId || v.client_id, caduca: Date.now() + (v.expires_in || 0) * 1000 }));
    await conectar(); return { login: v.login };
  }
  function desconectar(olvidar) {
    clearTimeout(reintento); reintento = null; sesion = null;
    if (ws) { try { ws.removeAllListeners(); ws.close(); } catch (e) { /* ya estaba cerrada */ } ws = null; }
    if (olvidar) { const c = cfg(); delete c.token; delete c.login; delete c.userId; guardar(c); }
    avisar({ conectado: false, eventos: false, login: olvidar ? '' : estado.login, error: '' });
  }
  async function conectar() {
    desconectar(false); const c = cfg(); if (!c.token || !c.clientId) return;
    try { const v = await validar(c.token); avisar({ conectado: true, login: v.login, error: '' }); }
    catch (e) { return avisar({ conectado: false, error: e.message }); }
    abrirEventos(EVENTSUB);
  }
  // EventSub por WebSocket: Twitch manda un «welcome» con la sesión; con ella nos suscribimos a lo que interesa
  function abrirEventos(url) {
    try { ws = new WebSocket(url); } catch (e) { return avisar({ eventos: false, error: e.message }); }
    ws.on('message', async raw => {
      let m; try { m = JSON.parse(raw); } catch (e) { return; }
      const tipo = m.metadata && m.metadata.message_type;
      if (tipo === 'session_welcome') { sesion = m.payload.session.id; await suscribir().catch(e => avisar({ error: 'Eventos de Twitch: ' + e.message })); avisar({ eventos: true }); }
      else if (tipo === 'session_reconnect') { const nuevo = m.payload.session.reconnect_url; const viejo = ws; ws = null; abrirEventos(nuevo); setTimeout(() => { try { viejo.removeAllListeners(); viejo.close(); } catch (e) { /* ya estaba cerrada */ } }, 2000); }
      else if (tipo === 'notification') traducir(m.payload.subscription.type, m.payload.event);
    });
    ws.on('close', () => { if (ws && cfg().token) { avisar({ eventos: false }); clearTimeout(reintento); reintento = setTimeout(() => abrirEventos(EVENTSUB), 5000); } });
    ws.on('error', e => avisar({ eventos: false, error: 'Eventos de Twitch: ' + e.message }));
  }
  async function suscribir() {
    const c = cfg(), b = { broadcaster_user_id: c.userId };
    const tipos = [['channel.channel_points_custom_reward_redemption.add', '1', b], ['channel.cheer', '1', b], ['channel.subscribe', '1', b], ['channel.subscription.gift', '1', b], ['channel.raid', '1', { to_broadcaster_user_id: c.userId }], ['channel.follow', '2', { broadcaster_user_id: c.userId, moderator_user_id: c.userId }]];
    for (const [type, version, condition] of tipos) await api('POST', '/eventsub/subscriptions', { type, version, condition, transport: { method: 'websocket', session_id: sesion } }).catch(() => { /* sin respuesta: se vuelve a intentar en el siguiente ciclo */ });
  }
  function traducir(tipo, e) {
    const quien = e.user_name || e.user_login || e.from_broadcaster_user_name || '';
    const login = e.user_login || '';
    if (tipo === 'channel.channel_points_custom_reward_redemption.add') alEvento({ tipo: 'recompensa', quien, login, recompensa: (e.reward || {}).title || '', texto: e.user_input || '' });
    else if (tipo === 'channel.cheer') alEvento({ tipo: 'bits', login: e.is_anonymous ? '' : login, quien: e.is_anonymous ? 'Anónimo' : quien, cantidad: e.bits || 0, texto: e.message || '' });
    else if (tipo === 'channel.subscribe') { if (!e.is_gift) alEvento({ tipo: 'sub', login, quien, nivel: e.tier }); }
    else if (tipo === 'channel.subscription.gift') alEvento({ tipo: 'regalo', login: e.is_anonymous ? '' : login, quien: e.is_anonymous ? 'Anónimo' : quien, cantidad: e.total || 1 });
    else if (tipo === 'channel.raid') alEvento({ tipo: 'raid', quien, cantidad: e.viewers || 0 });
    else if (tipo === 'channel.follow') alEvento({ tipo: 'seguidor', login, quien });
  }
  /* ---- Encuestas ---- */
  const corto = (t, n) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  async function crearEncuesta(titulo, opciones, segundos) {
    const c = cfg(), r = await api('POST', '/polls', { broadcaster_id: c.userId, title: corto(titulo || 'Votación', 60), choices: opciones.slice(0, 5).map(o => ({ title: corto(o, 25) })), duration: Math.max(15, Math.min(1800, Math.round(segundos || 300))) });
    return (r.data || [])[0] || null;
  }
  async function terminarEncuesta(id) {
    const c = cfg(), r = await api('PATCH', '/polls', { broadcaster_id: c.userId, id, status: 'TERMINATED' });
    const p = (r.data || [])[0] || {}; return (p.choices || []).map(x => x.votes || 0);
  }
  /* ---- Predicciones ---- */
  async function crearPrediccion(titulo, resultados, segundos) {
    const c = cfg(), r = await api('POST', '/predictions', { broadcaster_id: c.userId, title: corto(titulo, 45), outcomes: resultados.slice(0, 10).map(o => ({ title: corto(o, 25) })), prediction_window: Math.max(30, Math.min(1800, Math.round(segundos || 120))) });
    return (r.data || [])[0] || null;
  }
  async function cambiarPrediccion(id, status, ganador) {
    const c = cfg(), body = { broadcaster_id: c.userId, id, status }; if (status === 'RESOLVED') body.winning_outcome_id = ganador;
    const r = await api('PATCH', '/predictions', body); return (r.data || [])[0] || null;
  }
  /* ---- Mensajes en el chat con la cuenta del streamer (respuestas a comandos y mensajes programados) ---- */
  let cola = Promise.resolve();
  function enviarChat(texto) {
    const c = cfg(); if (!estado.conectado || !c.userId) return Promise.resolve(false);
    // en cola y con un segundo entre mensajes, para no pasar del límite de Twitch
    const p = cola.then(() => api('POST', '/chat/messages', { broadcaster_id: c.userId, sender_id: c.userId, message: corto(texto, 480) })).then(() => new Promise(r => setTimeout(() => r(true), 1000)));
    cola = p.catch(() => { /* no es crítico: si falla, se sigue sin ello */ }); return p;
  }
  return { enviarChat, urlConectar, guardarToken, conectar, desconectar, crearEncuesta, terminarEncuesta, crearPrediccion, cambiarPrediccion, estado: () => estado, SCOPES };
}
module.exports = { crearTwitch, SCOPES };
