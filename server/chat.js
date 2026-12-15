'use strict';
// Chat en directo de Twitch y YouTube: el público vota escribiendo A, B, C… (o 1, 2, 3…) en el chat,
// y los mensajes pueden salir en pantalla (pieza «Chat»).
// Twitch: lectura anónima por IRC sobre WebSocket (no hace falta cuenta ni clave).
// YouTube: API de datos v3 con una clave de API del usuario y la dirección o el ID del directo.
const WebSocket = require('ws');

const TWITCH_WS = process.env.PLATOLIVE_TWITCH_WS || 'wss://irc-ws.chat.twitch.tv:443';
const YT_API = process.env.PLATOLIVE_YT_API || 'https://www.googleapis.com/youtube/v3';
// Kick: el chat va por Pusher (lectura pública, sin cuenta). La clave de la app de Kick puede cambiar: se puede pasar por variable de entorno.
const KICK_WS = process.env.PLATOLIVE_KICK_WS || 'wss://ws-us2.pusher.com/app/' + (process.env.PLATOLIVE_KICK_CLAVE || '32cbd69e4b950bf97679') + '?protocol=7&client=js&version=8.4.0&flash=false';
const KICK_API = process.env.PLATOLIVE_KICK_API || 'https://kick.com/api/v2/channels';
const canalKick = s => String(s || '').trim().replace(/^https?:\/\/(www\.)?kick\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0].toLowerCase();
// Mensaje de Kick: quita los emotes «[emote:123:nombre]» y deja el nombre
const textoKick = t => String(t || '').replace(/\[emote:\d+:([^\]]*)\]/g, '$1').trim();

