// PlatóLive 3.8: comunidad del chat. Chat de Kick (Pusher de mentira), monedas, comandos, tienda, sorteo, apuestas con monedas,
// «Último en pie» con las preguntas de opciones, meta, mensajes del bot y atajos nuevos.
const assert = require('assert'), http = require('http'), WebSocket = require('ws'), { WebSocketServer } = WebSocket;
const { canalKick, textoKick } = require('../../server/chat');
const PUERTO = Number(process.env.PUERTO || 8770), B = 'http://localhost:' + PUERTO;
const espera = ms => new Promise(r => setTimeout(r, ms));
const j = async (u, o) => (await fetch(B + u, o && { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body || {}) })).json();
const post = (u, body) => j(u, { body });
const estado = async () => (await j('/api/directo/estado')).estado;
const di = (nombre, texto) => post('/api/chat', { accion: 'prueba', nombre, texto });

(async () => {
  assert.strictEqual(canalKick('https://kick.com/MiCanal'), 'micanal'); assert.strictEqual(textoKick('hola [emote:1:KEKW]'), 'hola KEKW');
  // Respuestas del bot: llegan al panel de control como mensajes del chat de «PlatóLive»
  const bot = []; const ctl = new WebSocket(`ws://localhost:${PUERTO}/ws?rol=control`);
  ctl.on('message', d => { const m = JSON.parse(d); if (m.t === 'chat' && m.m.plataforma === 'bot') bot.push(m.m.texto); });
  await new Promise(r => ctl.on('open', r));
  const P = await j('/api/proyecto'), epP = P.episodios.find(x => x.nombre === 'Ejemplo · Preguntas con opciones');
  // 3.17 (PL-017): «Siguiente» en la última pregunta ya no hace nada; esta prueba necesita al menos dos preguntas
  // (otra prueba de la misma tanda puede haber dejado el episodio con una sola)
  if (epP.contenido.items.length < 2) { epP.contenido.items.push(Object.assign({}, epP.contenido.items[0], { pregunta: 'Segunda pregunta de prueba' })); await fetch(`http://localhost:${PUERTO}/api/proyecto`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(P) }); }
  await j('/atajo/cargar/' + encodeURIComponent(epP.id)); await espera(250);
  await post('/api/comunidad', { accion: 'reiniciarMonedas', ajustes: { porMensaje: 5, cadaSeg: 60, porVoto: 0, inicial: 100, tienda: [{ cmd: 'aplauso', nombre: 'Aplauso', coste: 30, hacer: 'crono/iniciar', espera: 60 }], comandos: [{ cmd: 'discord', texto: '{usuario} tienes {monedas}' }] } });

  /* ---- monedas y comandos ---- */
  // con «prueba» cada mensaje es de una persona distinta; para ser la misma, se usa Kick de mentira más abajo
  await di('Ana', '!monedas'); await espera(150);
  assert.ok(bot.some(t => /@Ana tienes 105 monedas \(puesto 1\)/.test(t)), bot.join('|'));
  await di('Bea', '!discord'); await espera(150); assert.ok(bot.some(t => /^@Bea tienes 105$/.test(t)), 'comando propio con variables');
  await di('Cris', '!tienda'); await espera(150); assert.ok(bot.some(t => /!aplauso «Aplauso» \(30\)/.test(t)));

  /* ---- Kick: lectura del chat y misma persona en varios mensajes ---- */
  const api = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(req.url === '/channels/micanal' ? { chatroom: { id: 777 } } : {})); }).listen(PUERTO + 1005);
  let sub = null, sock = null;
  const ps = new WebSocketServer({ port: PUERTO + 1004 });
  ps.on('connection', ws => { sock = ws; ws.send(JSON.stringify({ event: 'pusher:connection_established', data: '{}' }));
    ws.on('message', d => { const m = JSON.parse(d); if (m.event === 'pusher:subscribe') { sub = m.data.channel; ws.send(JSON.stringify({ event: 'pusher_internal:subscription_succeeded', channel: sub, data: '{}' })); } }); });
  const kick = (u, texto, badges = []) => sock.send(JSON.stringify({ event: 'App\\Events\\ChatMessageEvent', channel: sub, data: JSON.stringify({ content: texto, sender: { username: u, slug: u.toLowerCase(), identity: { color: '#53FC18', badges: badges.map(type => ({ type })) } } }) }));
  const rk = await post('/api/chat', { accion: 'kick', canal: 'https://kick.com/micanal' }); assert.ok(!rk.error, rk.error);
  await espera(300); assert.strictEqual(sub, 'chatrooms.777.v2'); assert.ok((await j('/api/chat')).kick.conectado);
  kick('Kiko', 'hola'); kick('Kiko', '!aplauso'); await espera(250);
  let e = await estado(); assert.ok(e.crono.corriendo, 'la tienda lanza el atajo'); assert.strictEqual(e.chat.alerta.tipo, 'canje');
  kick('Kiko', '!aplauso'); await espera(150); assert.ok(bot.some(t => /@Kiko «Aplauso» vuelve en/.test(t)), 'espera entre canjes');
  kick('Kiko', '!monedas'); await espera(150); assert.ok(bot.some(t => /@Kiko tienes 75 /.test(t)), '100 + 5 − 30 = 75: ' + bot.slice(-2).join('|'));
  kick('Mod', '!dar kiko 25', ['moderator']); kick('Nadie', '!dar kiko 999'); await espera(200);
  let C = await j('/api/comunidad'); assert.strictEqual(C.top.find(x => x.n === 'Kiko').m, 100, 'solo los moderadores dan monedas');

  /* ---- apuesta con monedas ---- */
  await post('/api/comunidad', { accion: 'apuesta', a: 'abrir', titulo: '¿Acierta?', opciones: ['Sí', 'No'] });
  kick('Kiko', '!apostar 40 si'); kick('Lia', '!apostar 105 2'); kick('Max', '!apostar 50 2'); kick('Max', '!apostar 20 no'); await espera(600);
  e = await estado(); assert.deepStrictEqual(e.chat.apuesta.opciones.map(o => o.total), [40, 125], 'Max cambia su apuesta de 50 a 20');
  kick('Lia', '!apostar 5 1'); await espera(150); // Lia ya no tiene saldo extra (apostó todo): cambia a 5 en Sí
  await post('/api/comunidad', { accion: 'apuesta', a: 'cerrar' }); kick('Zoe', '!apostar 10 1'); await espera(600);
  e = await estado(); assert.deepStrictEqual(e.chat.apuesta.opciones.map(o => o.total), [45, 20]);
  await post('/api/comunidad', { accion: 'apuesta', a: 'resolver', i: 0 }); await espera(150);
  C = await j('/api/comunidad'); const saldo = n => C.top.find(x => x.n === n).m;
  // bote 65: ganan Kiko (40) y Lia (5). Pierden 20 → Kiko 40+17, Lia 5+2
  assert.strictEqual(saldo('Kiko'), 60 + 57); assert.strictEqual(saldo('Lia'), 100 + 7); assert.strictEqual(saldo('Max'), 85);
  e = await estado(); assert.strictEqual(e.chat.apuesta.ganadora, 0);
  await post('/api/comunidad', { accion: 'apuesta', a: 'ocultar' });

  /* ---- sorteo ---- */
  await post('/api/comunidad', { accion: 'sorteo', a: 'abrir', titulo: 'Camiseta', coste: 10, soloSubs: false });
  kick('Kiko', '!participar'); kick('Kiko', '!participar'); kick('Lia', '!participar'); kick('Pobre', '!participar'); await espera(600);
  e = await estado(); assert.strictEqual(e.chat.sorteo.n, 3); assert.ok(e.chat.sorteo.abierto);
  const s1 = await j('/atajo/sorteo/sacar'); assert.ok(s1.ok); await espera(100);
  e = await estado(); assert.ok(['Kiko', 'Lia', 'Pobre'].includes(e.chat.sorteo.ganador.n)); assert.strictEqual(e.chat.sorteo.ruleta.length, 24); assert.strictEqual(e.chat.sorteo.ruleta[23], e.chat.sorteo.ganador.n);
  const g1 = e.chat.sorteo.ganador.n; await j('/atajo/sorteo/sacar'); e = await estado(); assert.notStrictEqual(e.chat.sorteo.ganador.n, g1, 'no repite ganador');
  await j('/atajo/sorteo/ocultar'); e = await estado(); assert.ok(!e.chat.sorteo.visible);

  /* ---- «Último en pie» ---- */
  await j('/atajo/ultimo/inscripcion'); ['Kiko', 'Lia', 'Max', 'Zoe'].forEach(u => kick(u, '!jugar')); await espera(600);
  e = await estado(); assert.strictEqual(e.chat.superv.vivos, 4);
  await j('/atajo/ultimo/empezar'); await j('/atajo/mod/mostrarPregunta'); await j('/atajo/mod/mostrarOpciones'); /* 3.17 (PL-017): en orden, como en el panel */ await espera(100);
  const q = epP.contenido.items[e.mod.idx], ok = q.correcta, mal = ['a', 'b', 'c', 'd'].find(x => x !== ok);
  kick('Kiko', ok.toUpperCase()); kick('Lia', ok); kick('Max', mal); /* Zoe no contesta */ await espera(600);
  e = await estado(); assert.strictEqual(e.chat.superv.respondido, 3);
  await j('/atajo/mod/revelar'); await espera(250);
  e = await estado(); assert.strictEqual(e.chat.superv.vivos, 2); assert.strictEqual(e.chat.superv.caidos, 2); assert.deepStrictEqual(e.chat.superv.nombres.sort(), ['Kiko', 'Lia']);
  await j('/atajo/mod/siguiente'); await j('/atajo/mod/mostrarPregunta'); await j('/atajo/mod/mostrarOpciones'); /* 3.17 (PL-017): en orden, como en el panel */ await espera(100);
  e = await estado(); const q2 = epP.contenido.items[e.mod.idx];
  kick('Lia', q2.correcta); kick('Kiko', ['a', 'b', 'c', 'd'].find(x => x !== q2.correcta)); await espera(200);
  await j('/atajo/mod/revelar'); await espera(250);
  e = await estado(); assert.strictEqual(e.chat.superv.fase, 'fin'); assert.strictEqual(e.chat.superv.ganador, 'Lia');
  assert.ok(bot.some(t => /Lia es el último en pie/.test(t)));
  await j('/atajo/ultimo/ocultar');

  /* ---- meta ---- */
  await post('/api/comunidad', { ajustes: { meta: { activa: true, tipo: 'manual', titulo: 'Meta de prueba', objetivo: 3, actual: 1 } } });
  await j('/atajo/meta/sumar/2'); await espera(100); e = await estado();
  assert.ok(e.chat.meta.visible); assert.strictEqual(e.chat.meta.actual, 3); assert.strictEqual(e.chat.meta.objetivo, 3);
  await j('/atajo/meta/off'); e = await estado(); assert.ok(!e.chat.meta.visible);

  /* ---- CSV y persistencia en disco ---- */
  const csv = await (await fetch(B + '/api/comunidad/monedas.csv')).text(); assert.ok(/;Kiko;kick;107;/.test(csv), csv.slice(0, 300));
  await post('/api/chat', { accion: 'pararKick' }); ps.close(); api.close(); ctl.close();
  console.log('OK: 3.8 (Kick, monedas, comandos, tienda, apuestas, sorteo, «Último en pie», meta y bot)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
