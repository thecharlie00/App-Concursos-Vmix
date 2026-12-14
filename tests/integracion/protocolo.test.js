'use strict';
// Fase 8 · Integraciones y protocolo (servidor de verdad):
//   - HTTP: gzip, ETag y 304, caché de medios, errores en JSON coherente;
//   - WebSocket: ping/pong, clientes zombis (no contestan al ping del servidor), límites;
//   - atajos (Stream Deck / Companion): sin PIN se rechazan, y con la clave de un pulsador (rol bajo) también;
//   - fuente de datos para vMix: el JSON del directo es válido, escapa los caracteres especiales y se actualiza;
//   - QR y móviles: enlace con clave inválida, clave de otro proyecto («caducada») y dos móviles con la misma clave.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib'), http = require('http');
const WS = require('ws');
const { arrancar, espera, hora } = require('../utilidades/servidor');

const H = {};
const crudo = (S, ruta, cab = {}) => new Promise((ok, ko) => http.get({ host: '127.0.0.1', port: S.puerto, path: ruta, headers: cab }, r => { const t = []; r.on('data', d => t.push(d)); r.on('end', () => ok({ status: r.statusCode, h: r.headers, cuerpo: Buffer.concat(t) })); }).on('error', ko));

test('HTTP: gzip, ETag/304, caché de medios y errores en JSON', { timeout: 60e3 }, async () => {
  const S = await arrancar(); await S.sembrar();
  try {
    // textos: gzip y ETag; con If-None-Match → 304 sin cuerpo
    const a = await crudo(S, '/web/salida.js', { 'Accept-Encoding': 'gzip' });
    assert.equal(a.h['content-encoding'], 'gzip'); assert.ok(zlib.gunzipSync(a.cuerpo).length > a.cuerpo.length, 'comprime de verdad'); assert.ok(a.h.etag);
    const b = await crudo(S, '/web/salida.js', { 'If-None-Match': a.h.etag, 'Accept-Encoding': 'gzip' }); assert.equal(b.status, 304); assert.equal(b.cuerpo.length, 0);
    const c = await crudo(S, '/web/salida.js'); assert.equal(c.h['content-encoding'], undefined, 'sin Accept-Encoding no comprime');
    H.etagIgualConYSinGzip = a.h.etag === c.h.etag; // dos representaciones distintas con la misma ETag fuerte
    assert.match(a.h['cache-control'], /no-cache/, 'la app se revalida en cada carga');
    // medios: un recurso subido
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const rec = await (await fetch(S.base + '/api/recursos?nombre=foto.png', { method: 'POST', body: png })).json();
    const r = ((await S.get('/api/proyecto')).recursos).find(x => x.id === (rec.id || (rec.recurso && rec.recurso.id)));
    const m = await crudo(S, '/recursos/' + r.archivo); H.cacheMedios = m.h['cache-control'];
    assert.match(m.h['cache-control'], /max-age=\d+/); assert.equal((await crudo(S, '/recursos/' + r.archivo, { 'If-None-Match': m.h.etag })).status, 304);
    const rango = await crudo(S, '/recursos/' + r.archivo, { Range: 'bytes=0-9' }); assert.equal(rango.status, 206, 'admite rangos (audio y vídeo)');
    // errores: todos en JSON con «error»
    const casos = [['GET', '/api/no-existe'], ['POST', '/api/directo/accion', '{no json'], ['POST', '/api/directo/cargar', JSON.stringify({ episodio: 'no-existe' })], ['GET', '/recursos/../../etc/passwd'], ['GET', '/api/galeria/recurso?a=x&id=y'], ['PUT', '/api/proyecto', '[]'], ['DELETE', '/api/proyecto']];
    H.errores = [];
    for (const [met, ruta, cuerpo] of casos) {
      const res = await fetch(S.base + ruta, { method: met, body: cuerpo, headers: cuerpo ? { 'Content-Type': 'application/json' } : {} }); const t = await res.text(); let j = null; try { j = JSON.parse(t); } catch (e) { }
      H.errores.push({ caso: met + ' ' + ruta, status: res.status, json: !!j, error: j && (j.error || j.ok === false) ? String(j.error || '').slice(0, 60) : (j ? 'JSON sin «error»: ' + t.slice(0, 40) : t.slice(0, 40)) });
    }
    console.log('  errores: ' + H.errores.map(e => `${e.caso} → ${e.status} ${e.json ? 'JSON' : 'TEXTO'} «${e.error}»`).join(' · '));
    console.log(`  caché de medios: ${H.cacheMedios} · misma ETag con y sin gzip: ${H.etagIgualConYSinGzip}`);
  } finally { await S.parar(); S.borrar(); }
});
test('PL-059: todas las respuestas de error de la API son JSON con «error» y un código 4xx coherente', () => {
  assert.ok(H.errores, 'sin medir');
  // Las rutas /api/ (las que usan los integradores). /recursos/ las pide el navegador y siguen en texto, a propósito.
  const malos = H.errores.filter(e => /^\w+ \/api\//.test(e.caso) && (!e.json || /sin «error»/.test(e.error) || e.status < 400 || e.status >= 500));
  assert.deepEqual(malos, [], 'respuestas de error incoherentes');
});

test('WebSocket: ping/pong del cliente, zombis fuera en < 11 s y conexiones sin rol', { timeout: 60e3 }, async () => {
  const S = await arrancar(); await S.sembrar();
  try {
    const ctl = await S.cliente({ rol: 'control' });
    // ping de aplicación (el que usan las pantallas para sincronizar el reloj)
    const t0 = Date.now(); ctl.enviar({ t: 'ping', c: t0 }); const pong = await ctl.esperar(m => m.t === 'pong' && m.c === t0, 2000); assert.ok(Math.abs(pong.ahora - Date.now()) < 1000);
    // un cliente zombi: la conexión TCP sigue, pero no contesta al ping del protocolo
    const z = new WS(`ws://127.0.0.1:${S.puerto}/ws?rol=salida&salida=principal`, { autoPong: false }); await new Promise(r => z.on('open', r));
    await espera(300); const n0 = ctl.recibidos.filter(r => r.m.t === 'conexiones').slice(-1)[0];
    const tZ = Date.now(); let cerrado = null; z.on('close', () => { cerrado = Date.now() - tZ; });
    for (let i = 0; i < 240 && cerrado === null; i++) await espera(50);
    H.zombi = cerrado; console.log(`  zombi fuera a los ${cerrado} ms`);
    assert.ok(cerrado !== null && cerrado <= 11000, 'el servidor echa al zombi en dos vueltas de ping (5 s)');
    // rol inventado y sin rol: ¿qué recibe?
    const raro = new WS(`ws://127.0.0.1:${S.puerto}/ws?rol=administrador`); const msgs = []; raro.on('message', d => msgs.push(String(d).slice(0, 30))); await new Promise(r => raro.on('open', r)); await espera(400);
    H.rolInventado = msgs.map(m => (m.match(/"t":"(\w+)"/) || [])[1]); raro.close(); console.log('  rol inventado recibe: ' + JSON.stringify(H.rolInventado));
    ctl.cerrar(); z.terminate();
  } finally { await S.parar(); S.borrar(); }
});

test('atajos (Stream Deck, Companion, MIDI): sin PIN, con PIN malo y con la clave de un pulsador se rechazan', { timeout: 60e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' });
  try {
    const k = new URL((await S.get('/api/pulsadores/enlaces?base=' + encodeURIComponent(S.base))).enlaces[0].url).searchParams.get('k');
    await S.post('/api/ajustes/pin', { pin: '4821' });
    // Desde otro equipo de la red (X-Forwarded-For hace que la petición no cuente como local, igual que en la Fase 1)
    const red = { 'X-Forwarded-For': '192.168.1.50' };
    const desde = async ruta => { const r = await crudo(S, ruta, red); let j = null; try { j = JSON.parse(r.cuerpo); } catch (e) { } return r.status + (j && j.error ? ' «' + j.error.slice(0, 40) + '»' : ''); };
    H.atajos = { sinPin: await desde('/atajo/puntos/0/+10'), pinMalo: await desde('/atajo/puntos/0/+10?pin=0000'), claveDePulsador: await desde(`/atajo/puntos/0/+10?j=0&k=${k}`), claveComoPin: await desde(`/atajo/puntos/0/+10?pin=${k}`), pinBueno: await desde('/atajo/puntos/0/+10?pin=4821') };
    console.log('  ' + JSON.stringify(H.atajos));
    for (const c of ['sinPin', 'pinMalo', 'claveDePulsador', 'claveComoPin']) assert.match(H.atajos[c], /^40[13]/, c);
    assert.match(H.atajos.pinBueno, /^200/);
    // y por WebSocket: un pulsador con su clave no puede mandar acciones
    const pu = await S.cliente({ rol: 'pulsador', j: 0, k }); const antes = (await S.get('/api/directo/estado')).estado.marcador.puntos[0];
    pu.enviar({ t: 'accion', a: { m: 'puntos', j: 0, delta: 500 } }); await espera(300);
    assert.equal((await S.get('/api/directo/estado')).estado.marcador.puntos[0], antes, 'el pulsador no puede dar puntos'); pu.cerrar();
  } finally { await S.parar(); S.borrar(); }
});

test('fuente de datos para vMix (JSON del directo): válida, escapada y al día', { timeout: 60e3 }, async () => {
  const S = await arrancar(); await S.sembrar({ jugadores: [{ nombre: 'Ana "la Rápida" <b>&</b>', color: '#ff3d63' }, { nombre: 'Bea\nÑandú ☆ 😀', color: '#3d6bff' }] });
  await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' });
  try {
    const rutas = ['/api/directo/estado', '/api/datos.json', '/api/datos.xml', '/vmix/datos', '/datos.xml'];
    H.fuente = {};
    for (const r of rutas) { const x = await crudo(S, r); H.fuente[r] = x.status + ' ' + (x.h['content-type'] || ''); }
    const a = await crudo(S, '/api/directo/estado'); const j = JSON.parse(a.cuerpo); // válido o lanza
    const texto = a.cuerpo.toString();
    H.fuente.nombresEnElJson = /la Rápida/.test(texto) ? 'sí' : 'no (los nombres no van en este JSON)';
    // 3.17 (PL-060): la fuente plana, en JSON y XML, con los nombres raros bien escapados
    const dj = await crudo(S, '/api/datos.json');
    if (dj.status === 200) { const d = JSON.parse(dj.cuerpo); H.fuente.nombresEnElJson = d.jugadores[0].nombre === 'Ana "la Rápida" <b>&</b>' && d.jugadores[1].nombre === 'Bea\nÑandú ☆ 😀' ? 'sí (datos.json)' : 'mal escapados';
      const dx = (await crudo(S, '/api/datos.xml')).cuerpo.toString(); H.fuente.xmlEscapado = dx.includes('Ana &quot;la Rápida&quot; &lt;b&gt;&amp;&lt;/b&gt;') && !/<b>&<\/b>/.test(dx);
      const red = await crudo(S, '/api/datos.json', { 'X-Forwarded-For': '192.168.1.50' }); H.fuente.datosDesdeRedSinPin = red.status; }
    const t0 = hora(); await S.post('/api/directo/accion', { m: 'setPuntos', j: 0, v: 777 }); const b = JSON.parse((await crudo(S, '/api/directo/estado')).cuerpo);
    H.fuente.alDia = b.estado.marcador.puntos[0] === 777; H.fuente.ms = +(hora() - t0).toFixed(1); H.fuente.cache = a.h['cache-control'];
    H.fuente.forma = Object.keys(j).join(',') + ' · ' + Object.keys(j.estado || {}).slice(0, 12).join(',');
    console.log('  ' + JSON.stringify(H.fuente));
    assert.ok(H.fuente.alDia); assert.match(a.h['cache-control'] || '', /no-store/);
  } finally { await S.parar(); S.borrar(); }
});
test('PL-060: hay una fuente de datos plana para vMix (JSON con nombres y puntos por jugador, o XML)', () => {
  assert.ok(H.fuente, 'sin medir');
  assert.ok(Object.entries(H.fuente).some(([k, v]) => /^\/(api\/)?(datos|vmix)/.test(k) && /^200/.test(v)) && /^sí/.test(H.fuente.nombresEnElJson), `no hay fuente de datos: ${JSON.stringify(H.fuente)}`);
  assert.ok(H.fuente.xmlEscapado, 'el XML escapa < > & y comillas'); assert.equal(H.fuente.datosDesdeRedSinPin, 403, 'por un proxy o túnel (X-Forwarded-For) y sin PIN no se puede leer, igual que los atajos');
});

test('QR y móviles: clave inválida, clave de otro proyecto y dos móviles con la misma clave', { timeout: 60e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' });
  try {
    const url = new URL((await S.get('/api/pulsadores/enlaces?base=' + encodeURIComponent(S.base))).enlaces[0].url), k = url.searchParams.get('k');
    const qr = await crudo(S, '/api/qr?texto=' + encodeURIComponent(url.href)); assert.equal(qr.status, 200); assert.match(qr.h['content-type'], /svg/);
    // desde un móvil de la red (no local: si no, el ordenador del programa lo puede todo)
    const conecta = async (kk, j = 0) => { const w = new WS(`ws://127.0.0.1:${S.puerto}/ws?rol=pulsador&j=${j}&k=${kk}`, { headers: { 'X-Forwarded-For': '192.168.1.60' } }); const msgs = []; w.on('message', d => msgs.push(JSON.parse(d))); const cerrado = new Promise(r => w.on('close', () => r(true))); await new Promise(r => w.on('open', r)); await Promise.race([cerrado, espera(500)]); return { w, msgs, abierto: w.readyState === 1 }; };
    const malo = await conecta('xxxxxxxxxx'); const otroJ = await conecta(k, 1);
    // «caducada»: la clave de este proyecto en otro proyecto nuevo
    const nuevo = await S.post('/api/proyectos', { nombre: 'Otro' }); await S.post('/api/proyectos/abrir', { id: nuevo.id });
    const vieja = await conecta(k);
    await S.post('/api/proyectos/abrir', { id: (await S.get('/api/proyectos')).proyectos.find(p => p.id !== nuevo.id).id }); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' });
    // dos móviles con la misma clave
    const m1 = await conecta(k), m2 = await conecta(k);
    await S.post('/api/directo/accion', { m: 'pulsador', a: 'armar' }); await espera(200);
    m1.w.send(JSON.stringify({ t: 'pulsar', hora: Date.now() })); m2.w.send(JSON.stringify({ t: 'pulsar', hora: Date.now() })); await espera(400);
    const e = (await S.get('/api/directo/estado')).estado; const ctl = await S.cliente({ rol: 'control' }); const con = await ctl.esperar(m => m.t === 'conexiones', 2000).catch(() => null);
    H.moviles = { claveInvalida: malo.abierto ? 'ACEPTADA' : 'rechazada: ' + ((malo.msgs[0] || {}).texto || ''), claveDeOtroJugador: otroJ.abierto ? 'ACEPTADA' : 'rechazada', claveDeOtroProyecto: vieja.abierto ? 'ACEPTADA' : 'rechazada', mismaClaveDosMoviles: m1.w.readyState === 1 && m2.w.readyState === 1 ? 'los dos conectados' : (m1.w.readyState !== 1 && m1.msgs.some(x => x.t === 'desplazado') ? 'el primero desplazado' : 'uno fuera'), pulsadoresConectadosJugador0: con ? (con.pulsadores || []).filter(p => p.j === 0).length : null, pulsaciones: JSON.stringify((e.pulsador || {}).orden || (e.pulsador || {})).slice(0, 80) };
    console.log('  ' + JSON.stringify(H.moviles));
    assert.match(H.moviles.claveInvalida, /rechazada/); assert.equal(H.moviles.claveDeOtroJugador, 'rechazada'); assert.equal(H.moviles.claveDeOtroProyecto, 'rechazada');
    [malo, otroJ, vieja, m1, m2].forEach(x => x.w.terminate()); ctl.cerrar();
  } finally { await S.parar(); S.borrar(); }
});
test('PL-061: un mismo enlace de pulsador abierto en dos móviles se detecta (el segundo desplaza al primero o se avisa)', () => {
  assert.ok(H.moviles, 'sin medir'); assert.notEqual(H.moviles.mismaClaveDosMoviles, 'los dos conectados', `con la misma clave: ${JSON.stringify(H.moviles)}`);
});