// «A», «b», «!a», «!votar 2», «vote c», «2»… → índice de opción (o -1)
function leerVoto(texto, nOpciones) {
  const m = /^\s*!?\s*(?:vot[oae]r?|vote)?\s*([a-h]|[1-8])\s*[.!]?\s*$/i.exec(String(texto || ''));
  if (!m) return -1;
  const c = m[1].toLowerCase(), i = /\d/.test(c) ? Number(c) - 1 : c.charCodeAt(0) - 97;
  return i >= 0 && i < nOpciones ? i : -1;
}
// Canal de Twitch desde «midcanal», «#midcanal» o «https://twitch.tv/midcanal»
const canalTwitch = s => String(s || '').trim().replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '').replace(/^#/, '').split(/[/?#]/)[0].toLowerCase();
// ID del vídeo de YouTube desde la dirección (watch?v=, youtu.be/, /live/) o el propio ID
function videoYouTube(s) {
  s = String(s || '').trim(); let m;
  if ((m = /[?&]v=([\w-]{11})/.exec(s)) || (m = /youtu\.be\/([\w-]{11})/.exec(s)) || (m = /\/(?:live|shorts|embed)\/([\w-]{11})/.exec(s))) return m[1];
  return /^[\w-]{11}$/.test(s) ? s : '';
}
// Mensaje IRC de Twitch con etiquetas (IRCv3) → { usuario, nombre, color, texto } o null
function leerIrc(linea) {
  const m = /^(?:@(\S+) )?:(\w+)!\S+ PRIVMSG #\S+ :(.*)$/.exec(linea); if (!m) return null;
  const tags = {}; (m[1] || '').split(';').forEach(t => { const i = t.indexOf('='); if (i > 0) tags[t.slice(0, i)] = t.slice(i + 1).replace(/\\s/g, ' '); });
  const r = { usuario: m[2], nombre: tags['display-name'] || m[2], color: tags.color || '', texto: m[3] };
  const b = tags.badges || ''; if (/broadcaster\/|moderator\//.test(b)) r.mod = true; if (/subscriber\/|founder\//.test(b)) r.sub = true;
  return r;
}

function crearChat({ alMensaje, alEstado }) {
  const st = { twitch: { activo: false, conectado: false, canal: '', error: '' }, youtube: { activo: false, conectado: false, video: '', error: '' }, kick: { activo: false, conectado: false, canal: '', sala: '', error: '' }, mensajes: 0 };
  const recientes = [];
  const informar = () => alEstado && alEstado(info());
  function llega(plataforma, m) {
    st.mensajes++;
    const msg = { plataforma, usuario: String(m.usuario || '').slice(0, 60), nombre: String(m.nombre || m.usuario || '').slice(0, 40), mod: !!m.mod, sub: !!m.sub, color: /^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : '', texto: String(m.texto || '').slice(0, 300), hora: Date.now() };
    recientes.push(msg); if (recientes.length > 50) recientes.shift();
    alMensaje && alMensaje(msg);
  }

  /* ---------------- Twitch ---------------- */
  let tw = null, twReintento = null;
  function twitch(canal) {
    pararTwitch(); canal = canalTwitch(canal); if (!canal) throw new Error('Escribe el canal de Twitch');
    Object.assign(st.twitch, { activo: true, canal, error: '', conectado: false });
    const abrir = () => {
      const ws = tw = new WebSocket(TWITCH_WS);
      ws.on('open', () => { ws.send('CAP REQ :twitch.tv/tags'); ws.send('PASS SCHMOOPIIE'); ws.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000))); ws.send('JOIN #' + canal); });
      ws.on('message', data => String(data).split('\r\n').forEach(l => {
        if (!l) return;
        if (l.startsWith('PING')) { ws.send(l.replace('PING', 'PONG')); return; }
        if (/ 366 /.test(l) || / JOIN #/.test(l)) { if (!st.twitch.conectado) { st.twitch.conectado = true; st.twitch.error = ''; informar(); } return; }
        const m = leerIrc(l); if (m) llega('twitch', m);
      }));
      ws.on('error', e => { st.twitch.error = 'Twitch: ' + e.message; });
      ws.on('close', () => { if (tw !== ws) return; st.twitch.conectado = false; informar(); if (st.twitch.activo) twReintento = setTimeout(abrir, 4000); });
    };
    abrir(); informar();
  }
  function pararTwitch() { clearTimeout(twReintento); st.twitch.activo = false; st.twitch.conectado = false; if (tw) { const w = tw; tw = null; try { w.close(); } catch (e) { /* ya estaba cerrada */ } } }

  /* ---------------- YouTube ---------------- */
  let ytT = null, ytGen = 0;
  async function pedirYt(ruta, q) {
    const u = new URL(YT_API + ruta); Object.entries(q).forEach(([k, v]) => v !== undefined && u.searchParams.set(k, v));
    const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status));
    return j;
  }
  async function youtube(direccion, clave) {
    pararYoutube(); const video = videoYouTube(direccion);
    if (!video) throw new Error('Pega la dirección del directo de YouTube (o su ID de 11 caracteres)');
    if (!clave) throw new Error('Falta la clave de la API de YouTube');
    const gen = ++ytGen; Object.assign(st.youtube, { activo: true, video, error: '', conectado: false });
    const v = await pedirYt('/videos', { part: 'liveStreamingDetails', id: video, key: clave });
    const chatId = (((v.items || [])[0] || {}).liveStreamingDetails || {}).activeLiveChatId;
    if (!chatId) { st.youtube.activo = false; throw new Error('Ese vídeo no tiene un chat en directo activo'); }
    let token, primera = true;
    const leer = async () => {
      if (gen !== ytGen) return;
      let espera = 5000;
      try {
        const r = await pedirYt('/liveChat/messages', { liveChatId: chatId, part: 'snippet,authorDetails', key: clave, pageToken: token, maxResults: 200 });
        token = r.nextPageToken; espera = Math.max(3000, Number(r.pollingIntervalMillis) || 5000);
        if (!st.youtube.conectado) { st.youtube.conectado = true; st.youtube.error = ''; informar(); }
        if (!primera) (r.items || []).forEach(it => { const s = it.snippet || {}, a = it.authorDetails || {}; if (s.type && s.type !== 'textMessageEvent') return; llega('youtube', { usuario: a.channelId, nombre: a.displayName, texto: s.displayMessage || (s.textMessageDetails || {}).messageText }); });
        primera = false; // lo anterior a conectar no cuenta
      } catch (e) { st.youtube.error = 'YouTube: ' + e.message; st.youtube.conectado = false; informar(); espera = 10000; }
      if (gen === ytGen && st.youtube.activo) ytT = setTimeout(leer, espera);
    };
    await leer(); informar();
  }
  function pararYoutube() { ytGen++; clearTimeout(ytT); st.youtube.activo = false; st.youtube.conectado = false; }

  /* ---------------- Kick ---------------- */
  let kk = null, kkReintento = null;
  async function kick(canal, sala) {
    pararKick(); canal = canalKick(canal); sala = String(sala || '').trim();
    if (!canal && !sala) throw new Error('Escribe el canal de Kick');
    if (!/^\d+$/.test(sala)) {
      // El número de sala del chat se pide a la web de Kick; si Kick lo bloquea, se puede escribir a mano
      try { const r = await fetch(KICK_API + '/' + encodeURIComponent(canal), { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 PlatoLive' }, signal: AbortSignal.timeout(8000) }); const j = await r.json(); sala = String((j.chatroom || {}).id || ''); }
      catch (e) { sala = ''; }
      if (!sala) throw new Error('Kick no ha dejado leer el canal desde aquí. Escribe el número de sala del chat (en kick.com/api/v2/channels/' + (canal || 'tucanal') + ', campo «chatroom» → «id»).');
    }
    Object.assign(st.kick, { activo: true, canal, sala, error: '', conectado: false });
    const abrir = () => {
      const ws = kk = new WebSocket(KICK_WS);
      ws.on('message', raw => {
        let m; try { m = JSON.parse(raw); } catch (e) { return; }
        if (m.event === 'pusher:connection_established') ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { auth: '', channel: 'chatrooms.' + sala + '.v2' } }));
        else if (m.event === 'pusher:ping') ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
        else if (m.event === 'pusher_internal:subscription_succeeded') { st.kick.conectado = true; st.kick.error = ''; informar(); }
        else if (m.event === 'App\\Events\\ChatMessageEvent') {
          let d = m.data; try { if (typeof d === 'string') d = JSON.parse(d); } catch (e) { return; }
          const se = d.sender || {}, id = se.identity || {}, bs = (id.badges || []).map(b => b.type);
          llega('kick', { usuario: se.slug || se.username, nombre: se.username, color: id.color, texto: textoKick(d.content), mod: bs.includes('moderator') || bs.includes('broadcaster'), sub: bs.includes('subscriber') || bs.includes('founder') });
        }
      });
      ws.on('error', e => { st.kick.error = 'Kick: ' + e.message; });
      ws.on('close', () => { if (kk !== ws) return; st.kick.conectado = false; informar(); if (st.kick.activo) kkReintento = setTimeout(abrir, 4000); });
    };
    abrir(); informar();
  }
  function pararKick() { clearTimeout(kkReintento); st.kick.activo = false; st.kick.conectado = false; if (kk) { const w = kk; kk = null; try { w.close(); } catch (e) { /* ya estaba cerrada */ } } }

  function info() { return { twitch: Object.assign({}, st.twitch), youtube: Object.assign({}, st.youtube), kick: Object.assign({}, st.kick), mensajes: st.mensajes, recientes: recientes.slice(-20) }; }
  function parar() { pararTwitch(); pararYoutube(); pararKick(); informar(); }
  return { twitch, youtube, kick, pararTwitch, pararYoutube, pararKick, parar, info, simular: m => llega(m.plataforma || 'prueba', m) };
}

module.exports = { crearChat, leerVoto, canalTwitch, videoYouTube, leerIrc, canalKick, textoKick };
