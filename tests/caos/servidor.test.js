'use strict';
// Fase 7 · Caos en el servidor. Cada caso con su resultado esperado (el de la tabla del prompt); lo que hoy no se
// cumple queda como prueba «todo» con su hallazgo.
//   - kill -9 a mitad de una ronda (justo después de una acción y 1 s después) → se retoma el estado exacto;
//   - kill -9 a mitad de escribir proyecto.json (proyecto de 1,3 MB, 12 veces) → nunca queda corrupto;
//   - proyecto.json corrupto, vacío o de una versión futura → mensaje claro, no arranca con basura;
//   - disco lleno al guardar (tmpfs de 4 MB; solo como root) → error claro, memoria y último proyecto válido intactos;
//   - WebSocket: mensajes malformados, de 30 MB y 1000 por segundo → rechazados o limitados sin afectar a otros;
//   - dos operadores con acciones contradictorias en el mismo milisegundo → estado coherente.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { execSync } = require('child_process');
const { arrancar, espera, hora } = require('../utilidades/servidor');
const { guion } = require('../utilidades/guion');
const { nuevaPartida } = require('../utilidades/fuzz');
const { proyectoEnorme } = require('../utilidades/datos');

const H = {}; // lo medido, para las pruebas «todo»
const estadoJuego = e => JSON.stringify({ mod: e.mod, marcador: e.marcador && e.marcador.puntos, turno: e.marcador && e.marcador.turno });

test('kill -9 a mitad de una ronda: al volver, el estado exacto', { timeout: 120e3 }, async () => {
  H.ronda = {};
  for (const [cual, tras] of [['inmediato', 0], ['tras 1 s', 1000]]) {
    const S = await arrancar(); await S.sembrar();
    await S.post('/api/directo/cargar', { episodio: 'ep_paneles' }); await espera(400);
    for (const a of guion('paneles', { pasos: 8, semilla: 2 })) await S.post('/api/directo/accion', a);
    await S.post('/api/directo/accion', { m: 'puntos', j: 1, delta: 7 });
    await espera(tras);
    const antes = estadoJuego((await S.get('/api/directo/estado')).estado);
    await S.matar(); const S2 = await arrancar({ datos: S.datos, puerto: S.puerto }); await espera(500);
    const despues = estadoJuego((await S2.get('/api/directo/estado')).estado);
    H.ronda[cual] = antes === despues; console.log(`  ronda, kill -9 ${cual}: ${antes === despues ? 'igual' : 'DISTINTO'}`);
    await S2.parar(); S.borrar();
  }
  assert.ok(H.ronda['tras 1 s'], 'con un segundo de margen, el estado vuelve entero');
});
test('PL-050: kill -9 justo después de una acción no la pierde', () => {
  assert.ok(H.ronda && H.ronda.inmediato, 'la partida se guarda con retraso: la última acción se pierde');
});

