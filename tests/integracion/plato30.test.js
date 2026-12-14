// PlatóLive 3.0: licencia, chat en directo (votos de Twitch con un Twitch de mentira), generador con IA (con una IA de mentira),
// clasificación animada, piezas propias y pantalla del recinto
const assert = require('assert'), http = require('http'), { WebSocketServer } = require('ws');
const LIC = require('../../server/licencia'), { leerVoto, canalTwitch, videoYouTube, leerIrc } = require('../../server/chat'), IA = require('../../server/ia');
const PUERTO = Number(process.env.PUERTO || 8770), B = 'http://localhost:' + PUERTO;
const espera = ms => new Promise(r => setTimeout(r, ms));
const j = async (u, o) => (await fetch(B + u, o && { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body || {}) })).json();
const post = (u, body) => j(u, { body });

(async () => {
  /* ---- unidades ---- */
  assert.strictEqual(leerVoto('a', 4), 0); assert.strictEqual(leerVoto(' B! ', 4), 1); assert.strictEqual(leerVoto('!votar 3', 4), 2); assert.strictEqual(leerVoto('vote d', 4), 3);
  assert.strictEqual(leerVoto('e', 4), -1); assert.strictEqual(leerVoto('a ver qué pasa', 4), -1); assert.strictEqual(leerVoto('5', 4), -1);
  assert.strictEqual(canalTwitch('https://www.twitch.tv/MiCanal?x=1'), 'micanal'); assert.strictEqual(videoYouTube('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3'), 'dQw4w9WgXcQ');
  assert.strictEqual(videoYouTube('https://youtube.com/live/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.deepStrictEqual(leerIrc('@color=#FF0000;display-name=Ana\\sB :ana!ana@ana.tmi.twitch.tv PRIVMSG #canal :B'), { usuario: 'ana', nombre: 'Ana B', color: '#FF0000', texto: 'B' });
  const aj = { primerUso: Date.now() - 31 * 864e5 }; assert.strictEqual(LIC.estado(aj).edicion, 'gratis'); assert.ok(LIC.estado(aj).marca);
  assert.strictEqual(LIC.estado({}).edicion, 'prueba');
  aj.licencia = 'PL1-eyJ0IjoicHJvIn0.AAAA'; assert.strictEqual(LIC.estado(aj).edicion, 'gratis'); assert.ok(LIC.estado(aj).error, 'clave falsa rechazada');
  const def = { id: 'preguntas', nombre: 'P', descripcion: '', campos: [{ k: 'pregunta', tipo: 'texto' }, { k: 'a', tipo: 'texto' }, { k: 'correcta', tipo: 'select', opciones: [['a', 'A'], ['b', 'B']], def: 'a' }, { k: 'imagen', tipo: 'imagen' }] };
  assert.deepStrictEqual(IA.extraerItems('```json\n[{"pregunta":"¿Q?","a":"x","correcta":"B","imagen":"http://x"}]\n```', def), [{ pregunta: '¿Q?', a: 'x', correcta: 'b', imagen: '' }]);

  /* ---- licencia por la API ---- */
  const L = await j('/api/licencia'); assert.strictEqual(L.edicion, 'prueba'); assert.ok(L.diasPrueba > 0);
  assert.ok((await post('/api/licencia', { clave: 'PL1-xx.yy' })).error, 'clave no válida da error');

  /* ---- clasificación y piezas ---- */
  await j('/atajo/cargar/' + encodeURIComponent('Ejemplo · Preguntas con opciones')); await espera(300);
  const P = await j('/api/proyecto'), ep = P.episodios.find(e => e.nombre === 'Ejemplo · Preguntas con opciones'), pl = P.plantillas.find(x => x.id === ep.plantillaId);
  pl.escena.piezas = [{ id: 'logo1', tipo: 'texto', nombre: 'Rótulo', texto: '{episodio}', x: 80, y: 900, visible: true }];
  await j('/api/proyecto', { method: 'PUT', body: P }); await espera(200);
  await j('/atajo/puntos/1/300'); await j('/atajo/clasificacion/on'); await espera(200);
  let e = (await j('/api/directo/estado')).estado; assert.ok(e.clasificacion.visible, 'clasificación en pantalla'); assert.strictEqual(e.clasificacion.modo, 'ronda');
  await j('/atajo/clasificacion/off'); await j('/atajo/pieza/logo1'); await espera(200);
  e = (await j('/api/directo/estado')).estado; assert.ok(!e.clasificacion.visible); assert.strictEqual(e.piezas.logo1, false, 'pieza apagada');
  await j('/atajo/pieza/logo1/on'); e = (await j('/api/directo/estado')).estado; assert.strictEqual(e.piezas.logo1, true, 'pieza encendida');

  /* ---- chat: votos desde el chat (prueba y Twitch de mentira) ---- */
  await j('/atajo/votacion/pregunta'); await espera(100);
  await post('/api/chat', { accion: 'prueba', texto: 'b' }); await post('/api/chat', { accion: 'prueba', texto: 'hola' }); await espera(450);
  e = (await j('/api/directo/estado')).estado; assert.strictEqual(e.votacion.total, 1); assert.strictEqual(e.votacion.votos[1], 1);
  const tw = new WebSocketServer({ port: PUERTO + 1000 }); let unido = '';
  tw.on('connection', ws => ws.on('message', d => {
    const l = String(d); if (l.startsWith('JOIN')) { unido = l; ws.send(':justinfan!x JOIN #micanal\r\n');
      setTimeout(() => ['A', 'a', 'c', 'gg'].forEach((t, i) => ws.send(`@display-name=U${i};color=#00FF00 :u${i === 1 ? 0 : i}!u@u.tmi.twitch.tv PRIVMSG #micanal :${t}\r\n`)), 100); }
  }));
  const r = await post('/api/chat', { accion: 'twitch', canal: 'https://twitch.tv/MiCanal' }); assert.ok(!r.error, r.error);
  await espera(900);
  assert.strictEqual(unido, 'JOIN #micanal');
  e = (await j('/api/directo/estado')).estado;
  assert.strictEqual(e.votacion.total, 3, 'U0 vota dos veces (cuenta una), U2 vota C, «gg» no es voto'); assert.strictEqual(e.votacion.votos[0], 1); assert.strictEqual(e.votacion.votos[2], 1);
  const ci = await j('/api/chat'); assert.ok(ci.twitch.conectado); assert.ok(ci.recientes.some(m => m.nombre === 'U3' && m.texto === 'gg'));
  await post('/api/chat', { accion: 'pararTwitch' }); tw.close();

  /* ---- generador con IA (Anthropic de mentira) ---- */
  let pedido = null;
  const falsa = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => { pedido = { cab: req.headers, cuerpo: JSON.parse(b) };
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ content: [{ type: 'text', text: 'Aquí tienes:\n[{"pregunta":"¿Capital de Francia?","a":"París","b":"Roma","c":"Berlín","d":"Madrid","correcta":"a"},{"pregunta":"¿2+2?","a":"3","b":"4","correcta":"b"}]' }] })); }); }).listen(PUERTO + 1001);
  assert.ok((await post('/api/ia/generar', { modulo: 'preguntas', tema: 'x' })).error, 'sin clave da error');
  await post('/api/ia', { proveedor: 'anthropic', clave: 'sk-prueba-1234' });
  assert.strictEqual((await j('/api/ia')).clave, '••••1234', 'la clave no se devuelve entera');
  const g = await post('/api/ia/generar', { modulo: 'preguntas', tema: 'Geografía', n: 2 });
  assert.ok(!g.error, g.error); assert.strictEqual(g.items.length, 2); assert.strictEqual(g.items[1].correcta, 'b'); assert.strictEqual(g.items[1].c, '');
  assert.strictEqual(pedido.cab['x-api-key'], 'sk-prueba-1234'); assert.ok(/Geografía/.test(pedido.cuerpo.messages[0].content));
  falsa.close();

  /* ---- pantalla del recinto ---- */
  const rc = await fetch(B + '/recinto'); assert.strictEqual(rc.status, 200); assert.ok(/recinto\.js/.test(await rc.text()));
  console.log('OK: 3.0 (licencia, chat de Twitch con votos, IA, clasificación, piezas propias y pantalla del recinto)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
