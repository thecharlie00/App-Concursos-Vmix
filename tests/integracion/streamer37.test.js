// PlatóLive 3.7: funciones para streamers. «El chat adivina» con el chat de Twitch (de mentira), ranking del chat,
// cuenta de Twitch (API y EventSub de mentira): encuesta nativa sumada a la votación, predicción, avisos y reglas.
const assert = require('assert'), http = require('http'), { WebSocketServer } = require('ws');
const CJ = require('../../server/chatjuego'), { MODULOS, EJEMPLOS, reglasCon } = require('../../server/modulos');
const PUERTO = Number(process.env.PUERTO || 8770), B = 'http://localhost:' + PUERTO;
const espera = ms => new Promise(r => setTimeout(r, ms));
const j = async (u, o) => (await fetch(B + u, o && { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body || {}) })).json();
const post = (u, body) => j(u, { body });
const estado = async () => (await j('/api/directo/estado')).estado;

(async () => {
  /* ---- unidades: comparar respuestas ---- */
  assert.strictEqual(CJ.normalizar('  ¡El Búho!  '), 'buho');
  assert.ok(CJ.coincide('torre eifel', 'Torre Eiffel', true), 'una errata en respuesta larga');
  assert.ok(!CJ.coincide('torre eifel', 'Torre Eiffel', false), 'sin tolerancia no vale');
  assert.ok(!CJ.coincide('mar', 'Marte', true), 'palabras cortas: exactas');
  assert.ok(CJ.coincide('GANSO', 'Oca / Ganso', true), 'alternativas con /');
  assert.ok(CJ.coincide('la tortilla de patatas', 'Tortilla de patatas', true), 'artículo delante');
  assert.ok(CJ.coincide('canción del verano', 'Canción del verano – Grupo Inventado', true), 'título sin artista');
  assert.ok(!CJ.coincide('', 'x', true));
  // Cada concurso del chat sabe qué respuestas valen ahora mismo
  for (const id of CJ.MODULOS_CHAT) {
    const M = MODULOS[id], c = EJEMPLOS[id]; assert.ok(M && c, id);
    let st = M.init(c, reglasCon(id, {}));
    if (id === 'rosco') st = M.aplicar(st, 'empezar', {}, { contenido: c, reglas: reglasCon(id, {}), ahora: 0, jugadores: [{}] }).estado;
    if (id === 'mimica' || id === 'rara') st = M.aplicar(st, 'empezar', {}, { contenido: c, reglas: reglasCon(id, {}), ahora: 0, jugadores: [{}] }).estado;
    if (id === 'respuestas') st = M.aplicar(st, 'mostrarPregunta', {}, { contenido: c, reglas: reglasCon(id, {}), ahora: 0, jugadores: [{}] }).estado;
    const obj = CJ.objetivos(id, st, c.items || [], M);
    assert.ok(obj.length, 'objetivos de ' + id);
    // la acción indicada existe y aplicada no rompe
    const r = M.aplicar(st, obj[0].accion, obj[0].args, { contenido: c, reglas: reglasCon(id, {}), ahora: 5000, jugadores: [{}, {}] });
    assert.ok(r && r.estado, id); assert.notDeepStrictEqual(r.estado, st, id + ': la acción del chat cambia el estado');
  }
  // Ranking
  const R = {}; CJ.sumarRanking(R, 'twitch:a', 'Ana', '#f00', 10); CJ.sumarRanking(R, 'twitch:b', 'Bea', '', 10); CJ.sumarRanking(R, 'twitch:a', 'Ana', '', 10);
  assert.deepStrictEqual(CJ.topRanking(R).map(x => [x.n, x.p, x.a]), [['Ana', 20, 2], ['Bea', 10, 1]]);

  /* ---- en el directo: «El chat adivina» ---- */
  const P = await j('/api/proyecto');
  const ep = P.episodios.find(e => { const pl = P.plantillas.find(x => x.id === e.plantillaId); return pl && pl.modulo === 'pistas'; });
  assert.ok(ep, 'hay un episodio de pistas en el ejemplo');
  await j('/atajo/cargar/' + encodeURIComponent(ep.id)); await espera(250);
  await post('/api/chatjuego', { adivina: true, puntos: 15, accion: 'reiniciarRanking' });
  let e = await estado(); const respuesta = ep.contenido.items[e.mod.idx].respuesta, ptsAntes = e.marcador.puntos.slice();
  const tw = new WebSocketServer({ port: PUERTO + 1000 });
  tw.on('connection', ws => ws.on('message', d => {
    if (String(d).startsWith('JOIN')) setTimeout(() => [['zoe', 'no sé'], ['leo', respuesta.toUpperCase() + '!!'], ['zoe', respuesta]].forEach(([u, t]) => ws.send(`@display-name=${u};color=#9146FF :${u}!u@u.tmi.twitch.tv PRIVMSG #canal :${t}\r\n`)), 80);
  }));
  assert.ok(!(await post('/api/chat', { accion: 'twitch', canal: 'canal' })).error);
  await espera(800);
  // 3.16 · Solo sugerir: el chat no resuelve nada por sí solo; el operador ve las sugerencias y decide
  e = await estado(); assert.strictEqual(e.mod.fase, 'jugando', 'sin confirmar no se resuelve');
  let sg = (await j('/api/chat/sugerencias')).lista;
  assert.deepStrictEqual(sg.map(x => x.usuario), ['leo', 'zoe'], 'las dos coincidencias quedan sugeridas, en orden');
  assert.ok((await post('/api/chat/sugerencia', { id: sg[1].id, accion: 'descartar' })).ok, 'descartar una');
  const conf = await post('/api/chat/sugerencia', { id: sg[0].id, accion: 'confirmar' }); assert.ok(conf.ok, JSON.stringify(conf));
  assert.deepStrictEqual(conf.lista, [], 'al confirmar se van las de la misma respuesta');
  await espera(150); e = await estado();
  assert.strictEqual(e.mod.fase, 'acertado', 'el acierto confirmado resuelve la prueba');
  assert.strictEqual(e.chat.gana.n, 'leo', 'el primero que acierta'); assert.strictEqual(e.chat.gana.p, 15);
  assert.deepStrictEqual(e.marcador.puntos, ptsAntes, 'los concursantes no suman por el chat');
  let jg = await j('/api/chatjuego'); assert.deepStrictEqual(jg.top.map(x => [x.n, x.p]), [['leo', 15]], 'zoe llegó tarde');
  const csv = await (await fetch(B + '/api/chatjuego/ranking.csv')).text(); assert.ok(/leo;twitch;15;1/.test(csv), csv);
  await j('/atajo/rankingchat/on'); e = await estado(); assert.ok(e.chat.ranking); assert.strictEqual(e.chat.top[0].n, 'leo');
  await j('/atajo/rankingchat'); e = await estado(); assert.ok(!e.chat.ranking, 'alternar lo quita');
  // Con «adivina» apagado no pasa nada
  await j('/atajo/mod/siguiente'); await post('/api/chatjuego', { adivina: false });
  await post('/api/chat', { accion: 'prueba', texto: ep.contenido.items[1].respuesta }); await espera(150);
  e = await estado(); assert.strictEqual(e.mod.fase, 'jugando'); assert.deepStrictEqual((await j('/api/chat/sugerencias')).lista, []);
  // Una sugerencia de una prueba que ya cambió no vale al confirmarla
  await post('/api/chatjuego', { adivina: true });
  await post('/api/chat', { accion: 'prueba', texto: ep.contenido.items[1].respuesta }); await espera(150);
  sg = (await j('/api/chat/sugerencias')).lista; assert.strictEqual(sg.length, 1);
  await j('/atajo/mod/siguiente'); await espera(100);
  const vieja = await post('/api/chat/sugerencia', { id: sg[0].id, accion: 'confirmar' }); assert.ok(vieja.error, 'ya no está en juego');
  e = await estado(); assert.notStrictEqual(e.mod.fase, 'acertado');
  await post('/api/chat', { accion: 'pararTwitch' }); tw.close();

  /* ---- cuenta de Twitch (de mentira) ---- */
  const llamadas = [];
  let sesionWs = null;
  const api = http.createServer((req, res) => {
    let b = ''; req.on('data', c => b += c); req.on('end', () => {
      const cuerpo = b ? JSON.parse(b) : null; llamadas.push({ m: req.method, u: req.url, cuerpo, auth: req.headers.authorization, cid: req.headers['client-id'] });
      const ok = o => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (req.url === '/oauth2/validate') return req.headers.authorization === 'OAuth tok123' ? ok({ client_id: 'cid1', login: 'micanal', user_id: '42', scopes: [], expires_in: 3600 }) : (res.writeHead(401), res.end('{}'));
      if (req.url === '/helix/eventsub/subscriptions') return ok({ data: [{ id: 's' }] });
      if (req.url === '/helix/polls' && req.method === 'POST') return ok({ data: [{ id: 'poll1', choices: cuerpo.choices }] });
      if (req.url === '/helix/polls' && req.method === 'PATCH') return ok({ data: [{ id: 'poll1', choices: [{ votes: 5 }, { votes: 1 }, { votes: 0 }, { votes: 2 }] }] });
      if (req.url === '/helix/predictions' && req.method === 'POST') return ok({ data: [{ id: 'pr1', title: cuerpo.title, status: 'ACTIVE', outcomes: cuerpo.outcomes.map((o, i) => ({ id: 'o' + i, title: o.title })) }] });
      if (req.url === '/helix/predictions' && req.method === 'PATCH') return ok({ data: [{ id: 'pr1', title: '¿Acertará?', status: cuerpo.status, outcomes: [{ id: 'o0', title: 'Sí' }, { id: 'o1', title: 'No' }] }] });
      res.writeHead(404); res.end('{}');
    });
  }).listen(PUERTO + 1002);
  const es = new WebSocketServer({ port: PUERTO + 1003 });
  es.on('connection', ws => { sesionWs = ws; ws.send(JSON.stringify({ metadata: { message_type: 'session_welcome' }, payload: { session: { id: 'ses1' } } })); });

  let t = await post('/api/twitch', { clientId: 'cid1', accion: 'conectar' });
  assert.ok(/client_id=cid1/.test(t.url) && /channel%3Amanage%3Apolls/.test(t.url) && /redirect_uri=http%3A%2F%2Flocalhost/.test(t.url), t.url);
  const vuelta = await (await fetch(B + '/twitch/vuelta')).text(); assert.ok(/access_token/.test(vuelta));
  t = await post('/api/twitch', { accion: 'token', token: 'tok123' }); assert.ok(!t.error, t.error); assert.strictEqual(t.login, 'micanal');
  await espera(400);
  t = await j('/api/twitch'); assert.ok(t.conectado && t.eventos, 'conectado y escuchando eventos'); assert.ok(!('token' in t), 'el token no sale por la API');
  const subs = llamadas.filter(l => l.u === '/helix/eventsub/subscriptions').map(l => l.cuerpo.type);
  assert.ok(subs.includes('channel.channel_points_custom_reward_redemption.add') && subs.includes('channel.cheer') && subs.includes('channel.raid'), subs.join());
  assert.ok(llamadas.filter(l => l.u.startsWith('/helix')).every(l => l.auth === 'Bearer tok123' && l.cid === 'cid1'), 'cabeceras de la API');

  // Encuesta nativa con la votación; al cerrar, sus votos se suman
  const epP = P.episodios.find(x => x.nombre === 'Ejemplo · Preguntas con opciones');
  await j('/atajo/cargar/' + encodeURIComponent(epP.id)); await espera(250);
  await j('/atajo/votacion/pregunta'); await espera(300);
  const pc = llamadas.find(l => l.u === '/helix/polls' && l.m === 'POST'); assert.ok(pc, 'encuesta creada'); assert.strictEqual(pc.cuerpo.broadcaster_id, '42');
  assert.ok(pc.cuerpo.choices.every(c => c.title.length <= 25), 'títulos recortados a 25');
  await post('/api/chat', { accion: 'prueba', texto: 'a' }); await espera(400);
  await j('/atajo/votacion/cerrar'); await espera(400);
  e = await estado(); assert.strictEqual(e.votacion.total, 9, '1 del chat + 8 de la encuesta'); assert.strictEqual(e.votacion.votos[0], 6);

  // Predicción
  t = await post('/api/twitch', { accion: 'prediccion', a: 'abrir', titulo: '¿Acertará Ana?' }); assert.ok(!t.error, t.error); assert.strictEqual(t.prediccion.estado, 'ACTIVE');
  assert.deepStrictEqual(llamadas.find(l => l.u === '/helix/predictions').cuerpo.outcomes, [{ title: 'Sí' }, { title: 'No' }]);
  t = await post('/api/twitch', { accion: 'prediccion', a: 'bloquear' }); assert.strictEqual(t.prediccion.estado, 'LOCKED');
  t = await post('/api/twitch', { accion: 'prediccion', a: 'resolver', i: 1 }); assert.strictEqual(t.prediccion, null);
  assert.strictEqual(llamadas.filter(l => l.u === '/helix/predictions').pop().cuerpo.winning_outcome_id, 'o1');

  // Avisos y reglas: un canje de «Aplauso» lanza el aviso y la regla arranca el crono
  await post('/api/twitch', { reglas: [{ cuando: 'recompensa', nombre: 'aplauso', hacer: 'crono/iniciar' }, { cuando: 'bits', min: 500, hacer: 'marcador/on' }] });
  sesionWs.send(JSON.stringify({ metadata: { message_type: 'notification' }, payload: { subscription: { type: 'channel.channel_points_custom_reward_redemption.add' }, event: { user_name: 'Pau', reward: { title: 'Aplauso' }, user_input: '' } } }));
  await espera(300); e = await estado();
  assert.strictEqual(e.chat.alerta.tipo, 'recompensa'); assert.strictEqual(e.chat.alerta.quien, 'Pau'); assert.ok(e.crono.corriendo, 'la regla arranca el crono');
  const marc = e.marcador.visible;
  sesionWs.send(JSON.stringify({ metadata: { message_type: 'notification' }, payload: { subscription: { type: 'channel.cheer' }, event: { user_name: 'Iu', bits: 100 } } }));
  await espera(300); e = await estado(); assert.strictEqual(e.chat.alerta.cantidad, 100); assert.strictEqual(e.marcador.visible, marc, '100 bits no llegan al mínimo de 500');
  sesionWs.send(JSON.stringify({ metadata: { message_type: 'notification' }, payload: { subscription: { type: 'channel.raid' }, event: { from_broadcaster_user_name: 'OtroCanal', viewers: 80 } } }));
  await espera(300); e = await estado(); assert.strictEqual(e.chat.alerta.tipo, 'raid'); assert.strictEqual(e.chat.alerta.quien, 'OtroCanal');
  t = await post('/api/twitch', { accion: 'desconectar' }); assert.ok(!t.conectado && !t.login);
  api.close(); es.close();
  console.log('OK: 3.7 (el chat adivina, ranking del chat, encuesta y predicción de Twitch, avisos y reglas)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
