'use strict';
/* Inventario de funciones (Fase 0): qué acciones existen, quién puede lanzarlas, qué parte del estado cambian y qué
 * vista lo refleja. NO se escribe a mano: se saca del código y se comprueba ejecutando cada acción en una Partida en
 * memoria. Es la matriz de cobertura: tests/fixtures/inventario.json + tests/INVENTARIO.md.
 *
 *   node tests/utilidades/inventario.js           → regenera los dos ficheros
 *   node tests/utilidades/inventario.js --comprobar → falla si el código tiene acciones que el inventario no tiene
 *
 * Qué se mide y qué se deduce:
 *  - Las acciones de cada concurso salen del código de aplicar() (a === '…') y de lo que acciones() ofrece en una
 *    exploración al azar con semilla fija. «Cambia» son las claves de estado.mod que cambiaron al menos una vez al
 *    ejecutarla en esa exploración. Si una acción nunca cambió nada, sale «— (no alcanzada)»: eso es un hueco, no
 *    una prueba de que no haga nada.
 *  - Las acciones del motor salen del switch de Partida.ejecutar; se ejecutan con argumentos de ejemplo.
 *  - Los permisos se leen de server/index.js (no se deducen): ver PERMISOS más abajo, con la línea de cada regla.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const R = path.join(__dirname, '..', '..');
const { MODULOS, EJEMPLOS } = require(path.join(R, 'server/modulos'));
const { Partida } = require(path.join(R, 'server/motor'));
const { Almacen } = require(path.join(R, 'server/almacen'));
const { mulberry32 } = require(path.join(R, 'web/compartido'));

const SRC = { modulos: fs.readFileSync(path.join(R, 'server/modulos.js'), 'utf8'), modulos34: fs.readFileSync(path.join(R, 'server/modulos34.js'), 'utf8'), motor: fs.readFileSync(path.join(R, 'server/motor.js'), 'utf8'), index: fs.readFileSync(path.join(R, 'server/index.js'), 'utf8') };
const WEB = ['web/salida.js', 'web/salida34.js'].map(f => fs.readFileSync(path.join(R, f), 'utf8')).join('\n');
const linea = (src, re) => { const i = src.search(re); return i < 0 ? null : src.slice(0, i).split('\n').length; };

// ---- Permisos (leídos de server/index.js; si cambian, este inventario lo detecta) ----
const PERMISOS = [
  { canal: 'WS { t: "accion" }', quien: 'cualquier papel con ws.autorizado (local siempre; en red local sin PIN, todos; con PIN, quien lo tenga). El papel no se comprueba.', re: /m\.t === 'accion' && ws\.rol !== 'demo' && !ws\.autorizado/ },
  { canal: 'WS { t: "accion" } desde papel demo', quien: 'cualquier cliente demo, sin PIN; solo actúa sobre su prueba aislada (sandbox)', re: /if \(ws\.rol === 'demo'\) \{ const d = demos\.get/ },
  { canal: 'HTTP POST /api/directo/accion', quien: 'autorizado(req)', re: /'\/api\/directo\/accion'/ },
  { canal: 'HTTP GET /atajo/…', quien: 'autorizado(req) (PIN en ?pin= o cookie); lo usan Stream Deck, Companion y atajos de vMix', re: /ruta\.startsWith\('\/atajo\/'\) && !autorizado/ },
  { canal: 'WS { t: "pulsar" }', quien: 'papel pulsador con jugador asignado (ws.j ≥ 0); no pide PIN', re: /m\.t === 'pulsar' && ws\.rol === 'pulsador'/ },
  { canal: 'WS { t: "elegir" }', quien: 'papel pulsador autorizado (elige qué jugador es)', re: /m\.t === 'elegir' && ws\.rol === 'pulsador' && ws\.autorizado/ },
  { canal: 'WS { t: "votar" }', quien: 'papel votante; no pide PIN', re: /m\.t === 'votar' && ws\.rol === 'votante'/ },
  { canal: 'interno', quien: 'temporizadores del servidor (alAcabarTiempo, transiciones, crono)', re: /alAcabarTiempo/ }
].map(p => Object.assign({ linea: linea(p.re.source.includes('alAcabarTiempo') ? SRC.motor : SRC.index, p.re) }, p, { re: undefined }));

// ---- Exploración ----
console.error = () => {}; console.warn = () => {};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-')); const al = new Almacen(dir); al.abrir(al.crear('Inventario'));
const nueva = (mod, items) => new Partida({ almacen: al, episodio: { id: 'e', nombre: 'e', plantillaId: 'p', contenido: { items: JSON.parse(JSON.stringify(items)) }, jugadores: [{ nombre: 'A' }, { nombre: 'B' }, { nombre: 'C' }], rotulos: {}, crono: { segundos: 30 } }, plantilla: { id: 'p', nombre: 'p', modulo: mod, reglas: { semilla: 5 }, escena: {}, sonidos: {}, vmix: [] }, alEmitir() {}, preroll: 0 });
const claves = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter(k => JSON.stringify((a || {})[k]) !== JSON.stringify((b || {})[k]));

function nombresEnCodigo(mod) {
  const src = MODULOS[mod].aplicar ? MODULOS[mod].aplicar.toString() : '';
  return [...new Set([...src.matchAll(/\ba === '(\w+)'/g)].map(m => m[1]).concat([...src.matchAll(/\['([\w', ]+)'\]\.includes\(a\)/g)].flatMap(m => m[1].split(/',\s*'/))))];
}
const ACC_DATOS = n => ({ i: n % 8, k: n % 2 ? n % 16 : 'abcd'[n % 4], l: 'AEIOURSTLNCDM'[n % 13], c: n % 36, w: n % 16, p: n % 12, j: n % 2, v: (n * 7) % 100, texto: 'x', o: n % 4 });

const concursos = [];
for (const mod of Object.keys(MODULOS)) {
  const items = (EJEMPLOS[mod] || {}).items || [], m = MODULOS[mod], acc = {};
  const ver = id => (acc[id] = acc[id] || { id, enBotones: false, enCodigo: false, conDatos: false, cambia: new Set(), veces: 0 });
  nombresEnCodigo(mod).forEach(id => { ver(id).enCodigo = true; });
  for (let semilla = 1; semilla <= 3; semilla++) {
    const P = nueva(mod, items), rnd = mulberry32(semilla * 101 + mod.length);
    for (let k = 0; k < 500; k++) {
      const lista = (P.acciones() || []).filter(a => a && a.id);
      lista.forEach(a => { const x = ver(a.id); x.enBotones = true; if (a.args) x.conDatos = true; });
      const activas = lista.filter(a => a.activo !== false);
      const nombres = Object.keys(acc);
      let a;
      if (activas.length && rnd() < 0.55) { const b = activas[Math.floor(rnd() * activas.length)]; a = { id: b.id, args: b.args || {} }; }
      else { const id = nombres[Math.floor(rnd() * nombres.length)]; if (!id) break; a = { id, args: ACC_DATOS(Math.floor(rnd() * 97)) }; }
      const antes = JSON.parse(JSON.stringify(P.estado.mod));
      P.ejecutar({ m: 'mod', a: a.id, args: a.args });
      const c = claves(antes, P.estado.mod); if (c.length) { const x = ver(a.id); x.veces++; c.forEach(k => x.cambia.add(k)); }
    }
    try { P.cerrar && P.cerrar(); } catch (e) { }
  }
  concursos.push({
    modulo: mod, nombre: m.nombre || mod, ejemplo: items.length,
    contrato: ['init', 'acciones', 'aplicar', 'retomar', 'alAcabarTiempo'].filter(f => typeof m[f] === 'function'),
    salida: new RegExp(`RENDER\\.${mod}\\s*=|\\b${mod}\\b[^\\n]{0,40}RENDER\\[`).test(WEB) || new RegExp(`'${mod}'`).test(WEB),
    acciones: Object.values(acc).sort((a, b) => a.id.localeCompare(b.id)).map(x => ({ id: x.id, enBotones: x.enBotones, enCodigo: x.enCodigo, conDatos: x.conDatos, cambia: [...x.cambia].sort(), alcanzada: x.veces > 0 }))
  });
}

// ---- Acciones del motor (estado general, no del concurso) ----
const casos = [...SRC.motor.matchAll(/case '(\w+)':/g)].map(m => m[1]).filter((v, i, a) => a.indexOf(v) === i);
const sub = metodo => { const i = SRC.motor.indexOf('  ' + metodo + '('); if (i < 0) return []; const f = SRC.motor.slice(i, SRC.motor.indexOf('\n  }\n', i)); return [...new Set([...f.matchAll(/acc\.a === '(\w+)'|a === '(\w+)'|case '(\w+)'/g)].map(m => m[1] || m[2] || m[3]))]; };
const EJ_MOTOR = { animar: { v: false }, escena: { v: 'portada' }, diseno: { v: 'dividido' }, guias: { v: true }, ensayo: { v: true }, marcador: { v: false }, turno: { j: 1 }, puntos: { j: 0, delta: 10 }, setPuntos: { j: 0, v: 7 }, apuesta: { j: 0, v: 5 }, resolverApuesta: { j: 0, ok: true }, comodin: { j: 0, c: 0 }, rotulo: { id: 'r', v: true }, pieza: { id: 'x', v: true }, sfx: { nombre: 'acierto' }, presentar: {}, clasificacion: { v: true }, cuadro: { v: true }, podio: { v: true }, desempate: { a: 'abrir' } };
const motor = casos.filter(c => c !== 'mod').map(c => {
  const P = nueva('preguntas', EJEMPLOS.preguntas.items), antes = JSON.parse(JSON.stringify(P.estado));
  const subs = ['crono', 'pulsador', 'votacion', 'transicion'].includes(c) ? sub(c) : [];
  const cambia = new Set();
  const probar = extra => { const e0 = JSON.parse(JSON.stringify(P.estado)); P.ejecutar(Object.assign({ m: c }, EJ_MOTOR[c] || {}, extra)); claves(e0, P.estado).filter(k => k !== 'n' && k !== 'hist').forEach(k => cambia.add(k)); };
  if (subs.length) subs.forEach(a => probar({ a })); else probar({});
  void antes; try { P.cerrar && P.cerrar(); } catch (e) { }
  return { m: c, sub: subs, cambia: [...cambia].sort(), linea: linea(SRC.motor, new RegExp(`case '${c}':`)) };
});

const inv = { generado: 'tests/utilidades/inventario.js', version: require(path.join(R, 'package.json')).version, permisos: PERMISOS, motor, concursos };

if (process.argv.includes('--comprobar')) {
  const prev = JSON.parse(fs.readFileSync(path.join(R, 'tests/fixtures/inventario.json'), 'utf8')), faltan = [];
  for (const c of concursos) { const p = prev.concursos.find(x => x.modulo === c.modulo); for (const a of c.acciones) if (!p || !p.acciones.some(x => x.id === a.id)) faltan.push(c.modulo + '.' + a.id); }
  for (const x of motor) if (!prev.motor.some(y => y.m === x.m)) faltan.push('motor.' + x.m);
  if (faltan.length) { process.stdout.write('Acciones nuevas que no están en el inventario (regenera y añade sus pruebas): ' + faltan.join(', ') + '\n'); process.exit(1); }
  process.stdout.write('OK: inventario al día\n'); process.exit(0);
}

fs.mkdirSync(path.join(R, 'tests/fixtures'), { recursive: true });
fs.writeFileSync(path.join(R, 'tests/fixtures/inventario.json'), JSON.stringify(inv, null, 1) + '\n');
const md = [];
md.push(`# Inventario de funciones de PlatóLive ${inv.version}`, '', 'Generado por `node tests/utilidades/inventario.js`; no se edita a mano. Es la matriz de cobertura de las pruebas.', '');
md.push('## Quién puede lanzar acciones', '', '| Canal | Quién | Dónde |', '|---|---|---|');
PERMISOS.forEach(p => md.push(`| ${p.canal} | ${p.quien} | ${p.re === undefined ? '' : ''}${p.canal === 'interno' ? 'server/motor.js' : 'server/index.js'}:${p.linea} |`));
md.push('', 'Todas las acciones de la tabla siguiente entran por los cuatro primeros canales: el servidor **no distingue papeles** para `accion`; solo mira si la conexión está autorizada.', '');
md.push('## Acciones del motor (estado general)', '', 'Vista: salida (todas las pantallas públicas) y control; las marcadas con * llegan también al móvil por `mini` (pulsador, votación, marcador, desempate).', '', '| m | sub-acciones | cambia en el estado | motor.js |', '|---|---|---|---|');
motor.forEach(x => md.push(`| \`${x.m}\`${['pulsador', 'votacion', 'marcador', 'puntos', 'setPuntos', 'turno', 'desempate'].includes(x.m) ? ' *' : ''} | ${x.sub.join(', ') || '—'} | ${x.cambia.join(', ') || '— (con estos argumentos, nada)'} | ${x.linea} |`));
md.push('', '## Acciones de cada concurso (`{ m: "mod", a }`)', '', 'Columnas: **B** sale como botón en `acciones()`; **C** aparece en el código de `aplicar`; **D** lleva datos (letra, carta, casilla…). «Cambia» son las claves de `estado.mod` que cambiaron al ejecutarla en la exploración (3×500 pasos, semilla fija). Vista: la salida dibuja `estado.mod` con `RENDER[modulo]`, filtrado por `server/publico.js`.', '');
for (const c of concursos) {
  md.push(`### ${c.nombre} (\`${c.modulo}\`)`, '', `Contrato: ${c.contrato.join(', ')} · ejemplo con ${c.ejemplo} filas · dibujo en la salida: ${c.salida ? 'sí' : 'NO ENCONTRADO'}`, '', '| acción | B | C | D | cambia |', '|---|---|---|---|---|');
  c.acciones.forEach(a => md.push(`| \`${a.id}\` | ${a.enBotones ? '✓' : ''} | ${a.enCodigo ? '✓' : ''} | ${a.conDatos ? '✓' : ''} | ${a.alcanzada ? a.cambia.join(', ') : '— (no alcanzada)'} |`));
  md.push('');
}
fs.writeFileSync(path.join(R, 'tests/INVENTARIO.md'), md.join('\n'));
const total = concursos.reduce((s, c) => s + c.acciones.length, 0), sinAlc = concursos.flatMap(c => c.acciones.filter(a => !a.alcanzada).map(a => c.modulo + '.' + a.id));
process.stdout.write(`Inventario: ${motor.length} acciones del motor, ${concursos.length} concursos, ${total} acciones de concurso; no alcanzadas en la exploración: ${sinAlc.length}\n${sinAlc.join(' ')}\n`);
process.exit(0);