test('kill -9 a mitad de escribir proyecto.json (1,3 MB, 12 veces): nunca queda corrupto', { timeout: 180e3 }, async () => {
  const { carpeta } = proyectoEnorme({ concursos: 50, preguntasPorConcurso: 100, transiciones: 200 });
  let S = await arrancar({ datos: carpeta }); const id = (await S.get('/api/proyecto')).id;
  const ruta = path.join(carpeta, id, 'proyecto.json'); let malos = 0, viejos = 0, nuevos = 0;
  for (let i = 0; i < 12; i++) {
    const p = await S.get('/api/proyecto'), viejo = p.nombre; p.nombre = 'Versión ' + i;
    const envio = S.pedir('/api/proyecto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }).catch(() => null); // sin esperar: se mata mientras escribe
    await espera(5 + (i * 7) % 40); await S.matar(); await envio;
    let leido = null; try { leido = JSON.parse(fs.readFileSync(ruta, 'utf8')); } catch (e) { malos++; }
    if (leido) (leido.nombre === viejo ? viejos++ : nuevos++);
    S = await arrancar({ datos: carpeta, puerto: S.puerto });
    const q = await S.get('/api/proyecto'); assert.ok(q && q.id === id && q.episodios.length === 50, 'arranca con el mismo proyecto entero');
  }
  console.log(`  12 muertes: ${viejos} versión anterior entera, ${nuevos} versión nueva entera, ${malos} corruptos`);
  await S.parar(); fs.rmSync(carpeta, { recursive: true, force: true });
  assert.equal(malos, 0);
});

test('proyecto.json corrupto, vacío o de una versión futura: qué pasa al arrancar', { timeout: 120e3 }, async () => {
  H.corrupto = {};
  for (const [cual, contenido] of [['corrupto', '{"id": "x", "nombre": "Mi programa", "plant'], ['vacío', ''], ['futuro', null]]) {
    const S = await arrancar(); await S.sembrar(); const p = await S.get('/api/proyecto'), id = p.id; await S.parar();
    const ruta = path.join(S.datos, id, 'proyecto.json');
    const texto = contenido !== null ? contenido : JSON.stringify(Object.assign({}, p, { version: 99, schema: 99, formatoFuturo: { algo: 1 }, transiciones: [{ id: 'tr_f', schema: 99, nombre: 'Futura', duracionTotal: 1000, pistasNuevas: [1] }] }));
    fs.writeFileSync(ruta, texto);
    const S2 = await arrancar({ datos: S.datos, puerto: S.puerto }); await espera(400);
    const lista = await S2.get('/api/proyectos'), actual = await S2.get('/api/proyecto');
    const copias = fs.existsSync(path.join(S.datos, id, 'copias')) ? fs.readdirSync(path.join(S.datos, id, 'copias')).length : 0;
    const consola = S2.salida();
    const r = { abre: actual.id === id ? 'el mismo' : `otro («${actual.nombre}»)`, enLaLista: lista.proyectos.some(x => x.id === id), copiasDisponibles: copias, avisoEnConsola: /aviso|corrupt|no se puede|no válido/i.test(consola), mensajeAlOperador: (i => i.avisoArranque || i.soloLectura || false)(await S2.get('/api/info')) };
    if (cual === 'futuro') { await S2.post('/api/proyecto', Object.assign(await S2.get('/api/proyecto'), {}), 'PUT'); const g = JSON.parse(fs.readFileSync(ruta, 'utf8')); r.trasGuardar = { version: g.version, conservaCampoFuturo: !!g.formatoFuturo, transicionFutura: (g.transiciones || []).find(t => t.id === 'tr_f') ? 'normalizada a schema ' + g.transiciones.find(t => t.id === 'tr_f').schema : 'borrada' }; }
    H.corrupto[cual] = r; console.log(`  ${cual}: ${JSON.stringify(r)}`);
    await S2.parar(); S.borrar();
  }
});
test('PL-051: con proyecto.json corrupto o vacío se avisa y se ofrece la copia de seguridad (no se abre otro proyecto en silencio)', () => {
  for (const c of ['corrupto', 'vacío']) { const r = H.corrupto && H.corrupto[c]; assert.ok(r, 'sin medir'); assert.ok(r.abre === 'el mismo' || r.mensajeAlOperador, `${c}: abre ${r.abre}, sin mensaje, el proyecto desaparece de la lista (${r.enLaLista}) aunque tiene ${r.copiasDisponibles} copias`); }
});
test('PL-052: un proyecto de una versión futura no se abre (o se abre en solo lectura) y se avisa', () => {
  const r = H.corrupto && H.corrupto.futuro; assert.ok(r, 'sin medir');
  assert.ok(r.mensajeAlOperador || r.abre !== 'el mismo', `se abre como si nada y al guardar: ${JSON.stringify(r.trasGuardar)}`);
});

const root = process.getuid && process.getuid() === 0;
test('disco lleno al guardar: error claro, la memoria y el último proyecto válido se conservan', { skip: root ? false : 'hace falta root para montar un tmpfs', timeout: 120e3 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lleno-')); execSync(`mount -t tmpfs -o size=4m tmpfs ${dir}`);
  let S;
  try {
    S = await arrancar({ datos: dir }); await S.sembrar(); const p = await S.get('/api/proyecto'), ruta = path.join(dir, p.id, 'proyecto.json');
    const antes = fs.readFileSync(ruta, 'utf8');
    try { execSync(`dd if=/dev/zero of=${dir}/relleno bs=64k 2>/dev/null`); } catch (e) { } // llena el disco
    p.nombre = 'Cambio con el disco lleno'; p.episodios[0].nombre = 'Episodio cambiado';
    const r = await S.pedir('/api/proyecto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    const cuerpo = JSON.stringify(r.json || r.texto || ''); const enDisco = fs.readFileSync(ruta, 'utf8'); const mem = await S.get('/api/proyecto');
    // y el directo sigue funcionando (las partidas también se guardan en ese disco)
    await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }).catch(() => null); const acc = await S.post('/api/directo/accion', { m: 'puntos', j: 0, delta: 5 }).catch(e => ({ error: e.message }));
    const vivo = await S.get('/api/directo/estado').then(x => x.estado.marcador.puntos[0]).catch(() => null);
    fs.unlinkSync(`${dir}/relleno`); p.nombre = 'Con espacio otra vez'; const r2 = await S.pedir('/api/proyecto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    H.lleno = { http: r.status, mensaje: cuerpo.slice(0, 120), discoIntacto: enDisco === antes, memoria: mem.nombre, directo: vivo, accion: JSON.stringify(acc).slice(0, 80), trasLiberar: r2.status, tmpSuelto: fs.existsSync(ruta + '.tmp') };
    console.log('  ' + JSON.stringify(H.lleno));
    assert.ok(H.lleno.discoIntacto, 'el proyecto.json anterior sigue entero'); assert.equal(H.lleno.trasLiberar, 200, 'al liberar espacio se guarda');
    assert.notEqual(H.lleno.http, 200, 'no dice «guardado» si no se ha guardado');
    assert.notEqual(H.lleno.memoria, 'Cambio con el disco lleno', 'en memoria sigue lo que está guardado'); assert.equal(H.lleno.tmpSuelto, false, 'sin .tmp a medias');
  } finally { await S.parar().catch(() => { /* ya parado */ }); try { execSync(`umount ${dir}`); } catch (e) { } fs.rmSync(dir, { recursive: true, force: true }); }
});

test('WebSocket: malformados, de 30 MB y 1000 por segundo, sin afectar a los demás', { timeout: 120e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(300);
  const ctl = await S.cliente({ rol: 'control' }), sal = await S.cliente({ rol: 'salida', salida: 'principal' });
  const lat = async n => { const xs = []; for (let k = 1; k <= n; k++) { const i = sal.recibidos.length, t0 = hora(); ctl.enviar({ t: 'accion', a: { m: 'setPuntos', j: 0, v: 1000 + k + Math.floor(Math.random() * 1e6) } }); await sal.esperar(m => m.t === 'estado', 3000, i).catch(() => null); xs.push(hora() - t0); await espera(30); } xs.sort((a, b) => a - b); return { p50: +xs[Math.floor(n / 2)].toFixed(1), p99: +xs[n - 1].toFixed(1) }; };
  const base = await lat(30);
  // malformados
  const malo = await S.cliente({ rol: 'salida', salida: 'principal' });
  for (const m of ['no es json', '{', '[]', 'null', '{"t":"accion","a":null}', '{"t":"accion","a":{"m":"__proto__"}}', '{"t":"accion","a":{"m":"mod","a":"constructor"}}', '{"t":"ping","c":"x"}', JSON.stringify({ t: 'accion', a: { m: 'puntos', j: 1e9, delta: 'x' } })]) malo.enviar(m);
  await espera(300); const trasMalos = await S.get('/api/directo/estado').then(() => 'vivo').catch(() => 'caído');
  // 30 MB
  const t0 = hora(); malo.enviar(JSON.stringify({ t: 'chat', texto: 'x'.repeat(30 * 1024 * 1024) })); await espera(1500);
  const conGrande = await lat(10); const msGrande = +(hora() - t0).toFixed(0);
  // 1000 mensajes por segundo durante 3 s desde una conexión (pulsador sin clave y ping)
  const flood = await S.cliente({ rol: 'pulsador', j: 0 }); let enviados = 0; const fin = Date.now() + 3000;
  const inunda = (async () => { while (Date.now() < fin) { for (let k = 0; k < 10; k++) { flood.enviar({ t: 'pulsar', j: 0 }); flood.enviar({ t: 'ping', c: Date.now() }); enviados += 2; } await espera(10); } })();
  const conFlood = await lat(30); await inunda;
  H.ws = { base, trasMalos, conGrande, msGrande, conFlood, enviadosPorSegundo: Math.round(enviados / 3), floodSigueConectado: flood.ws.readyState === 1, maloSigueConectado: malo.ws.readyState === 1 };
  console.log('  ' + JSON.stringify(H.ws));
  assert.equal(trasMalos, 'vivo'); assert.ok(conFlood.p99 < 100, `con 1000 msg/s de otro cliente, p99 ${conFlood.p99} ms`);
  [ctl, sal, malo, flood].forEach(c => c.cerrar()); await S.parar(); S.borrar();
});

test('dos operadores con acciones contradictorias en el mismo milisegundo: estado coherente', { timeout: 120e3 }, async () => {
  const S = await arrancar(); await S.sembrar();
  const A = await S.cliente({ rol: 'control' }), B = await S.cliente({ rol: 'control' });
  const PARES = [[{ m: 'mod', a: 'revelar' }, { m: 'mod', a: 'reiniciar' }], [{ m: 'mod', a: 'mostrarOpciones' }, { m: 'mod', a: 'anterior' }], [{ m: 'puntos', j: 0, delta: 50 }, { m: 'setPuntos', j: 0, v: 0 }], [{ m: 'mod', a: 'elegir', args: { k: 'b' } }, { m: 'mod', a: 'revelar' }]];
  const res = { coherentes: 0, total: 0, avisos: 0 };
  for (let i = 0; i < 24; i++) {
    const [x, y] = PARES[i % PARES.length];
    await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(150);
    for (const a of [{ m: 'mod', a: 'mostrarPregunta' }, { m: 'mod', a: 'mostrarOpciones' }]) await S.post('/api/directo/accion', a);
    const nA = A.recibidos.length, nB = B.recibidos.length;
    A.enviar({ t: 'accion', a: x }); B.enviar({ t: 'accion', a: y }); await espera(250);
    const fin = (await S.get('/api/directo/estado')).estado;
    // lo esperado: una de las dos ordenaciones, hecha en una partida en memoria con el mismo contenido
    const orden = (p, q) => { const P = nuevaPartida('preguntas', { jugadores: 2, id: 'co' + i + Math.random() }); for (const a of [{ m: 'mod', a: 'mostrarPregunta' }, { m: 'mod', a: 'mostrarOpciones' }, p, q]) P.ejecutar(a); const e = P.estado; P.cancelarTimers && P.cancelarTimers(); P.plan && P.plan.detener(); return estadoJuego(e); };
    const ok = [orden(x, y), orden(y, x)].includes(estadoJuego(fin)); res.total++; if (ok) res.coherentes++;
    res.avisos += A.recibidos.slice(nA).concat(B.recibidos.slice(nB)).filter(r => /rechaz|conflict|otro operador|a la vez/i.test(JSON.stringify(r.m))).length;
  }
  H.contradictorias = res; console.log('  ' + JSON.stringify(res));
  A.cerrar(); B.cerrar(); await S.parar(); S.borrar();
  assert.equal(res.coherentes, res.total, 'el resultado es siempre el de aplicar una y luego la otra');
});
test('PL-053: cuando dos operadores chocan, al que llega segundo se le avisa', () => {
  assert.ok(H.contradictorias && H.contradictorias.avisos > 0, 'las dos se aplican en orden de llegada y nadie se entera');
});
