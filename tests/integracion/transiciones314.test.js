// PlatóLive 3.14 (servidor de verdad): las transiciones se guardan limpias, el concurso entra con su transición, la salida
// espera a que acabe la del concurso anterior, los cortes de vMix salen en su momento, las reglas y los atajos las lanzan.
const assert = require('assert'), http = require('http');
const PUERTO = Number(process.env.PUERTO || 8770), B = 'http://localhost:' + PUERTO, PVMIX = PUERTO + 1009;
const espera = ms => new Promise(r => setTimeout(r, ms));
const j = async (u, o) => (await fetch(B + u, o && { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body || {}) })).json();
const estado = async () => (await j('/api/directo/estado')).estado;

(async () => {
  const vmix = []; const t0 = { v: 0 };
  const vs = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); if (u.searchParams.get('Function')) vmix.push(Object.assign(Object.fromEntries(u.searchParams), { t: Date.now() - t0.v })); res.writeHead(200, { 'Content-Type': 'text/xml' }); res.end('<vmix><version>27</version><inputs></inputs></vmix>'); }).listen(PVMIX);

  const P = await j('/api/proyecto');
  const ep1 = P.episodios.find(x => x.nombre === 'Ejemplo · Preguntas con opciones'), ep2 = P.episodios.find(x => x.nombre !== ep1.nombre && P.plantillas.some(p => p.id === x.plantillaId));
  const pl1 = P.plantillas.find(x => x.id === ep1.plantillaId);
  P.ajustes.vmix = { ip: '127.0.0.1', puerto: PVMIX }; P.ajustes.mezclador = 'vmix'; P.ajustes.escaleta = [ep1.id, ep2.id];
  P.transiciones = [
    { id: 'entra', nombre: 'Entrada', duracionTotal: 400, pistas: [{ id: 'p', tipo: 'visual', objetivo: 'mundo' }], keyframes: [{ pistaId: 'p', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }, { pistaId: 'p', tiempoMs: 400, propiedad: 'opacidad', valor: 1 }], eventosMezclador: [{ tiempoMs: 200, plataforma: 'vmix', funcion: 'Fade', input: 'Plató' }] },
    { id: 'sale', nombre: 'Salida', duracionTotal: 600, alAcabar: 'mantener', pistas: [{ id: 'p', tipo: 'visual', objetivo: 'capa' }], keyframes: [{ pistaId: 'p', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }, { pistaId: 'p', tiempoMs: 600, propiedad: 'opacidad', valor: 1 }] },
    { id: 'entra', nombre: 'Duplicada', duracionTotal: 1 }, // mismo id: se descarta
    { nombre: 'Sin id', duracionTotal: -40, keyframes: 'no' }
  ];
  pl1.escena.transicionEntrada = 'entra'; pl1.escena.transicionSalida = 'sale';
  pl1.vmix = [{ mezclador: 'plato', evento: 'correcta', funcion: 'transicion', input: 'entra', retardo: 0 }];
  await j('/api/proyecto', { method: 'PUT', body: P });
  const G = await j('/api/proyecto');
  assert.deepStrictEqual(G.transiciones.map(t => t.nombre), ['Entrada', 'Salida', 'Sin id'], 'se guardan normalizadas y sin ids repetidos');
  assert.strictEqual(G.transiciones[2].duracionTotal, 0); assert.ok(/^[\w-]+$/.test(G.transiciones[2].id));

  // Cargar el concurso: entra con su transición y el corte de vMix sale a los 200 ms
  t0.v = Date.now(); await j('/api/directo/cargar', { body: { episodio: ep1.id } });
  let e = await estado(); const e0 = e; assert.strictEqual(e.transicion.id, 'entra'); assert.strictEqual(e.transicion.origen, 'entrada'); assert.strictEqual(e.transicion.estado, 'reproduciendo');
  await espera(550); e = await estado(); assert.strictEqual(e.transicion.estado, 'terminada');
  assert.strictEqual(vmix.length, 1); assert.strictEqual(vmix[0].Function, 'Fade'); assert.strictEqual(vmix[0].Input, 'Plató'); const dt = vmix[0].t + t0.v - e0.transicion.inicio; assert.ok(dt >= 180 && dt < 450, 'corte a su tiempo (desde el inicio de la transición): ' + dt);

  // Una regla «PlatóLive» lanza la transición cuando el concurso da una respuesta correcta
  await j('/atajo/mod/mostrarPregunta'); await j('/atajo/mod/mostrarOpciones'); /* 3.17 (PL-017): en orden, como en el panel */ const q = (await j('/api/proyecto')).episodios.find(x => x.id === ep1.id).contenido.items[0];
  await j('/atajo/mod/elegir?k=' + q.correcta); await j('/atajo/mod/revelar'); await espera(120);
  e = await estado(); assert.strictEqual(e.transicion.origen, 'regla');

  // Interrumpir: un atajo lanza la entrada y «Siguiente» la corta
  await j('/atajo/transicion/Entrada'); e = await estado(); assert.strictEqual(e.transicion.estado, 'reproduciendo'); assert.strictEqual(e.transicion.origen, 'atajo');
  await j('/atajo/mod/siguiente'); e = await estado(); assert.strictEqual(e.transicion.estado, 'cancelada');
  assert.strictEqual((await j('/atajo/transicion/no-existe')).error.startsWith('Transición no encontrada'), true);

  // Pasar al siguiente de la escaleta: primero la salida (600 ms) y después se carga el otro concurso
  vmix.length = 0; const ini = Date.now(); const r = j('/atajo/escaleta/siguiente');
  await espera(150); e = await estado(); assert.strictEqual(e.transicion.id, 'sale'); assert.strictEqual(e.transicion.origen, 'salida');
  assert.strictEqual((await j('/api/proyecto')).ajustes.directo, ep1.id, 'mientras sale, sigue el mismo concurso');
  await r; assert.ok(Date.now() - ini >= 600, 'espera a que acabe la salida');
  assert.strictEqual((await j('/api/proyecto')).ajustes.directo, ep2.id);
  // Volver: si se pide otra vez mientras sale, se carga ya (manda el operador)
  const ini2 = Date.now(); await j('/atajo/cargar/' + ep1.id); await espera(150); // ep2 no tiene salida: inmediato, entra ep1
  e = await estado(); assert.strictEqual(e.transicion.id, 'entra');
  const lenta = j('/atajo/escaleta/siguiente'); await espera(100); const rapida = j('/atajo/escaleta/siguiente');
  await Promise.all([lenta, rapida]); assert.ok(Date.now() - ini2 < 900, 'la segunda petición no espera a la salida');
  assert.strictEqual((await j('/api/proyecto')).ajustes.directo, ep2.id);

  // Sin animaciones: la entrada dura 0 y su corte de vMix sale ya
  await j('/atajo/cargar/' + ep1.id); await espera(50); await j('/atajo/animar/off'); e = await estado(); assert.strictEqual(e.sinAnimar, true);
  vmix.length = 0; await j('/atajo/transicion/entra'); await espera(120); e = await estado(); assert.strictEqual(e.transicion.duracion, 0); assert.strictEqual(e.transicion.estado, 'terminada'); assert.strictEqual(vmix.length, 1);
  // En ensayo la transición se ve pero no se manda nada a vMix
  await j('/atajo/animar/on'); await j('/atajo/ensayo/on'); vmix.length = 0; await j('/atajo/transicion/entra'); await espera(500); assert.strictEqual(vmix.length, 0, 'en ensayo no hay cortes'); await j('/atajo/ensayo/off');
  // La salida recibe las definiciones en el contexto
  const ws = new (require('ws'))(`ws://localhost:${PUERTO}/ws?rol=salida&salida=principal`); const m = await new Promise(res => ws.on('message', d => { const x = JSON.parse(d); if (x.t === 'completo') res(x); })); ws.close();
  assert.deepStrictEqual(m.ctx.transiciones.map(t => t.id), ['entra', 'sale', G.transiciones[2].id]);
  pl1.escena.transicionEntrada = ''; pl1.escena.transicionSalida = ''; pl1.vmix = []; const P2 = await j('/api/proyecto'); Object.assign(P2.plantillas.find(x => x.id === pl1.id), { escena: pl1.escena, vmix: [] }); P2.ajustes.mezclador = 'vmix'; await j('/api/proyecto', { method: 'PUT', body: P2 });
  vs.close();
  console.log('OK: 3.14 (transiciones guardadas, entrada al cargar, salida antes del siguiente, cortes de vMix a tiempo, reglas, atajos, sin animaciones y ensayo)');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
