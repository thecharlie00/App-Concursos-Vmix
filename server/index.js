'use strict';
/*
 * PlatóLive — concursos de televisión para vMix, OBS y cualquier mezclador. Servidor local.
 * Sirve la aplicación (/), las salidas para vMix (/salida/...), el panel remoto (/control),
 * los recursos del proyecto (/recursos/...), una API JSON (/api/...) y WebSocket (/ws).
 */
const zlib = require('zlib'), http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');
const { crearSimulador } = require('./vmix-simulado');
const { crearTunel } = require('./tunel');
const simulador = crearSimulador();
const { Almacen, nuevoId } = require('./almacen');
const { Partida } = require('./motor');
const { definiciones, MODULOS, SONIDOS_COMUNES, reglasCon, EJEMPLOS } = require('./modulos');
const vmix = require('./vmix');
const LIC = require('./licencia');
const IA = require('./ia');
const { crearChat, leerVoto } = require('./chat');

const VERSION = '3.17.0';
const PRODUCTO = 'PlatóLive';
let PUERTO = Number(process.env.PUERTO || process.env.PORT || 8770); // puede cambiar al arrancar si Windows no deja usar este
const BASE = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, '..');
const WEB = path.join(__dirname, '..', 'web');
// Carpeta de datos: junto al programa si se puede escribir ahí. Si no (Windows bloquea el Escritorio y Documentos
// con el «acceso controlado a carpetas», o el programa está en una carpeta de solo lectura), en la carpeta de datos del usuario.
function carpetaUsuario() {
  const os = require('os'), h = os.homedir();
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA || path.join(h, 'AppData', 'Local'), 'PlatoLive');
  if (process.platform === 'darwin') return path.join(h, 'Library', 'Application Support', 'PlatoLive');
  return path.join(process.env.XDG_DATA_HOME || path.join(h, '.local', 'share'), 'platolive');
}
function sePuedeEscribir(dir) {
  try { fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, '.prueba-escritura'); fs.writeFileSync(f, 'ok'); fs.unlinkSync(f); return true; } catch (e) { return false; }
}
function elegirDatos() {
  const env = process.env.PLATOLIVE_DATOS || process.env.ESTUDIO_DATOS; if (env) return { dir: env, aviso: '' };
  const junto = path.join(BASE, 'Proyectos'); if (sePuedeEscribir(junto)) return { dir: junto, aviso: '' };
  const usr = path.join(carpetaUsuario(), 'Proyectos');
  return { dir: usr, aviso: `  No se puede guardar en ${BASE} (en Windows, por la protección de carpetas como Escritorio o Documentos; o es de solo lectura).\n  Los proyectos se guardan en ${usr}.` };
}
const ELEGIDO = elegirDatos();
const DATOS = ELEGIDO.dir;
// Lo que el programa descarga (cloudflared) va junto al programa si se puede; si no, a la carpeta del usuario
const ESCRIBIBLE = DATOS === path.join(BASE, 'Proyectos') ? BASE : path.dirname(DATOS);
const almacen = new Almacen(DATOS);
let partida = null;
// Licencia: prueba de 30 días, Gratis (con marca de agua) o Pro / Estudio / Pase de evento
function licencia() { const nuevo = !almacen.ajustes.primerUso, e = LIC.estado(almacen.ajustes); if (nuevo) almacen.guardarAjustes(); return e; }
const esPro = f => LIC.puede(licencia(), f);
const sinPro = (res, que) => json(res, 402, { error: `${que} es una función de PlatóLive Pro. Actívala en «Salidas y mezclador → Licencia».`, pro: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.bmp': 'image/bmp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.ogv': 'video/ogg', '.ico': 'image/x-icon' };

// Dirección para móviles: la del túnel de internet si está activo; si no, la IP de la red local
function urlPublica() { return tunel.url || `http://${(enRed() && ipsLocales()[0]) || 'localhost'}:${PUERTO}`; }
// Sin «modo red», el programa solo escucha en este ordenador (127.0.0.1) y Windows no enseña el aviso del firewall.
// Para pulsadores en móviles, tablets o vMix en otro PC se activa en «Salidas y mezclador → Red local» (Windows pregunta una vez).
const enRed = () => !!(almacen.ajustes.red || process.argv.includes('--red') || process.env.PLATOLIVE_RED);
const HOST = () => enRed() ? '0.0.0.0' : '127.0.0.1';
function cambiarRed(red, listo) {
  almacen.ajustes.red = !!red; almacen.guardarAjustes();
  servidor.close(); try { servidor.closeIdleConnections(); } catch (e) { /* ya estaba cerrada */ }
  const ok = () => { servidor.removeListener('error', ko); console.log(enRed() ? `  Red local activada: http://${ipsLocales()[0] || 'localhost'}:${PUERTO}/` : '  Red local desactivada: solo este ordenador.'); listo(null); };
  const ko = e => { servidor.removeListener('listening', ok); almacen.ajustes.red = false; almacen.guardarAjustes(); servidor.listen(PUERTO, '127.0.0.1'); listo(e); };
  servidor.once('listening', ok); servidor.once('error', ko); servidor.listen(PUERTO, HOST());
}
let tunelCtl = null; const tunel = { get url() { return tunelCtl ? tunelCtl.T.url : ''; } };
function ipsLocales() {
  return Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
}

/* --------------------------- envío de archivos --------------------------- */
// Textos (html, js, css, json, svg) comprimidos con gzip y guardados en memoria; con ETag el navegador no los vuelve a bajar si no han cambiado
const COMPRIMIBLE = /^(text\/|application\/(javascript|json)|image\/svg)/, gzCache = new Map();
function enviarArchivo(req, res, f, cache) {
  if (String(f).includes('\0')) { res.writeHead(404); return res.end('No encontrado'); } // 3.17 (PL-006)
  fs.stat(f, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('No encontrado'); }
    const tipo = MIME[path.extname(f).toLowerCase()] || 'application/octet-stream';
    const rango = req.headers.range, etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    const cab = { 'Content-Type': tipo, 'Accept-Ranges': 'bytes', 'Cache-Control': cache ? 'public, max-age=31536000, immutable' : 'no-cache', 'Access-Control-Allow-Origin': '*', ETag: etag };
    // 3.17 (PL-064): la versión comprimida lleva su propia ETag (-gz) y las dos dicen que dependen de Accept-Encoding
    const gzEtag = etag.slice(0, -1) + '-gz"', puedeGz = COMPRIMIBLE.test(tipo) && st.size > 1024;
    if (puedeGz) cab.Vary = 'Accept-Encoding';
    const inm = String(req.headers['if-none-match'] || '');
    if (!rango && (inm === etag || (puedeGz && inm === gzEtag))) { res.writeHead(304, Object.assign(cab, inm === gzEtag ? { ETag: gzEtag } : {})); return res.end(); }
    if (!rango && puedeGz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      let g = gzCache.get(f);
      if (!g || g.etag !== etag) { try { g = { etag, buf: zlib.gzipSync(fs.readFileSync(f), { level: 6 }) }; gzCache.set(f, g); } catch (e) { g = null; } }
      if (g) { res.writeHead(200, Object.assign(cab, { 'Content-Encoding': 'gzip', 'Content-Length': g.buf.length, ETag: gzEtag })); return res.end(g.buf); }
    }
    if (rango) { // necesario para vídeo y audio
      const m = /bytes=(\d*)-(\d*)/.exec(rango); let a = m && m[1] ? Number(m[1]) : 0, b = m && m[2] ? Number(m[2]) : st.size - 1;
      if (a >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      b = Math.min(b, st.size - 1);
      res.writeHead(206, Object.assign(cab, { 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 }));
      fs.createReadStream(f, { start: a, end: b }).pipe(res);
    } else { res.writeHead(200, Object.assign(cab, { 'Content-Length': st.size })); fs.createReadStream(f).pipe(res); }
  });
}
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function leerCuerpo(req, max = 1024 * 1024 * 1024) {
  return new Promise((ok, ko) => { const parts = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { ko(new Error('Archivo demasiado grande')); req.destroy(); } else parts.push(c); }); req.on('end', () => ok(Buffer.concat(parts))); req.on('error', ko); });
}
/** 3.17 (PL-004): escribe el cuerpo de la petición en un archivo, por trozos (memoria constante), con tope de tamaño. */
function recibirArchivo(req, destino, max) {
  let n = 0;
  const tope = new (require('stream').Transform)({ transform(c, _, cb) { n += c.length; if (n > max) { const e = new Error('demasiado grande'); e.code = 'DEMASIADO'; return cb(e); } cb(null, c); } });
  return require('stream/promises').pipeline(req, tope, fs.createWriteStream(destino));
}
async function leerJSON(req) { const b = await leerCuerpo(req, 50 * 1024 * 1024); return b.length ? JSON.parse(b.toString('utf8')) : {}; }

/* --------------------------- contexto para salidas --------------------------- */
// Aspecto propio de una plantilla: sus colores, letras y fondo mandan sobre los del tema (lo que deje vacío, sale del tema)
function temaCon(tema, asp) {
  if (!asp || typeof asp !== 'object') return tema;
  const t = Object.assign({}, tema), lleno = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '' && v != null));
  t.colores = Object.assign({}, tema.colores, lleno(asp.colores));
  t.fuentes = Object.assign({}, tema.fuentes, lleno(asp.fuentes));
  if (asp.fondo && asp.fondo.tipo) t.fondo = Object.assign({}, tema.fondo, lleno(asp.fondo));
  return t;
}
const TRE = require('../web/transicion-esquema');
const errores = require('./errores');
const PUB = require('./publico');
const transicionesProyecto = () => ((almacen.proyecto || {}).transiciones) || [];
// Margen antes de empezar una transición: las pantallas reciben la orden antes de que arranque (por defecto 120 ms)
const prerollMs = () => { const v = Number((((almacen.proyecto || {}).ajustes || {}).transiciones || {}).prerollMs); return Number.isFinite(v) ? Math.max(0, Math.min(2000, v)) : 120; };
function contexto(par = partida) {
  const p = almacen.proyecto; if (!p) return null;
  const recursos = {}; p.recursos.forEach(r => { recursos[r.id] = { url: '/recursos/' + r.archivo, tipo: r.tipo, nombre: r.nombre }; });
  const L = licencia();
  const base = { proyecto: { id: p.id, nombre: p.nombre }, tema: p.tema, recursos, version: VERSION, licencia: { edicion: L.edicion, marca: L.marca, pro: L.pro, piezas: LIC.puede(L, 'piezas') }, chat: chatPantalla(), transiciones: p.transiciones || [] };
  if (!par) return base;
  base.tema = temaCon(p.tema, par.plantilla && par.plantilla.aspecto);
  const def = definiciones()[par.plantilla.modulo];
  // Los jugadores pueden venir del programa (rondas encadenadas): la salida y la app los leen del episodio
  return Object.assign(base, { plantilla: par.plantilla, episodio: Object.assign({}, par.episodio, { jugadores: par.jugadores }), reglas: par.reglas, modulo: def, programa: infoPrograma(), enlaces: { votar: urlPublica() + '/votar', base: urlPublica() } });
}
// Modo prueba: partidas aisladas por sesión (vista previa + botones del editor), sin guardar nada ni tocar el directo
const almacenFalso = { leerJSON: () => null, escribirJSON() {}, rutaPartida: () => '' };
const demos = new Map(); // sesion -> { sb, plantilla }
function clientesDemo(sesion) { return [...clientes].filter(c => c.rol === 'demo' && c.sesion === sesion && c.readyState === 1); }
function crearDemo(ws, forzar, reset) {
  const p = almacen.proyecto; let pl = p && p.plantillas.find(x => x.id === ws.demo), gal = null;
  if (p && String(ws.demo).startsWith('galeria:')) { try { gal = leerPaqueteGaleria(ws.demo.slice(8)); pl = gal.plantilla; } catch (e) { pl = null; } }
  const contexto0 = contexto, contextoDemo = sb => { const c = contexto0(sb); if (gal && c) { if (gal.tema) c.tema = Object.assign({}, c.tema, gal.tema); c.recursos = Object.assign({}, c.recursos); (gal.recursos || []).forEach(r => { c.recursos[r.id] = { url: `/api/galeria/recurso?a=${encodeURIComponent(ws.demo.slice(8))}&id=${encodeURIComponent(r.id)}`, tipo: r.tipo, nombre: r.nombre }; }); } return c; };
  const enviar = m => clientesDemo(ws.sesion).forEach(c => c.send(m));
  let d = demos.get(ws.sesion);
  // Los botones de prueba del editor (demoControl) ven todo; la vista previa de la prueba, la vista pública
  const completoDemo = (sb, control) => { if (control) return JSON.stringify({ t: 'completo', ctx: contextoDemo(sb), estado: sb.estado, acciones: sb.acciones(), ahora: Date.now(), demo: true });
    const v = vistaDe(sb, sb.estado); return JSON.stringify({ t: 'completo', ctx: ctxPublico(contextoDemo(sb), v), estado: estadoPublico(sb.estado, v), acciones: [], ahora: Date.now(), demo: true }); };
  if (d && !forzar && d.plantilla === ws.demo && d.sb) { ws.send(completoDemo(d.sb, ws.demoControl)); return; }
  const previo = d && d.sb && d.plantilla === ws.demo && !reset ? { estado: d.sb.estado, huella: d.sb.huella() } : null;
  if (d && d.sb) d.sb.cancelarTimers();
  if (!pl || !MODULOS[pl.modulo]) { demos.delete(ws.sesion); enviar(JSON.stringify({ t: 'completo', ctx: contexto(null), estado: null, acciones: [], ahora: Date.now() })); return; }
  const ep = (gal && (gal.episodios || [])[0]) || (ws.demoEp && p.episodios.find(e => e.id === ws.demoEp && e.plantillaId === pl.id)) || p.episodios.find(e => e.plantillaId === pl.id) || {
    id: 'demo', nombre: 'Contenido de ejemplo', plantillaId: pl.id, contenido: JSON.parse(JSON.stringify(EJEMPLOS[pl.modulo] || { items: [] })),
    jugadores: [{ nombre: 'Jugador 1', color: '#ff3d63' }, { nombre: 'Jugador 2', color: '#3d6bff' }],
    rotulos: { invitado: { nombre: 'Nombre del invitado', detalle: 'Invitado' }, presentador: { nombre: 'Presentador', detalle: 'Presenta' } }, crono: { segundos: 30 } };
  const sb = new Partida({ almacen: almacenFalso, episodio: ep, plantilla: pl, transiciones: transicionesProyecto,
    alEmitir: (estado, eventos) => { const cs = clientesDemo(ws.sesion); let full = null, pub = null;
      cs.forEach(c => c.send(c.demoControl ? (full = full || JSON.stringify({ t: 'estado', estado, eventos, acciones: sb.acciones(), ahora: Date.now() })) : (pub = pub || mensajePublico(sb, estado, eventos)))); } });
  if (previo) { if (sb.huella() === previo.huella) { sb.estado = previo.estado; sb.limpiarTransitorios(); } else sb.estado.diseno = previo.estado.diseno; } // al editar se conserva la prueba
  demos.set(ws.sesion, { sb, plantilla: ws.demo });
  const cs = clientesDemo(ws.sesion); let full = null, pub = null;
  cs.forEach(c => c.send(c.demoControl ? (full = full || completoDemo(sb, true)) : (pub = pub || completoDemo(sb, false))));
}
function refrescarTodo() {
  difundir(mensajeCompleto(false), c => c.rol !== 'demo' && !esMovil(c) && !esPublico(c));
  difundir(mensajeCompleto(true), c => c.rol !== 'demo' && esPublico(c));
  difundir(mensajeMini(), esMovil);
  const hechas = new Set();
  for (const c of clientes) if (c.rol === 'demo' && c.readyState === 1 && !hechas.has(c.sesion)) { hechas.add(c.sesion); crearDemo(c, true); }
}
// Lo que ven los móviles de concursantes y público: nunca el contenido del episodio (las respuestas)
function mensajeMini() {
  const p = almacen.proyecto, e = partida && partida.estado;
  return JSON.stringify({ t: 'mini', ahora: Date.now(), proyecto: p ? p.nombre : '', colores: p ? p.tema.colores : {}, episodio: partida ? partida.episodio.nombre : '',
    jugadores: partida ? partida.jugadores.map(j => ({ nombre: j.nombre, color: j.color })) : [],
    pulsador: e ? e.pulsador : null, votacion: e ? { id: e.votacion.id, abierta: e.votacion.abierta, pregunta: e.votacion.pregunta, opciones: e.votacion.opciones } : null,
    marcador: e && e.marcador.visible ? { puntos: e.marcador.puntos, turno: e.marcador.turno } : null, desempate: e ? e.desempate : null });
}
const esMovil = c => c.rol === 'pulsador' || c.rol === 'votante';
/* 3.16 · Filtro de respuestas. Solo la app de control y el presentador reciben el contenido completo del episodio.
   Las salidas, el recinto, la vista previa y las pruebas reciben la vista pública (server/publico.js): sin ninguna
   solución que aún no se haya revelado, y sin botones. Cualquier papel que no esté en esta lista es público. */
const ROLES_COMPLETOS = new Set(['control', 'presentador']);
const esPublico = c => !ROLES_COMPLETOS.has(c.rol) && !esMovil(c);
const SIN_FILTRO = process.env.PLATOLIVE_SIN_FILTRO === '1'; // solo para las pruebas que comparan la pantalla con y sin filtro
function vistaDe(par, estado) {
  if (!par || !estado || SIN_FILTRO) return null;
  return PUB.vistaPublica(par.plantilla.modulo, ((par.episodio || {}).contenido || {}).items || [], estado.mod, par.reglas);
}
function ctxPublico(ctx, v) {
  if (!ctx || !ctx.episodio || !v) return ctx;
  // El nombre original de cada archivo puede ser la respuesta («cancion-ganadora.mp3»): a las pantallas solo va la dirección
  const recursos = {}; Object.entries(ctx.recursos || {}).forEach(([id, r]) => { recursos[id] = { url: r.url, tipo: r.tipo }; });
  // 3.17 (PL-022): el contenido de ejemplo del concurso (con sus respuestas) no va a las pantallas públicas
  const modulo = ctx.modulo ? Object.assign({}, ctx.modulo, { ejemplo: undefined }) : ctx.modulo;
  return Object.assign({}, ctx, { publico: true, recursos, modulo, reglas: v.reglas, episodio: Object.assign({}, ctx.episodio, { contenido: Object.assign({}, ctx.episodio.contenido, { items: v.items }) }) });
}
const estadoPublico = (estado, v) => (v && estado ? Object.assign({}, estado, { mod: v.mod }) : estado);
/** Mensaje de estado para las pantallas públicas. Las filas van solo cuando cambian (al revelar algo). */
function mensajePublico(par, estado, eventos) {
  const v = vistaDe(par, estado), m = { t: 'estado', estado: estadoPublico(estado, v), eventos: PUB.eventosPublicos(v, eventos), acciones: [], ahora: Date.now() };
  if (v && par) { const j = JSON.stringify(v.items); if (j !== par._itemsPublicos) { par._itemsPublicos = j; m.items = v.items; } }
  return JSON.stringify(m);
}
function mensajeCompleto(publico) {
  const ctx = contexto(), e = partida ? partida.estado : null;
  if (!publico) return JSON.stringify({ t: 'completo', ctx, estado: e, acciones: partida ? partida.acciones() : [], ahora: Date.now(), faltan: [...faltan.values()] });
  const v = vistaDe(partida, e);
  return JSON.stringify({ t: 'completo', ctx: ctxPublico(ctx, v), estado: estadoPublico(e, v), acciones: [], ahora: Date.now() });
}


/* --------------------------- chat en directo (Twitch / YouTube) --------------------------- */
const ajChat = () => (almacen.ajustes.chat = Object.assign({ canal: '', video: '', ytClave: '', votos: true, pantalla: true }, almacen.ajustes.chat));
const chatPantalla = () => { const c = ajChat(); return { votos: !!c.votos, pantalla: !!c.pantalla }; };
const chat = crearChat({
  alMensaje: m => {
    let voto = -1; const c = ajChat(), V = partida && partida.estado.votacion;
    if (c.votos && V && V.abierta) { voto = leerVoto(m.texto, V.opciones.length); if (voto >= 0 && !partida.votar(voto, m.plataforma + ':' + m.usuario, V.id)) voto = -1; }
    const comando = comunidad.mensaje(m);
    if (voto >= 0) comunidad.voto(m);
    // 3.16 · Solo sugerir: si el mensaje parece la respuesta, el operador lo ve marcado y decide. La pantalla no lo marca.
    const sugerida = !comando && voto < 0 && chatAdivina(m);
    difundir(JSON.stringify({ t: 'chat', m: Object.assign({}, m, { voto, acierta: false, sugerida }) }), c2 => c2.rol === 'control');
    difundir(JSON.stringify({ t: 'chat', m: Object.assign({}, m, { voto, acierta: false }) }), c2 => !esMovil(c2) && c2.rol !== 'demo' && c2.rol !== 'control');
  },
  alEstado: s => difundir(JSON.stringify({ t: 'chatEstado', chat: s }), c => c.rol === 'control')
});

/* --------------------------- «El chat adivina» y ranking del chat --------------------------- */
const CJ = require('./chatjuego');
const ajJuego = () => (almacen.ajustes.chatJuego = Object.assign({ adivina: true, puntos: 10, tolerante: true }, almacen.ajustes.chatJuego));
const rankingChat = () => (almacen.ajustes.rankingChat = almacen.ajustes.rankingChat || {});
let tRanking = null; const guardarRanking = () => { clearTimeout(tRanking); tRanking = setTimeout(() => almacen.guardarAjustes(), 1000); };
const topChat = () => CJ.topRanking(rankingChat(), 10);
/* 3.16 · «Solo sugerir». El programa nunca da por buena una respuesta él solo: si un mensaje del chat se parece a una
   respuesta en juego, se apunta como SUGERENCIA y solo la ve el operador (Directo → Chat). Al confirmarla pasa lo de
   siempre (resuelve, sale el nombre, suma al ranking); al descartarla no pasa nada. Antes de confirmar se vuelve a
   comprobar que esa respuesta sigue en juego: si la prueba cambió, la sugerencia ya no vale. */
let sugerencias = []; // { id, ts, clave, episodio, plataforma, usuario, nombre, color, texto, respuesta, accion, args, puntos }
const difundirSugerencias = () => difundir(JSON.stringify({ t: 'sugerencias', lista: sugerencias }), c => c.rol === 'control');
const claveObjetivo = (o, ep) => [ep, o.accion, JSON.stringify(o.args || {}), o.respuesta].join('|');
function objetivosChat() {
  if (!partida) return [];
  const mod = partida.plantilla.modulo; if (!CJ.MODULOS_CHAT.includes(mod)) return [];
  return CJ.objetivos(mod, partida.estado.mod, ((partida.episodio || {}).contenido || {}).items || [], partida.mod);
}
// ¿El mensaje parece la respuesta? Se sugiere al operador (el primero de cada persona y respuesta)
function chatAdivina(m) {
  const J = ajJuego(); if (!J.adivina || !partida || !m || m.plataforma === 'sistema') return false;
  const obj = objetivosChat().find(o => CJ.coincide(m.texto, o.respuesta, J.tolerante !== false));
  if (!obj) return false;
  const clave = claveObjetivo(obj, partida.episodio.id);
  if (sugerencias.some(x => x.clave === clave && x.plataforma === m.plataforma && x.usuario === m.usuario)) return true;
  const pts = obj.puntos != null ? Math.max(0, Number(obj.puntos) || 0) : Math.max(0, Number(J.puntos) || 0); // en «Cuanto más rara» vale lo rara que sea
  sugerencias.push({ id: 'sg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), clave, episodio: partida.episodio.id, plataforma: m.plataforma, usuario: m.usuario, nombre: m.nombre || m.usuario, color: m.color, texto: String(m.texto || '').slice(0, 120), respuesta: obj.respuesta, accion: obj.accion, args: obj.args || {}, puntos: pts });
  if (sugerencias.length > 30) sugerencias = sugerencias.slice(-30);
  difundirSugerencias(); return true;
}
function decidirSugerencia(id, confirmar) {
  if (id === '*') { sugerencias = []; difundirSugerencias(); return { ok: true }; }
  const s = sugerencias.find(x => x.id === id); if (!s) return { error: 'Esa sugerencia ya no está' };
  if (!confirmar) { sugerencias = sugerencias.filter(x => x.id !== id); difundirSugerencias(); return { ok: true }; }
  const obj = partida && partida.episodio.id === s.episodio ? objetivosChat().find(o => claveObjetivo(o, s.episodio) === s.clave) : null;
  if (!obj) { sugerencias = sugerencias.filter(x => x.clave !== s.clave); difundirSugerencias(); return { error: 'Esa respuesta ya no está en juego (la prueba cambió o ya se resolvió)' }; }
  const m = { plataforma: s.plataforma, usuario: s.usuario, nombre: s.nombre, color: s.color, texto: s.texto }, mod = partida.plantilla.modulo;
  comunidad.acierto(m);
  CJ.sumarRanking(rankingChat(), m.plataforma + ':' + m.usuario, m.nombre || m.usuario, m.color, s.puntos); guardarRanking();
  comunidad.decir(`🎉 {usuario} lo ha acertado: ${obj.respuesta}${s.puntos ? ` (+${s.puntos} en el ranking)` : ''}`, m);
  partida.ejecutar({ m: 'chatGana', sinCartel: mod === 'rara', accion: obj.accion, args: Object.assign({ quien: m.nombre || m.usuario }, obj.args), nombre: m.nombre || m.usuario, color: m.color, respuesta: obj.respuesta, puntos: s.puntos, top: topChat() });
  sugerencias = sugerencias.filter(x => x.clave !== s.clave); difundirSugerencias();
  return { ok: true };
}

/* --------------------------- Comunidad: monedas, comandos, tienda, sorteos, apuestas, «Último en pie» y metas --------------------------- */
const { crearComunidad, CFG_DEF: COM_DEF } = require('./comunidad');
const ajCom = () => { const c = almacen.ajustes.comunidad = Object.assign(JSON.parse(JSON.stringify(COM_DEF)), almacen.ajustes.comunidad); c.meta = Object.assign({}, COM_DEF.meta, c.meta); return c; };
const rutaCom = () => path.join(almacen.raiz, 'comunidad.json');
let DATOS_COM = null, tCom = null;
const comunidad = crearComunidad({
  cfg: ajCom,
  datos: () => DATOS_COM || (DATOS_COM = almacen.leerJSON(rutaCom()) || { u: {} }),
  guardar: ajustesTambien => { if (ajustesTambien) almacen.guardarAjustes(); clearTimeout(tCom); tCom = setTimeout(() => { if (DATOS_COM) almacen.escribirJSON(rutaCom(), DATOS_COM, true); }, 1500); },
  // Respuestas del «bot»: por el chat de Twitch si la cuenta está conectada; siempre se ven en el Directo
  responder: (texto, m) => {
    const bot = { plataforma: 'bot', usuario: 'platolive', nombre: 'PlatóLive', color: '', texto: String(texto).slice(0, 480), voto: -1 };
    difundir(JSON.stringify({ t: 'chat', m: bot }), c => c.rol === 'control');
    if (twitch.estado().conectado && (!m || ['twitch', 'prueba'].includes(m.plataforma))) twitch.enviarChat(texto).catch(e => avisoTwitch('No se pudo escribir en el chat de Twitch: ' + e.message));
  },
  orden: o => ejecutarOrden(o),
  pantalla: (parte, v, evento) => { if (!partida) return; if (parte === 'alerta') partida.ejecutar(Object.assign({ m: 'alerta' }, v)); else partida.ejecutar({ m: 'comunidad', parte, v, evento }, { interna: true }); },
  partida: () => partida
});
process.on('exit', () => { if (DATOS_COM) try { almacen.escribirJSON(rutaCom(), DATOS_COM, true); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } });

/* --------------------------- OBS Studio (obs-websocket 5) y automatizaciones --------------------------- */
const { crearObs } = require('./obs');
const ajObs = () => (almacen.ajustes.obs = Object.assign({ host: '127.0.0.1', puerto: 4455, clave: '', auto: false, automatizaciones: [] }, almacen.ajustes.obs));
const infoObs = () => { const a = ajObs(); return Object.assign({}, obs.estado(), { host: a.host, puerto: a.puerto, hayClave: !!a.clave, auto: a.auto, automatizaciones: a.automatizaciones || [] }); };
const obs = crearObs({ leer: ajObs, alEstado: () => difundir(JSON.stringify({ t: 'obsEstado', obs: infoObs() }), c => c.rol === 'control') });
// 3.15: puente común con los mezcladores (latencia medida cada 10 s, órdenes de transición con 500 ms y sin reintentos)
const { crearMezcladores } = require('./mezclador');
const jugTurno = () => partida && partida.jugadores[partida.estado.marcador.turno];
const MZ = crearMezcladores({
  datosVmix: () => ((almacen.proyecto || {}).ajustes || {}).vmix || {}, obs, ordenObs: r => ordenObs(r, jugTurno()),
  usa: p => { const m = mezclador(); return m === p || m === 'ambos'; },
  alCambio: est => difundir(JSON.stringify({ t: 'mezcladores', mezcladores: est }), c => c.rol === 'control')
});
const avisoObs = texto => difundir(JSON.stringify({ t: 'aviso', nivel: 'error', texto: 'OBS: ' + texto }), c => c.rol === 'control');

/* --------------------------- Twitch con la cuenta del streamer (encuestas, predicciones, puntos de canal) --------------------------- */
const { crearTwitch } = require('./twitchapi');
const ajTw = () => (almacen.ajustes.twitchApi = Object.assign({ clientId: '', encuestas: true, avisos: true, reglas: [] }, almacen.ajustes.twitchApi));
const twitch = crearTwitch({
  leer: ajTw, guardar: c => { almacen.ajustes.twitchApi = c; almacen.guardarAjustes(); },
  alEstado: s => difundir(JSON.stringify({ t: 'twitchEstado', twitch: infoTwitch() }), c => c.rol === 'control'),
  alEvento: e => alTwitch(e)
});
const normTxt = t => CJ.normalizar(t), normalizar = CJ.normalizar;
function infoTwitch() { const a = ajTw(); return Object.assign({}, twitch.estado(), { clientId: a.clientId, encuestas: a.encuestas, avisos: a.avisos, reglas: a.reglas || [], prediccion: PRED.actual ? { titulo: PRED.actual.title, estado: PRED.actual.status, resultados: (PRED.actual.outcomes || []).map(o => o.title) } : null }); }
// Un evento de Twitch: aviso en pantalla y, si hay reglas, la acción que el streamer haya elegido (con la misma sintaxis que los atajos)
function alTwitch(e) {
  const A = ajTw(); try { comunidad.eventoTwitch(e); } catch (er) { console.error('Comunidad:', er.message); } if (!partida) return;
  if (A.avisos) partida.ejecutar({ m: 'alerta', tipo: e.tipo, quien: e.quien, texto: e.tipo === 'recompensa' ? e.recompensa + (e.texto ? ': ' + e.texto : '') : e.texto, cantidad: e.cantidad });
  for (const r of A.reglas || []) {
    if (r.cuando !== e.tipo || !r.hacer) continue;
    if (r.cuando === 'recompensa' && r.nombre && normTxt(r.nombre) !== normTxt(e.recompensa)) continue;
    if (Number(r.min) && (Number(e.cantidad) || 0) < Number(r.min)) continue;
    ejecutarOrden(r.hacer);
  }
}
// Ejecuta una orden de atajo («crono/iniciar», «sfx/aplausos»…) sin petición HTTP de por medio
function ejecutarOrden(orden) {
  const [ruta, qs] = String(orden || '').replace(/^\/?(atajo\/)?/, '').split('?');
  const nulo = { writeHead() { }, setHeader() { }, end() { } };
  try { atajo(ruta.split('/').filter(Boolean), new URLSearchParams(qs || ''), nulo); } catch (e) { console.error('Regla de Twitch:', e.message); }
}
// Encuesta nativa a la vez que la votación de PlatóLive; al cerrar, sus votos se suman
const ENC = { id: null, vot: 0 };
async function encuestaTwitch(eventos) {
  if (!partida || !twitch.estado().conectado || !ajTw().encuestas || !esPro('twitch')) return;
  const V = partida.estado.votacion;
  if (eventos.some(e => e.tipo === 'votacionAbierta') && V.opciones.length <= 5) {
    try { const p = await twitch.crearEncuesta(V.pregunta || 'Votación', V.opciones, 600); Object.assign(ENC, { id: p && p.id, vot: V.id }); } catch (e) { avisoTwitch('No se pudo abrir la encuesta de Twitch: ' + e.message); }
  }
  if (eventos.some(e => e.tipo === 'votacionCerrada') && ENC.id) {
    const id = ENC.id, vot = ENC.vot; ENC.id = null;
    try { const votos = await twitch.terminarEncuesta(id); if (partida && votos.some(Boolean)) partida.ejecutar({ m: 'votosExternos', id: vot, votos }, { interna: true }); } catch (e) { avisoTwitch('No se pudo cerrar la encuesta de Twitch: ' + e.message); }
  }
}
const avisoTwitch = texto => difundir(JSON.stringify({ t: 'aviso', texto }), c => c.rol === 'control');
// Predicción con puntos de canal: «¿Acertará…?» con Sí / No (o lo que se escriba)
const PRED = { actual: null };
async function prediccion(b) {
  if (b.a === 'abrir') { const res = (b.resultados && b.resultados.length >= 2) ? b.resultados : ['Sí', 'No']; PRED.actual = await twitch.crearPrediccion(b.titulo || '¿Acertará?', res, Number(b.segundos) || 90); }
  else if (!PRED.actual) throw new Error('No hay ninguna predicción abierta');
  else if (b.a === 'bloquear') PRED.actual = await twitch.cambiarPrediccion(PRED.actual.id, 'LOCKED');
  else if (b.a === 'resolver') { const o = (PRED.actual.outcomes || [])[Number(b.i)]; if (!o) throw new Error('Resultado no válido'); await twitch.cambiarPrediccion(PRED.actual.id, 'RESOLVED', o.id); PRED.actual = null; }
  else if (b.a === 'cancelar') { await twitch.cambiarPrediccion(PRED.actual.id, 'CANCELED'); PRED.actual = null; }
}

// Twitch devuelve el permiso en el «#» de la dirección: esta página lo recoge y se lo pasa al programa
const PAGINA_VUELTA = `<!doctype html><meta charset="utf-8"><title>PlatóLive · Twitch</title><body style="font:16px system-ui;background:#101014;color:#eee;display:grid;place-items:center;height:100vh;margin:0"><div id="m">Conectando con Twitch…</div><script>
const h=new URLSearchParams(location.hash.slice(1)),q=new URLSearchParams(location.search),m=document.getElementById('m');
if(!h.get('access_token')){m.textContent='Twitch no ha dado permiso'+(q.get('error_description')?': '+q.get('error_description'):'')+'. Cierra esta pestaña y prueba otra vez.';}
else fetch('/api/twitch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accion:'token',token:h.get('access_token')})}).then(r=>r.json()).then(j=>{history.replaceState(null,'','/twitch/vuelta');m.textContent=j.error?('No se pudo conectar: '+j.error):('Cuenta de Twitch conectada ('+(j.login||'')+'). Ya puedes cerrar esta pestaña.');});
</script>`;

/* --------------------------- PIN para equipos remotos --------------------------- */
// Si hay PIN, los equipos que no son este ordenador necesitan PIN para editar o controlar. Las salidas para vMix siempre van libres.
// Lo que llega por un túnel (Cloudflare) o un proxy parece local, pero no lo es: esas cabeceras lo delatan
const esLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !req.headers['cf-connecting-ip'] && !req.headers['x-forwarded-for'];
// Enlaces personales de pulsador: una clave por jugador que solo sirve para pulsar
function secreto() { if (!almacen.ajustes.secreto) { almacen.ajustes.secreto = crypto.randomBytes(16).toString('hex'); almacen.guardarAjustes(); } return almacen.ajustes.secreto; }
// 3.17 (PL-012, PL-061): «Renovar enlaces» sube una generación por proyecto y los QR anteriores dejan de valer.
// Con la generación 0 la clave es la de siempre, así que los enlaces ya repartidos siguen funcionando al actualizar.
const genEnlaces = () => Number(((almacen.ajustes.enlaces || {})[(almacen.proyecto || {}).id || '']) || 0);
const clavePulsador = j => { const g = genEnlaces(); return crypto.createHmac('sha256', secreto()).update(((almacen.proyecto || {}).id || '') + ':' + j + (g ? ':' + g : '')).digest('base64url').slice(0, 10); };
const cookies = req => Object.fromEntries(String(req.headers.cookie || '').split(';').map(c => c.trim().split('=').map(decodeURIComponent)).filter(c => c[0]));
const pinActual = () => (almacen.ajustes.pin || '').trim();
const viaTunel = req => !!(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']);
/* 3.16.1 (PL-007) · PIN a prueba de tanteo: 5 fallos seguidos desde una IP la bloquean 30 s, y cada bloqueo nuevo dobla
   la espera (hasta 15 min). Las comparaciones son en tiempo constante y la cookie ya no guarda el PIN: guarda una firma
   (HMAC con el secreto del programa) que deja de valer si el PIN cambia. Las cookies antiguas con el PIN tal cual se
   siguen aceptando para no echar a nadie al actualizar; al volver a entrar se cambian por la firma. */
const INTENTOS_PIN = new Map(); // ip → { fallos, hasta, castigo }
const ipDe = req => req.socket.remoteAddress || '';
function pinBloqueado(req) { const x = INTENTOS_PIN.get(ipDe(req)); return !!(x && x.hasta > Date.now()); }
function pinFallo(req) {
  const ip = ipDe(req), x = INTENTOS_PIN.get(ip) || { fallos: 0, hasta: 0, castigo: 30e3 };
  if (++x.fallos >= 5) { x.hasta = Date.now() + x.castigo; x.castigo = Math.min(x.castigo * 2, 15 * 60e3); x.fallos = 0; console.error(`  Demasiados PIN incorrectos desde ${ip}: bloqueado ${Math.round((x.hasta - Date.now()) / 1000)} s`); }
  INTENTOS_PIN.set(ip, x); if (INTENTOS_PIN.size > 5000) INTENTOS_PIN.delete(INTENTOS_PIN.keys().next().value);
}
const igual = (a, b) => { const A = Buffer.from(String(a)), B = Buffer.from(String(b)); return A.length === B.length && crypto.timingSafeEqual(A, B); };
const fichaPin = pin => crypto.createHmac('sha256', secreto()).update('pin:' + pin).digest('base64url');
function autorizado(req, u) {
  const pin = pinActual(); if (esLocal(req)) return true;
  if (!pin) return !viaTunel(req); // por internet, sin PIN solo se puede pulsar (con enlace personal) y votar
  if (pinBloqueado(req)) return false;
  const ck = cookies(req).estudio_pin || '';
  if (ck && (igual(ck, fichaPin(pin)) || igual(ck, pin))) return true;
  const dado = (u && u.searchParams.get('pin')) || req.headers['x-pin'] || '';
  if (!dado) return false;
  if (igual(dado, pin)) { INTENTOS_PIN.delete(ipDe(req)); return true; }
  pinFallo(req); return false;
}

/* --------------------------- WebSocket --------------------------- */
const servidor = http.createServer(rutas);
// 3.17: las conexiones de la app y de los scripts se reutilizan más tiempo (con 5 s, un cliente podía reusar un socket que
// el servidor ya estaba cerrando y la petición fallaba con «other side closed»)
servidor.keepAliveTimeout = 30000; servidor.headersTimeout = 31000;
// 3.17 (PL-002): ningún mensaje de una página del programa pasa de unos KB; 1 MiB de tope (más grande → cierre 1009)
const wss = new WebSocketServer({ server: servidor, path: '/ws', maxPayload: 1024 * 1024 });
// Los errores del servidor HTTP (puerto ocupado o reservado) se tratan en escuchar(); sin esto, ws los relanzaba sin manejar y el programa se quedaba sin servidor
wss.on('error', () => { });
const clientes = new Set();
function difundir(msg, filtro) { for (const c of clientes) if (c.readyState === 1 && (!filtro || filtro(c))) c.send(msg); }
wss.on('connection', (ws, req) => {
  const u = new URL(req.url, 'http://x'); ws.rol = u.searchParams.get('rol') || 'salida'; ws.salida = u.searchParams.get('salida') || '';
  ws.autorizado = autorizado(req, new URL(req.url, 'http://x')); ws.ip = req.socket.remoteAddress || ''; ws.demo = u.searchParams.get('demo') || ''; ws.demoControl = u.searchParams.get('controles') === '1' && ws.autorizado; ws.demoEp = u.searchParams.get('episodio') || ''; ws.sesion = u.searchParams.get('sesion') || ('s' + Math.random());
  if (ws.demo) ws.rol = 'demo';
  // 3.17 (PL-005): ida y vuelta medida con el ping nativo; se queda la menor (un móvil no puede «acortarla»)
  ws.vivo = true; ws.on('pong', () => { ws.vivo = true; if (ws.tPing) { const r = Date.now() - ws.tPing; ws.rtt = Math.min(ws.rtt == null ? Infinity : ws.rtt, r); ws.tPing = 0; } });
  clientes.add(ws); ws.on('close', () => { clientes.delete(ws); if (ws.rol === 'demo' && !clientesDemo(ws.sesion).length) { const d = demos.get(ws.sesion); if (d && d.sb) d.sb.cancelarTimers(); demos.delete(ws.sesion); } difundirConexiones(); });
  if (ws.rol === 'presentador' && !ws.autorizado) { ws.close(); return; }
  if (viaTunel(req) && !ws.autorizado && !['pulsador', 'votante'].includes(ws.rol)) { ws.close(); return; }
  if (ws.rol === 'pulsador') {
    const j = u.searchParams.get('j'), k = u.searchParams.get('k') || '';
    ws.j = j === null || j === '' ? -1 : Number(j);
    ws.puedePulsar = ws.autorizado || (ws.j >= 0 && k && igual(k, clavePulsador(ws.j)));
    if (!ws.puedePulsar) { ws.send(JSON.stringify({ t: 'aviso', nivel: 'error', texto: 'Este enlace de pulsador no es válido. Pide uno nuevo a realización.' })); ws.close(); return; }
    desplazarPulsador(ws);
    try { ws.tPing = Date.now(); ws.ping(); } catch (e) { /* si no se puede medir ahora, se mide en el siguiente ping */ }
  }
  if (ws.rol === 'votante') ws.votante = String(u.searchParams.get('v') || '').slice(0, 40) || ('anon' + Math.random());
  if (ws.rol === 'demo') crearDemo(ws); else if (esMovil(ws)) ws.send(mensajeMini()); else { ws.send(mensajeCompleto(esPublico(ws))); if (ws.rol === 'control' && sugerencias.length) ws.send(JSON.stringify({ t: 'sugerencias', lista: sugerencias })); }
  difundirConexiones();
  ws.on('message', data => {
    let m; try { m = JSON.parse(data); } catch (e) { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'pulsar' && ws.rol === 'pulsador') { if (partida && ws.j >= 0) partida.ejecutar({ m: 'pulsador', a: 'pulsar', j: ws.j, t: horaPulsacion(ws, m.hora) }); return; }
    if (m.t === 'elegir' && ws.rol === 'pulsador' && ws.autorizado) { ws.j = Number(m.j); desplazarPulsador(ws); difundirConexiones(); return; }
    if (m.t === 'votar' && ws.rol === 'votante') { const ok = partida ? partida.votar(m.o, ws.votante, m.id) : false; ws.send(JSON.stringify({ t: 'voto', ok, o: m.o, id: m.id })); return; }
    if (m.t === 'ping') { ws.send(JSON.stringify({ t: 'pong', ahora: Date.now(), c: m.c })); return; }
    if (esMovil(ws)) return;
    if (m.t === 'accion' && ws.rol !== 'demo' && !ws.autorizado) { ws.send(JSON.stringify({ t: 'aviso', nivel: 'error', texto: 'Este equipo necesita el PIN para controlar' })); return; }
    // 3.17 (PL-001): solo el control manda acciones; las pantallas (salida, recinto, presentador…) solo miran
    if (m.t === 'accion' && ws.rol !== 'demo' && ws.rol !== 'control') { ws.send(JSON.stringify({ t: 'aviso', nivel: 'error', texto: 'Esta pantalla no puede controlar el programa' })); return; }
    if (m.t === 'accion') { if (ws.rol === 'demo') { const d = demos.get(ws.sesion); if (d && d.sb) d.sb.ejecutar(m.a); } else if (partida) { avisarChoque(ws, m.a); partida.ejecutar(m.a); } }
    else if (m.t === 'demoReiniciar' && ws.rol === 'demo') crearDemo(ws, true, true);
    else if (m.t === 'info') { ws.info = m.info; difundirConexiones(); }
    else if (m.t === 'falta' && ws.rol === 'salida') notarFalta(String(m.src || '')); // 3.17 (PL-054)
  });
});
setInterval(() => { for (const c of clientes) { if (!c.vivo) { c.terminate(); continue; } c.vivo = false; try { c.tPing = Date.now(); c.ping(); } catch (e) { /* conexión cerrándose: la limpia el siguiente ciclo */ } } }, 5000);
/* 3.17 (PL-005) · Hora de una pulsación. El móvil dice cuándo tocó (hora del servidor estimada) para compensar su red,
   pero no puede decir que fue antes de lo que permite su propia ida y vuelta (media + 40 ms) ni después de llegar. */
function horaPulsacion(ws, hora) {
  const llegada = partida && partida.ahora ? partida.ahora() : Date.now(), t = Number(hora);
  if (!Number.isFinite(t)) return llegada;
  const margen = Math.min(500, ws.rtt == null || !Number.isFinite(ws.rtt) ? 0 : ws.rtt / 2) + 40;
  return Math.min(llegada, Math.max(t, llegada - margen));
}
/* 3.17 (PL-061) · Un pulsador por jugador: si el mismo jugador se abre en otro móvil, el anterior se desconecta (y no
   se reconecta solo) y el Directo lo avisa. Así un QR fotografiado no deja pulsar por otro sin que se note. */
function desplazarPulsador(ws) {
  if (!(ws.j >= 0)) return;
  const otros = [...clientes].filter(c => c !== ws && c.rol === 'pulsador' && c.j === ws.j && c.readyState === 1);
  if (!otros.length) return;
  for (const c of otros) { try { c.send(JSON.stringify({ t: 'desplazado', texto: 'Este pulsador se ha abierto en otro móvil.' })); c.close(4001, 'desplazado'); } catch (e) { /* ya estaba cerrándose */ } }
  const nom = ((partida && partida.jugadores) || [])[ws.j]; avisarControl(`Pulsador de ${(nom && nom.nombre) || 'jugador ' + (ws.j + 1)}: se ha abierto en otro móvil (${(ws.ip || '').replace('::ffff:', '') || '¿?'}) y el anterior se ha desconectado`);
}
const avisarControl = (texto, nivel) => difundir(JSON.stringify({ t: 'aviso', nivel: nivel || 'aviso', texto }), c => c.rol === 'control');
/* 3.17 (PL-053) · Dos operadores a la vez: si llega una acción de otro control menos de 300 ms después, se aplica igual
   (en orden de llegada) pero a ese operador le llega qué acaba de hacer el otro. */
let ultimaAccion = null;
const nombreAccion = a => (a && (a.m === 'mod' ? a.a : a.m)) || '?';
function avisarChoque(ws, a) {
  const t = Date.now();
  if (ultimaAccion && ultimaAccion.ws !== ws && ultimaAccion.ws.readyState === 1 && t - ultimaAccion.t < 300) { try { ws.send(JSON.stringify({ t: 'aviso', nivel: 'aviso', texto: `Otro operador acaba de hacer «${nombreAccion(ultimaAccion.a)}» (hace ${t - ultimaAccion.t} ms); la tuya, «${nombreAccion(a)}», va detrás` })); } catch (e) { /* conexión cerrándose */ } }
  ultimaAccion = { ws, t, a };
}
function difundirConexiones() {
  const salidas = [...clientes].filter(c => c.rol === 'salida').map(c => ({ salida: c.salida, ancho: (c.info || {}).ancho, alto: (c.info || {}).alto, ip: (c.ip || '').replace('::ffff:', ''), fps: (c.info || {}).fps, audio: (c.info || {}).audio, version: (c.info || {}).version, vieja: !!((c.info || {}).version && (c.info || {}).version !== VERSION) })); // 3.17 (PL-063): versión de cada pantalla // fps y audio: cada 5 s (3.15)
  const pulsadores = [...clientes].filter(c => c.rol === 'pulsador' && c.j >= 0).map(c => ({ j: c.j, ip: (c.ip || '').replace('::ffff:', '') }));
  difundir(JSON.stringify({ t: 'conexiones', salidas, pulsadores, votantes: [...clientes].filter(c => c.rol === 'votante').length, controles: [...clientes].filter(c => c.rol === 'control').length }), c => c.rol === 'control');
}
function alEmitir(estado, eventos) {
  difundir(JSON.stringify({ t: 'estado', estado, eventos, acciones: partida ? partida.acciones() : [], ahora: Date.now() }), c => c.rol !== 'demo' && !esMovil(c) && !esPublico(c));
  if ([...clientes].some(c => c.rol !== 'demo' && esPublico(c))) difundir(mensajePublico(partida, estado, eventos), c => c.rol !== 'demo' && esPublico(c));
  difundir(mensajeMini(), esMovil);
}
// Acciones de vMix asociadas a eventos de la plantilla
/* --------------------------- Registro: lo que pasa en el directo, para repasarlo y exportarlo --------------------------- */
const rutaRegistro = () => path.join(almacen.carpeta(), 'registro.json');
const NO_REGISTRAR = new Set(['votos', 'pulsacion', 'coloca', 'quita', 'voltea', 'tapa', 'ultimos', 'aviso', 'sfx', 'pausa', 'opciones', 'pregunta', 'tiempoAviso', 'pulsadorArmado', 'pulsadorDesarmado', 'rotuloEntra', 'rotuloSale', 'piezaEntra', 'piezaSale', 'escena', 'musicaEmpieza', 'musicaPara', '_deshacer', 'contador', 'cambio', 'cuadroSale', 'podioSale', 'clasificacionSale']);
let registroMem = null, tRegistro = null;
function leerRegistro() { if (!almacen.actual) return { eventos: [], resultados: {} }; if (!registroMem || registroMem.proyecto !== almacen.actual) { const r = almacen.leerJSON(rutaRegistro()) || {}; registroMem = { proyecto: almacen.actual, eventos: Array.isArray(r.eventos) ? r.eventos : [], resultados: r.resultados || {} }; } return registroMem; }
function guardarRegistro() { clearTimeout(tRegistro); tRegistro = setTimeout(() => { try { const R = leerRegistro(); almacen.escribirJSON(rutaRegistro(), { eventos: R.eventos, resultados: R.resultados }); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } }, 800); }
function registrar(eventos) {
  if (!partida || !almacen.actual) return;
  const R = leerRegistro(), def = definiciones()[partida.plantilla.modulo] || {}, nombres = def.eventos || {}, js = partida.jugadores, ep = partida.episodio, ahora = Date.now();
  for (const e of eventos) {
    if (!e || !e.tipo || e.tipo[0] === '_' || NO_REGISTRAR.has(e.tipo) || (e.tipo === 'cambio' && !partida.estado)) continue;
    const j = e.j !== undefined ? Number(e.j) : undefined;
    R.eventos.push({ t: ahora, ep: ep.id, episodio: ep.nombre, tipo: e.tipo, que: nombres[e.tipo] || ({ cargado: 'Empieza el concurso' })[e.tipo] || e.tipo, j, jugador: j !== undefined && js[j] ? js[j].nombre : '', delta: e.delta, ensayo: !!partida.estado.ensayo });
  }
  if (R.eventos.length > 5000) R.eventos.splice(0, R.eventos.length - 5000);
  // Resultado de cada concurso: los puntos con los que va (o con los que acabó)
  R.resultados[ep.id] = { episodio: ep.nombre, modulo: partida.plantilla.modulo, jugadores: js.map((x, k) => ({ nombre: x.nombre, color: x.color, puntos: partida.estado.marcador.puntos[k] || 0 })), t: ahora };
  guardarRegistro();
}
function csv(filas) { return '\ufeff' + filas.map(f => f.map(v => { const x = v === undefined || v === null ? '' : String(v); return /[";\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(';')).join('\r\n'); }
const horaLocal = t => new Date(t).toLocaleString('es-ES', { hour12: false });
function informeHTML() {
  const R = leerRegistro(), p = almacen.proyecto || {}, prog = infoPrograma(), res = Object.values(R.resultados).sort((a, b) => a.t - b.t);
  const e = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const tabla = r => { const L = r.jugadores.slice().sort((a, b) => b.puntos - a.puntos); return `<table><tr><th>#</th><th>Jugador</th><th>Puntos</th></tr>${L.map((j, k) => `<tr><td>${k + 1}</td><td><i style="background:${e(j.color || '#888')}"></i>${e(j.nombre)}</td><td>${e(j.puntos)}</td></tr>`).join('')}</table>`; };
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Informe · ${e(p.nombre)}</title><style>
    body{font:14px/1.45 Inter,system-ui,sans-serif;color:#1d1d24;max-width:900px;margin:30px auto;padding:0 24px} h1{font-size:26px;margin:0} h2{font-size:18px;margin:26px 0 8px;border-bottom:2px solid #ff3d63;padding-bottom:4px}
    .sub{color:#666;margin:4px 0 20px} table{border-collapse:collapse;width:100%;margin:6px 0} th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #e4e4ea} th{font-size:12px;text-transform:uppercase;color:#777}
    td i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px} .ev td{font-size:12.5px} .imp{position:fixed;top:16px;right:16px;padding:8px 16px;border:0;border-radius:8px;background:#ff3d63;color:#fff;font-weight:700;cursor:pointer}
    @media print{.imp{display:none} body{margin:0}}</style></head><body><button class="imp" onclick="print()">Imprimir o guardar en PDF</button>
    <h1>${e(p.nombre || 'PlatóLive')}</h1><div class="sub">Informe del directo · ${e(horaLocal(Date.now()))} · PlatóLive ${VERSION}</div>
    ${prog ? `<h2>Programa${prog.tipo === 'eliminatorias' ? ' (eliminatorias)' : ''}</h2>${prog.tipo === 'eliminatorias' && prog.campeon >= 0 ? `<p>🏆 Campeón: <b>${e(prog.jugadores[prog.campeon].nombre)}</b></p>` : ''}${tabla({ jugadores: prog.jugadores })}` : ''}
    <h2>Resultados por concurso</h2>${res.length ? res.map(r => `<h3 style="margin:14px 0 2px">${e(r.episodio)}</h3>${tabla(r)}`).join('') : '<p>Todavía no se ha jugado ningún concurso.</p>'}
    <h2>Lo que pasó</h2><table class="ev"><tr><th>Hora</th><th>Concurso</th><th>Qué</th><th>Jugador</th><th>Puntos</th></tr>${R.eventos.filter(x => !x.ensayo).slice(-800).map(x => `<tr><td>${e(new Date(x.t).toLocaleTimeString('es-ES', { hour12: false }))}</td><td>${e(x.episodio)}</td><td>${e(x.que)}</td><td>${e(x.jugador)}</td><td>${x.delta !== undefined ? (x.delta > 0 ? '+' : '') + e(x.delta) : ''}</td></tr>`).join('')}</table></body></html>`;
}
function alEventos(eventos) {
  if (partida && partida.plantilla.modulo === 'preguntas') for (const e of eventos) { if ((e.tipo === 'correcta' || e.tipo === 'fallo') && e.k) comunidad.correcta(e.k); if (e.tipo === 'cambio') comunidad.nuevaPregunta(); }
  if (eventos.some(e => e.tipo === 'votacionAbierta' || e.tipo === 'votacionCerrada')) encuestaTwitch(eventos);
  try { registrar(eventos); } catch (e) { console.error('Registro:', e.message); }
  // Automatizaciones: «cuando pasa X, haz Y» con cualquier atajo (OBS, sonidos, tienda, comodines…). En ensayo no se disparan.
  if (partida && !partida.estado.ensayo) for (const e of eventos) for (const r of ajObs().automatizaciones || []) if (r.evento === e.tipo && r.hacer && (!/^\/?(atajo\/)?obs\//.test(r.hacer) || ['obs', 'ambos'].includes(mezclador()))) setTimeout(() => ejecutarOrden(r.hacer), Number(r.retardo) || 0);
  // Salida cancelada (otra acción del operador): el concurso siguiente se carga ya
  if (cargaPendiente && eventos.some(e => e.tipo === 'transicionCancelada' && e.origen === 'salida')) cargaPendiente.correr();
  const p = almacen.proyecto, pl = partida && partida.plantilla; if (!p || !pl) return;
  const { ip, puerto } = p.ajustes.vmix || {}, mez = mezclador();
  // Reglas «PlatóLive»: lanzar una transición cuando pasa algo (no son del mezclador: también funcionan en ensayo)
  for (const e of eventos) for (const regla of (Array.isArray(pl.vmix) ? pl.vmix : [])) {
    if (regla.mezclador !== 'plato' || regla.evento !== e.tipo || regla.funcion !== 'transicion' || !regla.input) continue;
    if (/^transicion/.test(e.tipo) && e.id === regla.input) continue; // una transición no se relanza a sí misma
    setTimeout(() => { if (partida) partida.ejecutar({ m: 'transicion', a: 'lanzar', id: regla.input, origen: 'regla' }, { interna: true }); }, Number(regla.retardo) || 0);
  }
  // Cortes del mezclador que van dentro de una transición (los programa el motor en su momento exacto)
  if (!partida.estado.ensayo) for (const e of eventos) {
    if (e.tipo !== 'transicionMezclador') continue;
    if (!MZ.adaptadores[e.plataforma] || !(mez === e.plataforma || mez === 'ambos')) continue;
    const jug = jugTurno(); let input = String(e.input || '');
    if (e.plataforma === 'vmix' && input.includes('{camara}')) { if (!jug || !jug.camara) continue; input = input.split('{camara}').join(jug.camara); }
    // Si el mezclador no responde, la transición sigue (imagen y sonido) y solo se avisa: nunca se para la emisión
    MZ.enviar(e.plataforma, e.funcion, input, e.valor).catch(err => difundir(JSON.stringify({ t: 'aviso', nivel: 'error', texto: `${errores.deConexion(e.plataforma === 'obs' ? 'OBS' : 'vMix', err, e.plataforma === 'obs' ? '' : dondeVmix())} (la transición sigue)` }), c => c.rol === 'control'));
  }
  if (!Array.isArray(pl.vmix)) return;
  if (partida.estado.ensayo) return;
  for (const e of eventos) for (const regla of pl.vmix) {
    if (regla.evento !== e.tipo || !regla.funcion || regla.mezclador === 'plato') continue;
    const jug = partida.jugadores[e.j !== undefined ? e.j : partida.estado.marcador.turno];
    if (regla.mezclador === 'obs') {
      // Acciones de OBS: {camara} = la escena o la fuente de OBS del jugador del evento
      if (mez !== 'obs' && mez !== 'ambos') continue;
      const ord = ordenObs(regla, jug); if (!ord) continue;
      setTimeout(() => obs.orden(ord).catch(err => avisoObs(err.message)), Number(regla.retardo) || 0);
      continue;
    }
    if (mez !== 'vmix' && mez !== 'ambos') continue;
    // {camara} = la entrada de vMix del jugador del evento (quien pulsa, a quien le toca, quien acierta…)
    let input = String(regla.input || '');
    if (input.includes('{camara}')) { if (!jug || !jug.camara) continue; input = input.split('{camara}').join(jug.camara); }
    setTimeout(() => vmix.funcion(ip, puerto, regla.funcion, { Input: input, Value: regla.valor, Duration: regla.duracion })
      .catch(err => difundir(JSON.stringify({ t: 'aviso', nivel: 'error', texto: errores.deConexion('vMix', err, dondeVmix()) }), c => c.rol === 'control')), Number(regla.retardo) || 0);
  }
}
// Mezclador del proyecto: vmix, obs, ambos o ninguno (los proyectos de antes de la 3.10 son de vMix)
const mezclador = () => { const m = ((almacen.proyecto || {}).ajustes || {}).mezclador; return ['vmix', 'obs', 'ambos', 'ninguno'].includes(m) ? m : 'vmix'; };
// Regla de OBS → orden para obs.orden(). funcion: escena | mostrar | ocultar | alternar | media | repeticion | grabar | pararGrabacion
function ordenObs(r, jug) {
  const cam = (txt, campo) => { txt = String(txt || ''); if (!txt.includes('{camara}')) return txt; return jug && jug[campo] ? txt.split('{camara}').join(jug[campo]) : null; };
  const f = r.funcion;
  if (f === 'escena') { const n = cam(r.input, 'escenaObs'); return n ? ['escena', n] : null; }
  if (f === 'mostrar' || f === 'ocultar' || f === 'alternar') { const n = cam(r.input, 'fuenteObs'); return n ? ['fuente', r.valor || '*', n, f === 'mostrar' ? 'on' : f === 'ocultar' ? 'off' : ''] : null; }
  if (f === 'media') { const n = cam(r.input, 'fuenteObs'); return n ? ['media', n, 'reiniciar'] : null; }
  if (f === 'repeticion') return ['repeticion'];
  if (f === 'grabar') return ['grabar', 'on'];
  if (f === 'pararGrabacion') return ['grabar', 'off'];
  return null;
}
/* --------------------------- Programa: rondas encadenadas --------------------------- */
// Con el programa activado, los mismos jugadores pasan de un concurso a otro de la escaleta llevando sus puntos,
// y tras cada concurso pueden pasar solo los N mejores.
const rutaPrograma = () => path.join(almacen.carpeta(), 'programa.json');
function configPrograma() { const c = (almacen.proyecto && almacen.proyecto.ajustes.programa) || {}; return { activo: !!c.activo && Array.isArray(c.jugadores) && c.jugadores.length > 0, jugadores: c.jugadores || [], pasan: c.pasan || {}, puntos: c.puntos === 'cero' ? 'cero' : 'arrastrar', tipo: c.tipo === 'eliminatorias' && (c.jugadores || []).length >= 2 ? 'eliminatorias' : 'liga' }; }
/* ---- Torneo por eliminatorias: cuadro de partidos a dos. Cada concurso de la escaleta es un partido. ---- */
// -1 = hueco libre (pasa el otro sin jugar), -2 = por decidir
function crearCuadro(n) {
  let tam = 2; while (tam < n) tam *= 2;
  // Orden clásico de cabezas de serie (1 contra el último, y 1 y 2 solo se cruzan en la final)
  let orden = [0]; while (orden.length < tam) { const L = orden.length * 2; orden = orden.flatMap(x => [x, L - 1 - x]); }
  const r0 = []; for (let i = 0; i < tam; i += 2) { const a = orden[i] < n ? orden[i] : -1, b = orden[i + 1] < n ? orden[i + 1] : -1; r0.push({ a, b, g: -2 }); }
  const rondas = [r0]; for (let k = tam / 4; k >= 1; k /= 2) rondas.push(Array.from({ length: k }, () => ({ a: -2, b: -2, g: -2 })));
  const C = { rondas }; avanzarCuadro(C); return C;
}
function avanzarCuadro(C) {
  C.rondas.forEach((R, r) => R.forEach((M, m) => {
    if (r > 0) { const pa = C.rondas[r - 1][2 * m], pb = C.rondas[r - 1][2 * m + 1]; M.a = pa.g; M.b = pb.g; }
    if (M.g === -2 || M.g === undefined) { if (M.a >= 0 && M.b === -1) M.g = M.a; else if (M.b >= 0 && M.a === -1) M.g = M.b; else if (M.a === -1 && M.b === -1) M.g = -1; }
    if (M.g >= 0 && M.g !== M.a && M.g !== M.b) M.g = -2; // el ganador ya no está en este partido (se corrigió uno anterior)
  }));
}
function partidoActual(C) { for (let r = 0; r < C.rondas.length; r++) for (let m = 0; m < C.rondas[r].length; m++) { const M = C.rondas[r][m]; if (M.a >= 0 && M.b >= 0 && M.g < 0) return { r, m }; } return null; }
function campeon(C) { const F = C.rondas[C.rondas.length - 1][0]; return F && F.g >= 0 ? F.g : -1; }
function estadoPrograma() {
  const c = configPrograma(); let v = almacen.actual ? almacen.leerJSON(rutaPrograma()) : null;
  if (!v || !Array.isArray(v.activos) || v.puntos.length !== c.jugadores.length || v.activos.some(i => i >= c.jugadores.length)) v = { activos: c.jugadores.map((_, i) => i), puntos: c.jugadores.map(() => 0), rondas: [] };
  if (c.tipo === 'eliminatorias' && (!v.cuadro || v.cuadro.n !== c.jugadores.length)) v.cuadro = Object.assign(crearCuadro(c.jugadores.length), { n: c.jugadores.length });
  return v;
}
function guardarPrograma(v) { almacen.escribirJSON(rutaPrograma(), v); }
function reiniciarPrograma() { const c = configPrograma(); const v = { activos: c.jugadores.map((_, i) => i), puntos: c.jugadores.map(() => 0), rondas: [] }; if (c.tipo === 'eliminatorias') v.cuadro = Object.assign(crearCuadro(c.jugadores.length), { n: c.jugadores.length }); guardarPrograma(v); return v; }
// Cierra el partido en juego: gana quien tenga más puntos (con empate no se cierra: se repite o se elige a mano)
function cerrarPartido() {
  if (!partida || !partida.programa || !partida.programa.partido) return null;
  const v = estadoPrograma(), { r, m } = partida.programa.partido, M = v.cuadro && v.cuadro.rondas[r] && v.cuadro.rondas[r][m]; if (!M || M.g >= 0) return v;
  const pts = partida.estado.marcador.puntos, idx = partida.programa.indices; if (pts[0] === pts[1]) { v.empate = true; return v; }
  M.g = idx[pts[0] > pts[1] ? 0 : 1]; M.puntos = [pts[0], pts[1]]; avanzarCuadro(v.cuadro); delete v.empate; guardarPrograma(v); return v;
}
// Al salir hacia delante de un concurso: se apuntan los puntos y se quedan los N mejores
function cerrarRonda() {
  const c = configPrograma(); if (!c.activo || !partida || !partida.programa) return null;
  const v = estadoPrograma(), idx = partida.programa.indices, pts = partida.estado.marcador.puntos;
  idx.forEach((i, k) => { v.puntos[i] = Number(pts[k]) || 0; });
  const n = Number(c.pasan[partida.episodio.id]) || 0, antes = v.activos.slice();
  if (n > 0 && n < v.activos.length) v.activos = v.activos.slice().sort((a, b) => v.puntos[b] - v.puntos[a] || a - b).slice(0, n).sort((a, b) => a - b);
  v.rondas.push({ episodio: partida.episodio.id, nombre: partida.episodio.nombre, puntos: idx.map(i => v.puntos[i]), jugadores: idx.slice(), fuera: antes.filter(i => !v.activos.includes(i)) });
  guardarPrograma(v); return v;
}
function infoPrograma() {
  const c = configPrograma(); if (!c.activo) return null; const v = estadoPrograma();
  const ult = v.rondas[v.rondas.length - 1];
  const base = { tipo: c.tipo, jugadores: c.jugadores.map((j, i) => ({ nombre: j.nombre, color: j.color, puntos: v.puntos[i], sigue: v.activos.includes(i) })), rondas: v.rondas.length, eliminados: ult ? ult.fuera.map(i => c.jugadores[i].nombre) : [], pasan: c.pasan, modoPuntos: c.puntos };
  if (c.tipo === 'eliminatorias' && v.cuadro) { const act = partidoActual(v.cuadro), cam = campeon(v.cuadro); Object.assign(base, { cuadro: v.cuadro.rondas, actual: act, campeon: cam, empate: !!v.empate, eliminados: [] }); base.jugadores.forEach((j, i) => { j.sigue = cam >= 0 ? i === cam : !v.cuadro.rondas.some(R => R.some(M => M.g >= 0 && (M.a === i || M.b === i) && M.g !== i)); }); }
  return base;
}
/* Transición de salida: antes de cambiar de concurso se reproduce la salida del que está en el aire y, cuando acaba,
 * se carga el siguiente. Si el operador vuelve a pedir el cambio mientras tanto (o la salida se cancela), se carga ya:
 * en directo manda el operador, nunca la animación. */
let cargaPendiente = null;
function conTransicionSalida(fn) {
  if (cargaPendiente) { const c = cargaPendiente; cargaPendiente = null; clearTimeout(c.t); c.ok(null); return Promise.resolve().then(fn); } // con prisa: ya
  const id = partida && partida.idTransicion('salida');
  if (!id || !partida.defTransicion(id)) return Promise.resolve().then(fn);
  partida.ejecutar({ m: 'transicion', a: 'lanzar', id, origen: 'salida' }, { interna: true });
  const T = partida.estado.transicion || {}, D = Math.max(0, (T.finEn || Date.now()) - Date.now()); // incluye el preroll
  return new Promise((ok, mal) => {
    const c = { ok, correr: () => { if (cargaPendiente !== c) return; cargaPendiente = null; clearTimeout(c.t); try { ok(fn()); } catch (e) { mal(e); } } };
    c.t = setTimeout(c.correr, D + 60); cargaPendiente = c;
  });
}
function cargarPartida(epId, { paso, entrada = true } = {}) {
  if (sugerencias.length) { sugerencias = []; difundirSugerencias(); } // las del chat son de la prueba que se va
  const p = almacen.proyecto; const ep = p.episodios.find(e => e.id === epId); if (!ep) throw new Error('Episodio no encontrado');
  const pl = p.plantillas.find(x => x.id === ep.plantillaId); if (!pl) throw new Error('El episodio no tiene plantilla');
  if (!MODULOS[pl.modulo]) throw new Error('Módulo desconocido: ' + pl.modulo);
  const c = configPrograma(); let extra = {};
  if (c.activo && c.tipo === 'eliminatorias') {
    let v; if (paso === 'primero') v = reiniciarPrograma(); else if (paso === 'siguiente') v = cerrarPartido() || estadoPrograma(); else v = estadoPrograma();
    const act = partidoActual(v.cuadro), F = v.cuadro.rondas[v.cuadro.rondas.length - 1][0];
    const par = act ? [v.cuadro.rondas[act.r][act.m].a, v.cuadro.rondas[act.r][act.m].b] : (F.a >= 0 && F.b >= 0 ? [F.a, F.b] : c.jugadores.map((_, i) => i).slice(0, 2));
    // Con la partida guardada del mismo partido se sigue; si cambia el partido, empieza de cero
    extra = { jugadores: par.map(i => Object.assign({}, c.jugadores[i])), puntosIniciales: null, nueva: paso === 'siguiente' || paso === 'primero', programa: { indices: par, partido: act } };
  } else if (c.activo) {
    let v;
    if (paso === 'primero') v = reiniciarPrograma();
    else if (paso === 'siguiente') v = cerrarRonda() || estadoPrograma();
    else v = estadoPrograma();
    const indices = v.activos.slice();
    extra = { jugadores: indices.map(i => Object.assign({}, c.jugadores[i])), puntosIniciales: c.puntos === 'cero' ? null : indices.map(i => v.puntos[i]), nueva: paso === 'siguiente' || paso === 'primero' };
    extra.programa = { indices };
  }
  if (partida) partida.cerrar();
  partida = new Partida(Object.assign({ almacen, episodio: ep, plantilla: pl, alEmitir, alEventos, alAviso: (texto, nivel) => avisarControl(texto, nivel), transiciones: transicionesProyecto, preroll: prerollMs, latencia: MZ.latencia }, extra));
  if (extra.programa) partida.programa = extra.programa;
  if (extra.nueva) partida.guardar();
  try { registrar([{ tipo: 'cargado' }]); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
  p.ajustes.directo = epId; almacen.guardar(p);
  refrescarTodo();
  if (entrada) partida.lanzarEntrada(); // transición de entrada del concurso (no al abrir el programa y recuperar el directo)
  setTimeout(() => { try { comunidad.repintar(); } catch (e) { /* el chat es opcional */ } }, 50);
  faltan.clear();
  setTimeout(() => { const f = recursosQueFaltan(ep, pl); p.recursos.filter(r => f.includes(r.nombre)).forEach(r => faltan.set(r.archivo, r.nombre)); if (f.length) refrescarControl(); if (f.length) avisarControl(`Faltan ${f.length === 1 ? 'un archivo' : f.length + ' archivos'} de este concurso en el disco: ${f.slice(0, 5).join(', ')}${f.length > 5 ? '…' : ''}. En la salida se verá un hueco neutro.`, 'error'); }, 300);
  return partida;
}

/* --------------------------- importar «Antes o después» --------------------------- */
function importarAntesODespues(texto) {
  const sb = { window: {} }; vm.runInNewContext(String(texto), sb, { timeout: 2000 });
  const C = sb.window.CONCURSO; if (!C || !Array.isArray(C.fotos)) throw new Error('El archivo no parece un config.js del concurso «Antes o después»');
  const p = almacen.proyecto;
  const guardarImagen = src => {
    if (!src) return '';
    const m = /^data:image\/(\w+);base64,(.*)$/.exec(src);
    if (m) return almacen.añadirRecurso('importada.' + (m[1] === 'jpeg' ? 'jpg' : m[1]), Buffer.from(m[2], 'base64')).id;
    // Ruta relativa (fotos/01.jpg): se busca en la biblioteca por nombre de archivo (las fotos se suben junto al config.js)
    const base = String(src).split(/[\\/]/).pop().toLowerCase();
    const r = [...p.recursos].reverse().find(x => x.nombre.toLowerCase() === base);
    return r ? r.id : '';
  };
  const items = C.fotos.map(f => ({ titulo: f.titulo || '', fecha: f.fecha || '', imagen: guardarImagen(f.imagen) }));
  const T = C.triptico || {};
  const plantilla = {
    id: nuevoId('p'), nombre: 'Antes o después (importada)', modulo: 'paneles',
    reglas: { formatoOrdinal: C.formatoOrdinal || 'ca', mostrarTitulo: C.mostrarTitulo !== false, mostrarFecha: C.mostrarFecha !== false, semilla: C.semilla || 2026, textoFinal: '¡Orden correcto!' },
    escena: { titulo: C.titulo || '¿En qué orden pasó?', subtitulo: C.subtitulo || '2026', mostrarTitulo: true, mostrarMarcador: false, mostrarCrono: false, diseno: C.diseno === 'triptico' ? 'dividido' : 'completo',
      ventanas: { invitado: { etiqueta: (T.invitado || {}).etiqueta || 'Invitado', foto: guardarImagen((T.invitado || {}).foto) }, presentadores: { etiqueta: (T.presentadores || {}).etiqueta || 'Presentan', foto: guardarImagen((((T.presentadores || {}).personas) || [])[0] && T.presentadores.personas[0].foto) } }, estiloRotulo: C.estiloRotulo || 'neon' },
    sonidos: {}, vmix: []
  };
  const pp = ((T.presentadores || {}).personas) || [];
  const episodio = { id: nuevoId('e'), nombre: 'Episodio importado', plantillaId: plantilla.id, contenido: { items }, jugadores: [],
    rotulos: { invitado: { nombre: (T.invitado || {}).nombre || '', detalle: (T.invitado || {}).detalle || '' }, presentador: { nombre: pp.map(x => x.nombre).filter(Boolean).join(' y '), detalle: (pp[0] || {}).detalle || '' } }, crono: { segundos: 60 } };
  p.plantillas.push(plantilla); p.episodios.push(episodio);
  if (typeof C.volumen === 'number') p.tema.volumen = C.volumen;
  almacen.guardar(p);
  return { plantilla: plantilla.id, episodio: episodio.id, fotos: items.length, sinImagen: items.filter(i => !i.imagen).length };
}




/* --------------------------- galería de plantillas --------------------------- */
// Las de serie van en web/galeria (con índice); las del usuario en Proyectos/_galeria (compartidas entre proyectos)
const dirGaleriaPropia = () => path.join(DATOS, '_galeria');
const cacheGaleria = new Map();
function leerPaqueteGaleria(archivo) {
  const nombre = path.basename(String(archivo || '')); if (!/\.concurso$/.test(nombre)) throw new Error('Archivo no válido');
  const propio = String(archivo).startsWith('propia/'), f = propio ? path.join(dirGaleriaPropia(), nombre) : path.join(WEB, 'galeria', nombre);
  const st = fs.statSync(f), c = cacheGaleria.get(f); if (c && c.t === st.mtimeMs) return c.d;
  const d = JSON.parse(fs.readFileSync(f, 'utf8')); cacheGaleria.set(f, { t: st.mtimeMs, d }); return d;
}
function listaGaleria() {
  let serie = []; try { serie = JSON.parse(fs.readFileSync(path.join(WEB, 'galeria', 'indice.json'), 'utf8')).map(x => Object.assign(x, { origen: 'serie' })); } catch (e) { /* contenido no válido: se ignora */ }
  let propias = []; try {
    propias = fs.readdirSync(dirGaleriaPropia()).filter(f => f.endsWith('.concurso')).map(f => { try { const d = leerPaqueteGaleria('propia/' + f); return { id: 'propia-' + f, archivo: 'propia/' + f, origen: 'propia', nombre: d.plantilla.nombre, descripcion: d.descripcion || '', modulo: d.plantilla.modulo, tema: d.tema ? d.tema.nombre : '', colores: d.tema ? d.tema.colores : null, items: (d.episodios || []).reduce((n, e) => n + ((e.contenido || {}).items || []).length, 0), jugadores: ((d.episodios || [])[0] || {}).jugadores ? d.episodios[0].jugadores.length : 0, idioma: '' }; } catch (e) { return null; } }).filter(Boolean);
  } catch (e) { /* archivo que no está o no se puede leer: se sigue sin él */ }
  return propias.concat(serie);
}

/* --------------------------- proyecto de ejemplo --------------------------- */
// Un proyecto con una plantilla y un episodio de cada tipo de concurso, en la escaleta, para probar nada más instalar.
function crearProyectoEjemplo(nombre) {
  const id = almacen.crear(nombre || 'Proyecto de ejemplo'), p = almacen.abrir(id), defs = definiciones();
  const titulos = { paneles: ['¿En qué orden pasó?', '2026'], letras: ['Panel de letras', 'Resuelve'], rosco: ['El rosco', 'A por todas'] };
  Object.entries(defs).forEach(([mod, d]) => {
    const reglas = {}; d.reglas.forEach(r => reglas[r.k] = r.def);
    const [tit, sub] = titulos[mod] || [d.nombre, '2026'];
    const pl = { id: nuevoId('p'), nombre: d.nombre, modulo: mod, reglas, sonidos: {}, vmix: [],
      escena: { titulo: tit, subtitulo: sub, mostrarTitulo: true, diseno: 'completo', mostrarMarcador: !['paneles', 'rosco'].includes(mod), mostrarCrono: mod === 'rosco', ventanas: { invitado: { etiqueta: 'Invitado', foto: '' }, presentadores: { etiqueta: 'Presentan', foto: '' } } } };
    if (mod === 'preguntas' || mod === 'masomenos') pl.reglas.puntos = 100;
    if (mod === 'revelado') Object.assign(pl.reglas, { puntosInicio: 100, restaPaso: 5 });
    p.plantillas.push(pl);
    p.episodios.push({ id: nuevoId('e'), nombre: 'Ejemplo · ' + d.nombre, plantillaId: pl.id, contenido: JSON.parse(JSON.stringify(EJEMPLOS[mod] || { items: [] })),
      jugadores: ['paneles', 'rosco'].includes(mod) ? [] : [{ nombre: 'Jugador 1', color: '#ff3d63' }, { nombre: 'Jugador 2', color: '#3d6bff' }],
      rotulos: { invitado: { nombre: 'Nombre del invitado', detalle: 'Invitado' }, presentador: { nombre: 'Presentadores', detalle: 'Presentan' } }, crono: { segundos: mod === 'rosco' ? 150 : 30 } });
  });
  // imágenes de ejemplo (ilustraciones propias incluidas en web/ejemplos)
  const img = n => { try { return almacen.añadirRecurso(`ejemplo-${n}.jpg`, fs.readFileSync(path.join(WEB, 'ejemplos', `ej${n}.jpg`))).id; } catch (e) { return ''; } };
  const ids = [1, 2, 3, 4, 5, 6, 7, 8].map(img), epDe = mod => p.episodios.find(e => p.plantillas.find(x => x.id === e.plantillaId).modulo === mod);
  const pan = epDe('paneles'); if (pan) pan.contenido.items = [['Atardecer en la montaña', 'Enero'], ['La ciudad de noche', 'Marzo'], ['Sol sobre el mar', 'Abril'], ['El bosque', 'Junio'], ['Globos en el cielo', 'Agosto'], ['El faro', 'Octubre']].map(([t, f], i) => ({ titulo: t, fecha: f, imagen: ids[i] }));
  const rev = epDe('revelado'); if (rev) rev.contenido.items = [{ imagen: ids[5], respuesta: 'Un faro', pista: 'Junto al mar' }, { imagen: ids[4], respuesta: 'Globos aerostáticos', pista: 'Vuelan' }, { imagen: ids[7], respuesta: 'Una ciudad', pista: 'De noche' }];
  p.ajustes.escaleta = p.episodios.map(e => e.id);
  almacen.guardar(p); return id;
}

/* --------------------------- exportar / importar plantillas (.concurso) --------------------------- */
function exportarPlantilla(plId, conEpisodios, conTema) {
  const p = almacen.proyecto, pl = p.plantillas.find(x => x.id === plId); if (!pl) throw new Error('Plantilla no encontrada');
  const episodios = conEpisodios ? p.episodios.filter(e => e.plantillaId === pl.id) : [];
  const texto = JSON.stringify([pl, episodios, conTema ? p.tema : null]);
  const usados = p.recursos.filter(r => texto.includes('"' + r.id + '"') || texto.includes('"rec:' + r.id + '"'));
  const recursos = usados.map(r => ({ id: r.id, nombre: r.nombre, tipo: r.tipo, datos: fs.readFileSync(almacen.rutaRecurso(r.archivo)).toString('base64') }));
  return { formato: 'estudio-de-concursos', version: 1, exportado: new Date().toISOString(), plantilla: pl, episodios, tema: conTema ? p.tema : null, recursos };
}
function importarPaquete(texto, aplicarTema) {
  let d; try { d = JSON.parse(texto); } catch (e) { throw new Error('El archivo no es un paquete .concurso válido'); }
  if (d.formato !== 'estudio-de-concursos' || !d.plantilla) throw new Error('El archivo no es un paquete .concurso válido');
  if (!MODULOS[d.plantilla.modulo]) throw new Error('Este paquete usa un tipo de concurso que esta versión no conoce: ' + d.plantilla.modulo);
  const p = almacen.proyecto, mapa = {};
  (d.recursos || []).forEach(r => { mapa[r.id] = almacen.añadirRecurso(r.nombre, Buffer.from(r.datos, 'base64')).id; });
  let js = JSON.stringify({ plantilla: d.plantilla, episodios: d.episodios || [], tema: d.tema || null });
  Object.entries(mapa).forEach(([a, b]) => { js = js.split('"' + a + '"').join('"' + b + '"').split('"rec:' + a + '"').join('"rec:' + b + '"'); });
  const o = JSON.parse(js), pl = o.plantilla, viejo = pl.id;
  pl.id = nuevoId('p'); if (p.plantillas.some(x => x.nombre === pl.nombre)) pl.nombre += ' (importada)';
  p.plantillas.push(pl);
  o.episodios.forEach(e => { e.id = nuevoId('e'); e.plantillaId = pl.id; p.episodios.push(e); });
  if (aplicarTema && o.tema) p.tema = o.tema;
  almacen.guardar(p);
  return { plantilla: pl.id, episodios: o.episodios.length, recursos: Object.keys(mapa).length, viejo };
}

/* --------------------------- atajos HTTP (Stream Deck / Bitfocus Companion) --------------------------- */
// GET /atajo/<orden>/<valor>...  — pensado para botones de «Generic HTTP» en Companion o cualquier mando que haga peticiones web.
function posEscaleta() { const p = almacen.proyecto; if (!p) return null; const es = (p.ajustes.escaleta || []).filter(id => p.episodios.some(e => e.id === id)); return { posicion: partida ? es.indexOf(partida.episodio.id) + 1 : 0, total: es.length, episodios: es.map(id => p.episodios.find(e => e.id === id).nombre) }; }
function atajo(partes, q, res) {
  const [orden, v1, v2] = partes;
  if (orden === 'estado' || !orden) {
    const e = partida && partida.estado;
    return json(res, 200, e ? { episodio: partida.episodio.nombre, modulo: partida.plantilla.modulo, escena: e.escena, diseno: e.diseno, ensayo: e.ensayo, puntos: e.marcador.puntos, turno: e.marcador.turno, crono: e.crono.corriendo ? Math.max(0, Math.ceil((e.crono.finEn - Date.now()) / 1000)) : Math.ceil(e.crono.restante), pulsador: e.pulsador, ganador: e.pulsador.ganador >= 0 ? (partida.jugadores[e.pulsador.ganador] || {}).nombre : '', votacion: e.votacion, desempate: e.desempate, mod: e.mod,
      jugadores: partida.jugadores.map(j => ({ nombre: j.nombre, color: j.color })), cronoCorriendo: !!e.crono.corriendo, marcadorVisible: !!e.marcador.visible, apuestas: e.marcador.apuestas, comodines: e.marcador.comodines,
      acciones: partida.acciones().map(b => ({ id: b.id, label: String(b.label || b.id).replace(/[▲▼◀▶✓✗⟲↺]/g, '').trim(), off: b.activo === false || !!b.off })), escaleta: posEscaleta(), programa: infoPrograma(), clasificacion: e.clasificacion, piezas: (((partida.plantilla.escena || {}).piezas) || []).map(z => ({ id: z.id, nombre: z.nombre, visible: partida.piezaVisible(z.id) })), version: VERSION } : { episodio: null, escaleta: posEscaleta(), version: VERSION });
  }
  if (orden === 'obs') { obs.orden(partes.slice(1)).then(() => json(res, 200, { ok: true }), e => { avisoObs(e.message); json(res, 409, { error: e.message }); }); return; }
  if (orden === 'escaleta') {
    const esc = ((almacen.proyecto && almacen.proyecto.ajustes.escaleta) || []).filter(id => almacen.proyecto.episodios.some(e => e.id === id));
    if (!esc.length) return json(res, 409, { error: 'La escaleta está vacía' });
    const pos = partida ? esc.indexOf(partida.episodio.id) : -1;
    const dest = v1 === 'anterior' ? (pos <= 0 ? -1 : pos - 1) : v1 === 'primero' ? 0 : (pos < 0 ? 0 : pos + 1);
    if (dest < 0 || dest >= esc.length) return json(res, 409, { error: v1 === 'anterior' ? 'Ya estás en el primero' : 'Ya estás en el último' });
    conTransicionSalida(() => cargarPartida(esc[dest], { paso: v1 === 'anterior' ? 'anterior' : (dest === 0 && v1 === 'primero') ? 'primero' : 'siguiente' })).then(() => json(res, 200, { ok: true, episodio: esc[dest], posicion: dest + 1, total: esc.length, programa: infoPrograma() }), er => json(res, 409, { error: er.message })); return;
  }
  if (orden === 'programa' && v1 === 'ganador') {
    // Elegir a mano el ganador de un partido del cuadro (empate, o corregir): /atajo/programa/ganador/<ronda>-<partido>/<jugador | nadie>
    const c = configPrograma(); if (c.tipo !== 'eliminatorias') return json(res, 409, { error: 'El programa no es por eliminatorias' });
    const v = estadoPrograma(), [r, m] = String(v2 || '').split('-').map(Number), M = v.cuadro.rondas[r] && v.cuadro.rondas[r][m], j = partes[3] === 'nadie' ? -2 : Number(partes[3]);
    if (!M || !(j === -2 || j === M.a || j === M.b)) return json(res, 400, { error: 'Partido o jugador no válido' });
    M.g = j; delete v.empate; avanzarCuadro(v.cuadro); guardarPrograma(v); refrescarTodo(); return json(res, 200, { ok: true, programa: infoPrograma() });
  }
  if (orden === 'programa') { if (v1 === 'reiniciar') { reiniciarPrograma(); if (partida) cargarPartida(partida.episodio.id, { paso: 'primero' }); refrescarTodo(); } return json(res, 200, { ok: true, programa: infoPrograma() }); }
  if (orden === 'cargar') { const ep = almacen.proyecto && almacen.proyecto.episodios.find(x => x.id === v1 || x.nombre === v1); if (!ep) return json(res, 404, { error: 'Episodio no encontrado' }); conTransicionSalida(() => cargarPartida(ep.id)).then(() => json(res, 200, { ok: true }), er => json(res, 409, { error: er.message })); return; }
  if (!partida) return json(res, 409, { error: 'No hay episodio en directo' });
  const e = partida.estado, alt = (val, actual) => val === 'alternar' || val === undefined ? !actual : val === 'on' || val === '1' || val === 'si';
  let acc = null;
  switch (orden) {
    case 'mod': { const args = {}; for (const [k, v] of q) args[k] = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v; acc = { m: 'mod', a: v1, args }; break; }
    case 'presentar': case 'deshacer': case 'rehacer': case 'reiniciar': acc = { m: orden }; break;
    case 'escena': acc = { m: 'escena', v: v1 }; break;
    case 'diseno': acc = { m: 'diseno', v: v1 === 'alternar' ? (e.diseno === 'dividido' ? 'completo' : 'dividido') : v1 }; break;
    case 'guias': case 'ensayo': acc = { m: orden, v: alt(v1, e[orden]) }; break;
    case 'marcador': acc = { m: 'marcador', v: alt(v1, e.marcador.visible) }; break;
    case 'turno': acc = { m: 'turno', j: Number(v1) }; break;
    case 'puntos': acc = { m: 'puntos', j: Number(v1), delta: Number(v2) || 0 }; break;
    case 'crono': acc = v1 === 'visible' ? { m: 'crono', a: 'visible', v: alt(v2, e.crono.visible) } : v1 === 'alternar' ? { m: 'crono', a: e.crono.corriendo ? 'pausar' : 'iniciar' } : { m: 'crono', a: v1, segundos: Number(v2) || undefined }; break;
    case 'rotulo': acc = { m: 'rotulo', k: v1, visible: alt(v2, (e.rotulos[v1] || {}).visible !== false) }; break;
    case 'pulsador': acc = v1 === 'rearmar' ? { m: 'pulsador', a: 'rearmarSin' } : v1 === 'alternar' ? { m: 'pulsador', a: e.pulsador.armado ? 'desarmar' : 'armar' } : { m: 'pulsador', a: v1 }; break;
    case 'pulsar': acc = { m: 'pulsador', a: 'pulsar', j: Number(v1), t: Date.now() }; break;
    case 'votacion': acc = v1 === 'pregunta' ? { m: 'votacion', a: 'desdePregunta' } : v1 === 'mostrar' ? { m: 'votacion', a: 'mostrar', v: alt(v2, e.votacion.visible) } : { m: 'votacion', a: v1 }; break;
    case 'desempate': acc = { m: 'desempate', a: v1 === 'terminar' ? 'terminar' : 'iniciar' }; break;
    case 'clasificacion': acc = { m: 'clasificacion', v: alt(v1, e.clasificacion && e.clasificacion.visible), modo: v2 }; break;
    case 'pieza': acc = { m: 'pieza', id: v1, v: v2 === undefined || v2 === 'alternar' ? undefined : alt(v2) }; break;
    case 'comodin': acc = { m: 'comodin', j: Number(v1), nombre: decodeURIComponent(v2 || '') }; break;
    case 'apuesta': acc = { m: 'apuesta', j: Number(v1), v: Number(v2) }; break;
    case 'sorteo': try { comunidad.sorteo(v1 || 'sacar', { titulo: v2 ? decodeURIComponent(v2) : undefined }); return json(res, 200, { ok: true }); } catch (er) { return json(res, 409, { error: er.message }); }
    case 'apuestachat': try { comunidad.apuesta(v1, v1 === 'resolver' ? { i: Number(v2) } : v1 === 'abrir' && v2 ? { titulo: decodeURIComponent(v2) } : {}); return json(res, 200, { ok: true }); } catch (er) { return json(res, 409, { error: er.message }); }
    case 'ultimo': try { comunidad.superv(v1); return json(res, 200, { ok: true }); } catch (er) { return json(res, 409, { error: er.message }); }
    case 'meta': { const c = ajCom(); if (v1 === 'sumar') { c.meta.actual = (Number(c.meta.actual) || 0) + (Number(v2) || 1); } else c.meta.activa = alt(v1, c.meta.activa); almacen.guardarAjustes(); comunidad.pintarMeta(); return json(res, 200, { ok: true }); }
    case 'sfx': acc = { m: 'sfx', nombre: /^(synth|rec):/.test(v1 || '') ? v1 : 'synth:' + (v1 || 'ding') }; break;
    case 'rankingchat': acc = { m: 'chatRanking', v: alt(v1, e.chat && e.chat.ranking), top: topChat() }; break;
    case 'alerta': acc = { m: 'alerta', tipo: 'texto', texto: decodeURIComponent(v1 || ''), quien: decodeURIComponent(v2 || '') }; break;
    case 'transicion': {
      if (v1 === 'cancelar') { acc = { m: 'transicion', a: 'cancelar' }; break; }
      const nom = decodeURIComponent(v1 || ''), t = transicionesProyecto().find(x => x.id === nom || x.nombre === nom); if (!t) return json(res, 404, { error: 'Transición no encontrada: ' + nom });
      acc = { m: 'transicion', a: 'lanzar', id: t.id, origen: 'atajo' }; break;
    }
    case 'animar': acc = { m: 'animar', v: alt(v1, !e.sinAnimar) }; break;
    case 'seguro': acc = { m: 'seguro', v: v1 === undefined || v1 === 'alternar' ? !e.seguro : alt(v1) }; break; // 3.17 (PL-056)
    case 'resolverApuesta': acc = { m: 'resolverApuesta', j: Number(v1), ok: v2 === 'ok' || v2 === '1' || v2 === 'si' }; break;
    default: return json(res, 404, { error: 'Orden desconocida: ' + orden });
  }
  const r = partida.ejecutar(acc);
  if (r && r.rechazada) return json(res, 409, { error: r.rechazada }); // 3.17 (PL-017)
  return json(res, 200, { ok: true });
}

function aplicarAPartida(p) {
  if (partida) { // si cambia lo que se está jugando, se recarga la partida conservando el estado si es compatible
    const ep = p.episodios.find(e => e.id === partida.episodio.id), pl = ep && p.plantillas.find(x => x.id === ep.plantillaId);
    if (ep && pl && MODULOS[pl.modulo]) {
      const huellaAntes = partida.huella(), estadoAntes = partida.estado;
      partida.episodio = ep; partida.plantilla = pl; partida.reglas = reglasCon(pl.modulo, pl.reglas); partida.mod = MODULOS[pl.modulo];
      // 3.17 (PL-039): nombre y color de los concursantes al momento (los puntos y el juego siguen como estaban)
      if (partida.jugadoresDelEpisodio && Array.isArray(ep.jugadores) && ep.jugadores.length === partida.jugadores.length) partida.jugadores = ep.jugadores.map(j => Object.assign({}, j));
      if (partida.huella() !== huellaAntes) { // cambió la estructura: estado nuevo, se conservan entrada, diseño y rótulos
        partida.cancelarTimers(); partida.historial = [];
        partida.estado = partida.inicial(); partida.estado.p = estadoAntes.p; partida.estado.diseno = estadoAntes.diseno; partida.estado.rotulos = estadoAntes.rotulos;
      }
      partida.guardar();
    } else { partida.cerrar(); partida = null; }
  }
}

/* --------------------------- Contenido desde una hoja (Google Sheets / CSV) --------------------------- */
const TABLA = require('./tabla');
async function sincronizarFuente(epId, { forzar = false } = {}) {
  const p = almacen.proyecto; if (!p) throw new Error('No hay proyecto abierto');
  const ep = p.episodios.find(e => e.id === epId); if (!ep || !ep.fuente || !ep.fuente.url) throw new Error('Este episodio no tiene hoja enlazada');
  const pl = p.plantillas.find(x => x.id === ep.plantillaId), mod = pl && MODULOS[pl.modulo]; if (!mod) throw new Error('Plantilla desconocida');
  try {
    const txt = await TABLA.descargar(ep.fuente.url);
    const { items, faltanImagenes } = TABLA.aItems(TABLA.leerTabla(txt), mod.campos, p.recursos || []);
    if (!items.length) throw new Error('La hoja está vacía');
    const igual = JSON.stringify(items) === JSON.stringify(ep.contenido.items || []);
    const enJuego = partida && partida.episodio.id === ep.id && (ep.contenido.items || []).length !== items.length;
    Object.assign(ep.fuente, { ultima: Date.now(), error: '', filas: items.length, faltanImagenes, pendiente: false });
    if (enJuego && !forzar) { ep.fuente.pendiente = true; ep.fuente.error = 'Cambia el número de filas y este episodio está en directo: pulsa «Actualizar ahora» cuando quieras aplicarlo (la partida empieza de nuevo).'; }
    else if (!igual) { ep.contenido.items = items; }
    almacen.guardar(p); if (!igual && !ep.fuente.pendiente) aplicarAPartida(p);
    refrescarTodo(); difundir(JSON.stringify({ t: 'fuente', episodio: ep.id, items: ep.contenido.items, fuente: ep.fuente }), c => !esMovil(c) && c.rol !== 'demo' && !esPublico(c)); // filas completas: solo control
    return { ok: true, cambiado: !igual && !ep.fuente.pendiente, filas: items.length, faltanImagenes, pendiente: ep.fuente.pendiente };
  } catch (e) {
    ep.fuente.error = e.message; ep.fuente.ultima = Date.now(); almacen.guardar(p);
    difundir(JSON.stringify({ t: 'fuente', episodio: ep.id, fuente: ep.fuente }), c => !esMovil(c) && c.rol !== 'demo' && !esPublico(c));
    throw e;
  }
}
// Las hojas con «cada N segundos» se repasan solas
const ultimaSync = new Map();
setInterval(() => {
  const p = almacen.proyecto; if (!p) return;
  for (const ep of p.episodios) {
    const f = ep.fuente; if (!f || !f.url || !(Number(f.cada) > 0)) continue;
    const cada = Math.max(10, Number(f.cada)) * 1000; if (Date.now() - (ultimaSync.get(ep.id) || 0) < cada) continue;
    ultimaSync.set(ep.id, Date.now()); sincronizarFuente(ep.id).catch(() => { /* no es crítico: si falla, se sigue sin ello */ });
  }
}, 5000).unref();

/* --------------------------- rutas --------------------------- */
async function rutas(req, res) {
  const u = new URL(req.url, 'http://localhost'); const ruta = decodeURIComponent(u.pathname);
  try {
    // Por internet solo se abren el pulsador y la votación (y lo demás si se pone el PIN)
    if (viaTunel(req) && !autorizado(req, u) && !(ruta.startsWith('/web/') || ['/api/info', '/api/pin', '/api/qr', '/api/idioma', '/pulsador', '/votar', '/favicon.ico'].includes(ruta) || (pinActual() && ['/', '/index.html', '/control', '/presentador'].includes(ruta)))) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Por internet solo están el pulsador y la votación. Para lo demás, pon un PIN en el programa.'); }
    // páginas
    if (ruta === '/' || ruta === '/index.html') return enviarArchivo(req, res, path.join(WEB, 'app.html'));
    if (ruta === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (ruta === '/control') return enviarArchivo(req, res, path.join(WEB, 'app.html'));
    if (ruta === '/presentador') return enviarArchivo(req, res, path.join(WEB, 'presentador.html'));
    if (ruta === '/pulsador') return enviarArchivo(req, res, path.join(WEB, 'pulsador.html'));
    if (ruta === '/votar') return enviarArchivo(req, res, path.join(WEB, 'votar.html'));
    if (ruta === '/recinto') return enviarArchivo(req, res, path.join(WEB, 'recinto.html'));
    if (ruta === '/informe') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(informeHTML()); }
    if (ruta === '/api/idioma' && req.method === 'GET') return json(res, 200, { idioma: almacen.ajustes.idioma || 'es', idiomas: [['es', 'Español'], ['en', 'English']] });
    if (ruta === '/api/idioma' && req.method === 'POST') { if (!autorizado(req, u)) return json(res, 401, { error: 'Este equipo necesita el PIN para editar o controlar' }); const b = await leerJSON(req); almacen.ajustes.idioma = ['es', 'en'].includes(b.idioma) ? b.idioma : 'es'; almacen.guardarAjustes(); difundir(JSON.stringify({ t: 'idioma', idioma: almacen.ajustes.idioma })); return json(res, 200, { ok: true, idioma: almacen.ajustes.idioma }); }
    if (ruta === '/api/qr' && req.method === 'GET') { const svg = await QR.toString(String(u.searchParams.get('texto') || '').slice(0, 600), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }); res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }); return res.end(svg); }
    if (ruta.startsWith('/salida')) return enviarArchivo(req, res, path.join(WEB, 'salida.html'));
    if (ruta.startsWith('/web/')) { const f = path.join(WEB, path.normalize(ruta.slice(5)).replace(/^(\.\.[/\\])+/, '')); return enviarArchivo(req, res, f, false); }
    if (ruta.startsWith('/recursos/')) { if (!almacen.actual) { res.writeHead(404); return res.end(); } return enviarArchivo(req, res, almacen.rutaRecurso(ruta.slice(10)), true); }
    if (ruta.startsWith('/atajo/') && !autorizado(req, u)) return json(res, 401, { error: 'Falta el PIN (añade ?pin=XXXX a la dirección)' });
    if (ruta === '/twitch/vuelta') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(PAGINA_VUELTA); }
    if (ruta.startsWith('/atajo/')) return atajo(ruta.slice(7).split('/').filter(Boolean), u.searchParams, res);
    if (!ruta.startsWith('/api/')) { res.writeHead(404); return res.end('No encontrado'); }

    // API
    const M = req.method;
    if (ruta === '/api/pin' && M === 'POST') {
      if (!esLocal(req) && pinBloqueado(req)) return json(res, 429, { error: 'Demasiados intentos con un PIN incorrecto. Espera un poco y vuelve a probar.' });
      const b = await leerJSON(req), pin = pinActual();
      if (!pin || igual(String(b.pin || '').trim(), pin)) { INTENTOS_PIN.delete(ipDe(req)); res.setHeader('Set-Cookie', `estudio_pin=${pin ? fichaPin(pin) : ''}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly`); return json(res, 200, { ok: true }); }
      if (!esLocal(req)) pinFallo(req);
      return json(res, 403, { error: 'PIN incorrecto' });
    }
    if (ruta === '/api/info' && M === 'GET') return json(res, 200, { pinRequerido: !!pinActual(), autorizado: autorizado(req, u), local: esLocal(req), pin: esLocal(req) ? pinActual() : undefined, version: VERSION, producto: PRODUCTO, licencia: licencia(), puerto: PUERTO, red: enRed(), ips: enRed() ? ipsLocales() : [], datos: DATOS, proyecto: almacen.actual, directo: partida ? partida.episodio.id : null, avisoArranque: avisoArranque || undefined, soloLectura: (almacen.proyecto && almacen.proyecto.soloLectura) || undefined });
    if (!autorizado(req, u)) return json(res, 401, { error: 'Este equipo necesita el PIN para editar o controlar' });
    if (ruta === '/api/registro' && M === 'GET') { const R = leerRegistro(); return json(res, 200, { eventos: R.eventos.slice(-Number(u.searchParams.get('n') || 400)), resultados: R.resultados, total: R.eventos.length }); }
    if (ruta === '/api/registro' && M === 'DELETE') { if (!esLocal(req)) return json(res, 403, { error: 'Solo desde el ordenador del programa' }); const R = leerRegistro(); R.eventos = []; R.resultados = {}; guardarRegistro(); return json(res, 200, { ok: true }); }
    if (ruta === '/api/exportar/resultados.csv' || ruta === '/api/exportar/registro.csv') {
      const R = leerRegistro(); let filas;
      if (ruta.endsWith('resultados.csv')) { filas = [['Concurso', 'Puesto', 'Jugador', 'Puntos', 'Hora']]; Object.values(R.resultados).sort((a, b) => a.t - b.t).forEach(r => r.jugadores.slice().sort((a, b) => b.puntos - a.puntos).forEach((j, k) => filas.push([r.episodio, k + 1, j.nombre, j.puntos, horaLocal(r.t)]))); const pr = infoPrograma(); if (pr) pr.jugadores.slice().sort((a, b) => b.puntos - a.puntos).forEach((j, k) => filas.push(['PROGRAMA', k + 1, j.nombre, j.puntos, ''])); }
      else { filas = [['Hora', 'Concurso', 'Evento', 'Jugador', 'Puntos', 'Ensayo']]; R.eventos.forEach(x => filas.push([horaLocal(x.t), x.episodio, x.que, x.jugador, x.delta, x.ensayo ? 'sí' : ''])); }
      const nombre = String((almacen.proyecto || {}).nombre || 'platolive').replace(/[^\w\- ]+/g, '').trim() || 'platolive';
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nombre} - ${ruta.endsWith('resultados.csv') ? 'resultados' : 'registro'}.csv"`, 'Cache-Control': 'no-store' }); return res.end(csv(filas));
    }
    if (ruta === '/api/red' && M === 'POST') {
      if (!esLocal(req)) return json(res, 403, { error: 'La red local solo se cambia en el ordenador del programa' });
      const b = await leerJSON(req); json(res, 200, { ok: true, red: !!b.red });
      return setTimeout(() => cambiarRed(!!b.red, e => { if (e) console.error('  No se ha podido abrir a la red:', e.message); refrescarTodo(); }), 150);
    }
    if (ruta === '/api/ajustes/pin' && M === 'POST') { if (!esLocal(req)) return json(res, 403, { error: 'El PIN solo se puede cambiar en el ordenador del programa' }); const b = await leerJSON(req); almacen.ajustes.pin = String(b.pin || '').trim().slice(0, 20); almacen.guardarAjustes(); return json(res, 200, { ok: true }); }
    if (ruta === '/api/pulsadores/enlaces' && M === 'GET') {
      const base = u.searchParams.get('base') || `http://localhost:${PUERTO}`, js = partida ? partida.jugadores : [];
      return json(res, 200, { enlaces: js.map((jg, j) => ({ j, nombre: jg.nombre, url: `${base}/pulsador?j=${j}&k=${clavePulsador(j)}` })) });
    }
    if (ruta === '/api/modulos') return json(res, 200, { modulos: definiciones(), sonidosComunes: SONIDOS_COMUNES });
    if (ruta === '/api/proyectos' && M === 'GET') return json(res, 200, { proyectos: almacen.lista(), actual: almacen.actual });
    if (ruta === '/api/proyectos' && M === 'POST') { const b = await leerJSON(req); const id = b.ejemplos ? crearProyectoEjemplo(b.nombre) : almacen.crear(b.nombre); almacen.abrir(id); if (partida) { partida.cerrar(); partida = null; } refrescarTodo(); return json(res, 200, { id }); }
    if (ruta === '/api/proyectos/abrir' && M === 'POST') { const b = await leerJSON(req); if (!almacen.lista().some(x => x.id === b.id)) return json(res, 404, { error: 'No existe ese proyecto' }); avisoArranque = ''; abrirConRecuperacion(b.id); if (partida) { partida.cerrar(); partida = null; } const d = almacen.proyecto.ajustes.directo; if (d && almacen.proyecto.episodios.some(e => e.id === d)) try { cargarPartida(d, { entrada: false }); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } refrescarTodo(); return json(res, 200, { ok: true }); }
    if (ruta === '/api/proyectos/importar' && M === 'POST') { const b = await leerCuerpo(req); const id = almacen.importarProyecto(b.toString('utf8')); return json(res, 200, { id }); }
    if (ruta.startsWith('/api/proyectos/') && M === 'DELETE') {
      const id = ruta.split('/').pop(); if (!almacen.lista().some(x => x.id === id)) return json(res, 404, { error: 'No existe' });
      if (id === almacen.actual && partida) { partida.cerrar(); partida = null; }
      almacen.borrarProyecto(id);
      if (!almacen.actual) { const l = almacen.sanos(); if (l.length) almacen.abrir(l[0].id); else almacen.abrir(crearProyectoEjemplo('Proyecto de ejemplo')); }
      refrescarTodo(); return json(res, 200, { ok: true, actual: almacen.actual });
    }
    if (!almacen.proyecto) return json(res, 409, { error: 'No hay ningún proyecto abierto' });

    if (ruta === '/api/proyecto' && M === 'GET') return json(res, 200, almacen.proyecto);
    if (ruta === '/api/proyecto' && M === 'PUT') {
      const p = await leerJSON(req); if (p.id !== almacen.actual) return json(res, 400, { error: 'El proyecto no coincide' });
      if (!p || !Array.isArray(p.plantillas) || !Array.isArray(p.episodios) || !p.tema) return json(res, 400, { error: 'Proyecto no válido' });
      // 3.17 (PL-010): bloqueo optimista. Quien guarda dice de qué revisión parte; si otro guardó entretanto, 409 y no se
      // pisa nada. Sin «revision» (scripts, versiones anteriores de la app) se guarda como siempre.
      const revActual = Number(almacen.proyecto.revision) || 0;
      if (p.revision !== undefined && Number(p.revision) !== revActual && !p.forzar) return json(res, 409, { error: 'Otra persona ha guardado cambios en el proyecto mientras editabas', conflicto: true, revision: revActual });
      delete p.forzar; p.revision = revActual + 1;
      if (almacen.proyecto.soloLectura) return json(res, 409, { error: almacen.proyecto.soloLectura, soloLectura: true }); // 3.17 (PL-052)
      p.recursos = almacen.proyecto.recursos; // los recursos solo se cambian por su API
      { const vistos = new Set(); p.transiciones = (Array.isArray(p.transiciones) ? p.transiciones : []).slice(0, 200).map(TRE.normalizar).filter(t => t && !vistos.has(t.id) && vistos.add(t.id)); }
      p.ajustes = Object.assign({}, p.ajustes, { directo: almacen.proyecto.ajustes.directo }); // el episodio en directo lo decide el servidor
      almacen.guardar(p);
      aplicarAPartida(p);
      refrescarTodo();
      return json(res, 200, { ok: true, cambiado: p.cambiado, revision: p.revision });
    }
    if (ruta === '/api/recursos' && M === 'POST') { // 3.17 (PL-004): directo a disco, sin cargarlo en memoria ni parar el directo
      const nombre = u.searchParams.get('nombre') || 'archivo'; if (!almacen.tipoAdmitido(nombre)) { req.resume(); return json(res, 400, { error: 'Formato no admitido: ' + path.extname(nombre) }); }
      const tmp = almacen.rutaRecurso('.subida-' + crypto.randomBytes(6).toString('hex'));
      try { await recibirArchivo(req, tmp, 4 * 1024 ** 3); } catch (e) { try { fs.unlinkSync(tmp); } catch (x) { /* no llegó a crearse */ } return json(res, e.code === 'DEMASIADO' ? 413 : 400, { error: e.code === 'DEMASIADO' ? 'Archivo demasiado grande (máximo 4 GB)' : 'La subida se ha cortado: ' + errores.deDisco(e) }); }
      const r = almacen.añadirRecursoDesdeArchivo(nombre, tmp); refrescarTodo(); return json(res, 200, r); }
    if (ruta.startsWith('/api/recursos/') && M === 'DELETE') { const id = ruta.split('/').pop(); const usos = almacen.usosRecurso(id); if (usos.length && u.searchParams.get('forzar') !== '1') return json(res, 409, { error: 'en uso', usos }); almacen.borrarRecurso(id); refrescarTodo(); return json(res, 200, { ok: true }); }
    if (ruta.startsWith('/api/recursos/') && M === 'PATCH') { const id = ruta.split('/').pop(); const b = await leerJSON(req); const r = almacen.proyecto.recursos.find(x => x.id === id); if (!r) return json(res, 404, { error: 'no existe' }); if (b.nombre) r.nombre = String(b.nombre); if (Array.isArray(b.etiquetas)) r.etiquetas = b.etiquetas; almacen.guardar(almacen.proyecto); return json(res, 200, r); }
    if (ruta === '/api/recursos/usos' && M === 'GET') { const o = {}; almacen.proyecto.recursos.forEach(r => o[r.id] = almacen.usosRecurso(r.id)); return json(res, 200, o); }
    if (ruta === '/api/importar/antes-o-despues' && M === 'POST') { const b = await leerCuerpo(req, 300 * 1024 * 1024); almacen.crearCopia('antes-de-importar'); const r = importarAntesODespues(b.toString('utf8')); refrescarTodo(); return json(res, 200, r); }
    if (ruta === '/api/copias' && M === 'GET') return json(res, 200, { copias: almacen.copias() });
    if (ruta === '/api/copias' && M === 'POST') { const f = almacen.crearCopia('manual'); return json(res, 200, { archivo: f }); }
    if (ruta === '/api/copias/restaurar' && M === 'POST') {
      const b = await leerJSON(req); if (partida) { partida.cerrar(); partida = null; }
      almacen.restaurarCopia(b.archivo); refrescarTodo(); return json(res, 200, { ok: true });
    }
    if (ruta === '/api/proyecto/exportar' && M === 'GET') {
      const nombre = (almacen.proyecto.nombre || 'proyecto').replace(/[^\p{L}\p{N} _.-]+/gu, '').trim() || 'proyecto';
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="proyecto.estudio"; filename*=UTF-8''${encodeURIComponent(nombre + ' ' + new Date().toISOString().slice(0, 10))}.estudio`, 'Cache-Control': 'no-store' });
      almacen.exportarProyecto(t => res.write(t)); return res.end();
    }
    if (ruta === '/api/exportar' && M === 'GET') {
      const d = exportarPlantilla(u.searchParams.get('plantilla'), u.searchParams.get('episodios') === '1', u.searchParams.get('tema') === '1');
      const nombre = (d.plantilla.nombre || 'plantilla').replace(/[^\p{L}\p{N} _.-]+/gu, '').trim() || 'plantilla';
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="plantilla.concurso"; filename*=UTF-8''${encodeURIComponent(nombre)}.concurso`, 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(d));
    }
    if (ruta === '/api/importar/concurso' && M === 'POST') { const b = await leerCuerpo(req); almacen.crearCopia('antes-de-importar'); const r = importarPaquete(b.toString('utf8'), u.searchParams.get('tema') === '1'); refrescarTodo(); return json(res, 200, r); }
    if (ruta === '/api/directo/cargar' && M === 'POST') { const b = await leerJSON(req); if (!almacen.proyecto.episodios.some(e => e.id === b.episodio)) return json(res, 404, { error: 'Episodio no encontrado' }); const r = await conTransicionSalida(() => cargarPartida(b.episodio)); return json(res, 200, { ok: true, recuperada: !!(r && r.recuperada), saltada: !r }); }
    if (ruta === '/api/directo/accion' && M === 'POST') { const b = await leerJSON(req); if (!partida) return json(res, 409, { error: 'No hay episodio en directo' }); { const r = partida.ejecutar(b); if (r && r.rechazada) return json(res, 409, { error: r.rechazada }); } return json(res, 200, { ok: true, estado: partida.estado }); }
    // 3.17 (PL-060): fuente de datos plana para los títulos de vMix (Data Sources) y otros programas: una fila por
    // jugador más el estado general, en JSON o XML. De solo lectura y con el mismo PIN que los atajos desde la red.
    if ((ruta === '/api/datos.json' || ruta === '/api/datos.xml') && M === 'GET') {
      if (!autorizado(req, u)) return json(res, 401, { error: 'Falta el PIN (añade ?pin=XXXX a la dirección)' });
      const d = datosPlanos();
      if (ruta.endsWith('.json')) return json(res, 200, d);
      const x = v => String(v == null ? '' : v).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
      const fila = (tag, o) => `<${tag}>${Object.entries(o).map(([k, v]) => `<${k}>${x(v)}</${k}>`).join('')}</${tag}>`;
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<platolive>${fila('general', d.general)}<jugadores>${d.jugadores.map(j => fila('jugador', j)).join('')}</jugadores></platolive>`);
    }
    if (ruta === '/api/pulsadores/renovar' && M === 'POST') { // 3.17 (PL-012): los QR repartidos dejan de valer
      if (!autorizado(req, u)) return json(res, 401, { error: 'Este equipo necesita el PIN para editar o controlar' });
      const id = almacen.proyecto.id; almacen.ajustes.enlaces = Object.assign({}, almacen.ajustes.enlaces, { [id]: genEnlaces() + 1 }); almacen.guardarAjustes();
      let n = 0; for (const c of clientes) if (c.rol === 'pulsador' && !c.autorizado && c.readyState === 1) { n++; try { c.send(JSON.stringify({ t: 'aviso', nivel: 'error', texto: 'Este enlace de pulsador ya no vale. Pide uno nuevo a realización.' })); c.close(4002, 'renovado'); } catch (e) { /* ya se cerraba */ } }
      return json(res, 200, { ok: true, desconectados: n });
    }
    if (ruta === '/api/directo/estado' && M === 'GET') return json(res, 200, { estado: partida ? partida.estado : null, acciones: partida ? partida.acciones() : [] });
    if (ruta === '/api/fuente/sincronizar' && M === 'POST') { const b = await leerJSON(req); try { return json(res, 200, await sincronizarFuente(b.episodio, { forzar: !!b.forzar })); } catch (e) { return json(res, 400, { error: e.message }); } }
    if (ruta === '/api/galeria' && M === 'GET') return json(res, 200, { plantillas: listaGaleria(), carpeta: dirGaleriaPropia() });
    if (ruta === '/api/galeria/recurso' && M === 'GET') { try { const d = leerPaqueteGaleria(u.searchParams.get('a')), r = (d.recursos || []).find(x => x.id === u.searchParams.get('id')); if (!r) throw new Error('no'); const ext = (r.nombre.split('.').pop() || '').toLowerCase(); res.writeHead(200, { 'Content-Type': { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm' }[ext] || 'application/octet-stream', 'Cache-Control': 'max-age=3600' }); return res.end(Buffer.from(r.datos, 'base64')); } catch (e) { return json(res, 404, { error: 'Recurso de la galería no encontrado' }); } /* 3.17 (PL-059) */ }
    if (ruta === '/api/galeria/usar' && M === 'POST') { const b = await leerJSON(req); try { const d = leerPaqueteGaleria(b.archivo); const r = importarPaquete(JSON.stringify(d), !!b.tema); refrescarTodo(); return json(res, 200, r); } catch (e) { return json(res, 400, { error: e.message }); } }
    if (ruta === '/api/galeria/guardar' && M === 'POST') {
      const b = await leerJSON(req), paq = exportarPlantilla(b.plantilla, b.episodios !== false, b.tema !== false); paq.descripcion = String(b.descripcion || '').slice(0, 300);
      fs.mkdirSync(dirGaleriaPropia(), { recursive: true }); const nom = (paq.plantilla.nombre || 'plantilla').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'plantilla';
      let f = nom + '.concurso', i = 2; while (fs.existsSync(path.join(dirGaleriaPropia(), f))) f = `${nom} (${i++}).concurso`;
      fs.writeFileSync(path.join(dirGaleriaPropia(), f), JSON.stringify(paq)); return json(res, 200, { ok: true, archivo: 'propia/' + f });
    }
    if (ruta === '/api/galeria/borrar' && M === 'POST') { const b = await leerJSON(req); if (!String(b.archivo || '').startsWith('propia/')) return json(res, 400, { error: 'Solo se pueden borrar las tuyas' }); const f = path.join(dirGaleriaPropia(), path.basename(b.archivo)); if (fs.existsSync(f)) { fs.mkdirSync(path.join(DATOS, '_papelera'), { recursive: true }); fs.renameSync(f, path.join(DATOS, '_papelera', Date.now() + '-' + path.basename(f))); } return json(res, 200, { ok: true }); }
    if (ruta === '/api/licencia' && M === 'GET') return json(res, 200, licencia());
    if (ruta === '/api/licencia' && M === 'POST') {
      const b = await leerJSON(req), clave = String(b.clave || '').trim();
      if (clave) { try { LIC.leerClave(clave); } catch (e) { return json(res, 400, { error: e.message }); } }
      almacen.ajustes.licencia = clave; almacen.guardarAjustes(); refrescarTodo(); return json(res, 200, licencia());
    }
    if (ruta === '/api/chat' && M === 'GET') return json(res, 200, Object.assign(chat.info(), { ajustes: Object.assign({}, ajChat(), { ytClave: ajChat().ytClave ? '••••' + ajChat().ytClave.slice(-4) : '' }) }));
    if (ruta === '/api/chat' && M === 'POST') {
      const b = await leerJSON(req), c = ajChat();
      ['votos', 'pantalla'].forEach(k => { if (b[k] !== undefined) c[k] = !!b[k]; });
      if (b.ytClave !== undefined && !String(b.ytClave).startsWith('••••')) c.ytClave = String(b.ytClave).trim();
      try {
        if (b.accion === 'twitch') { c.canal = String(b.canal || ''); chat.twitch(c.canal); }
        if (b.accion === 'youtube') { if (!esPro('chat')) return sinPro(res, 'El chat en directo'); c.video = String(b.video || ''); await chat.youtube(c.video, c.ytClave); }
        if (b.accion === 'kick') { c.kick = String(b.canal || ''); c.kickSala = String(b.sala || ''); await chat.kick(c.kick, c.kickSala); }
        if (b.accion === 'pararKick') chat.pararKick();
        if (b.accion === 'pararTwitch') chat.pararTwitch(); if (b.accion === 'pararYoutube') chat.pararYoutube();
        if (b.accion === 'prueba') chat.simular({ plataforma: 'prueba', usuario: 'p' + Math.random().toString(36).slice(2, 7), nombre: String(b.nombre || 'Prueba'), texto: String(b.texto || '') });
      } catch (e) { almacen.guardarAjustes(); return json(res, 400, { error: e.message }); }
      if (b.accion === 'prueba') return json(res, 200, chat.info()); // un mensaje de prueba no cambia nada: no se redibujan las salidas (se perdería el cartel del acierto)
      almacen.guardarAjustes(); refrescarTodo(); return json(res, 200, chat.info());
    }
    if (ruta === '/api/chatjuego' && M === 'GET') return json(res, 200, { ajustes: ajJuego(), top: CJ.topRanking(rankingChat(), 50), total: Object.keys(rankingChat()).length, modulos: CJ.MODULOS_CHAT });
    if (ruta === '/api/chat/sugerencias' && M === 'GET') return json(res, 200, { lista: sugerencias });
    if (ruta === '/api/chat/sugerencia' && M === 'POST') { if (!autorizado(req, u)) return json(res, 401, { error: 'Este equipo necesita el PIN para editar o controlar' }); const b = await leerJSON(req); const r = decidirSugerencia(String(b.id || ''), b.accion === 'confirmar'); return json(res, r.error ? 409 : 200, Object.assign(r, { lista: sugerencias })); }
    if (ruta === '/api/chatjuego' && M === 'POST') {
      const b = await leerJSON(req), J = ajJuego();
      if (b.adivina !== undefined) J.adivina = !!b.adivina; if (b.tolerante !== undefined) J.tolerante = !!b.tolerante; if (b.puntos !== undefined) J.puntos = Math.max(0, Math.min(1000, Number(b.puntos) || 0));
      if (b.accion === 'reiniciarRanking') { almacen.ajustes.rankingChat = {}; if (partida) partida.ejecutar({ m: 'chatRanking', top: [] }, { interna: true }); }
      if (b.accion === 'ranking' && partida) partida.ejecutar({ m: 'chatRanking', v: b.v, top: topChat() });
      almacen.guardarAjustes(); return json(res, 200, { ajustes: J, top: CJ.topRanking(rankingChat(), 50), total: Object.keys(rankingChat()).length });
    }
    if (ruta === '/api/chatjuego/ranking.csv' && M === 'GET') {
      const filas = [['Puesto', 'Nombre', 'Plataforma', 'Puntos', 'Aciertos']].concat(CJ.topRanking(rankingChat(), 100000).map((x, i) => [i + 1, x.n, x.k.split(':')[0], x.p, x.a]));
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ranking-chat.csv"' });
      return res.end('\ufeff' + filas.map(f => f.map(v => /[",;\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(';')).join('\r\n'));
    }
    if (ruta === '/api/mezcladores' && M === 'GET') return json(res, 200, MZ.estados());
    if (ruta === '/api/mezcladores/medir' && M === 'POST') { await MZ.medirTodo(); return json(res, 200, MZ.estados()); }
    // Editor de transiciones: «Probar en mezclador» manda una orden suelta (en ensayo no)
    if (ruta === '/api/mezcladores/probar' && M === 'POST') {
      const b = await leerJSON(req); if (partida && partida.estado.ensayo) return json(res, 409, { error: 'En ensayo no se manda nada al mezclador' });
      try { await MZ.enviar(b.plataforma === 'obs' ? 'obs' : 'vmix', String(b.funcion || ''), String(b.input || ''), String(b.valor || '')); return json(res, 200, { ok: true }); } catch (e) { return json(res, 502, { error: e.message }); }
    }
    if (ruta === '/api/obs' && M === 'GET') return json(res, 200, infoObs());
    if (ruta === '/api/obs' && M === 'POST') {
      const b = await leerJSON(req), a = ajObs();
      if ((b.clave !== undefined || b.host !== undefined) && !esLocal(req)) return json(res, 403, { error: 'La conexión con OBS solo se cambia en el ordenador del programa' });
      if (b.host !== undefined) a.host = String(b.host).trim().slice(0, 100) || '127.0.0.1';
      if (b.puerto !== undefined) a.puerto = Math.max(1, Math.min(65535, Number(b.puerto) || 4455));
      if (b.clave !== undefined && b.clave !== null) a.clave = String(b.clave).slice(0, 200);
      if (Array.isArray(b.automatizaciones)) a.automatizaciones = b.automatizaciones.slice(0, 60).map(r => ({ evento: String(r.evento || '').slice(0, 40), hacer: String(r.hacer || '').slice(0, 160), retardo: Math.max(0, Math.min(60000, Number(r.retardo) || 0)) })).filter(r => r.evento && r.hacer);
      try {
        if (b.accion === 'conectar') { a.auto = true; obs.conectar(); await new Promise(r => setTimeout(r, 900)); }
        if (b.accion === 'desconectar') { a.auto = false; obs.desconectar(); }
        if (b.accion === 'orden') await obs.orden(String(b.orden || '').replace(/^\/?(atajo\/)?obs\//, '').split('/'));
        if (b.accion === 'refrescar') await obs.refrescar();
        if (b.accion === 'encajar') { const r = await obs.encajar(String(b.escena || ''), (Array.isArray(b.items) ? b.items : []).slice(0, 16).map(x => ({ fuente: String(x.fuente || ''), x: Number(x.x) || 0, y: Number(x.y) || 0, w: Number(x.w) || 480, h: Number(x.h) || 270 })).filter(x => x.fuente), 'PlatóLive · Grafismo (transparente)'); return json(res, 200, Object.assign(infoObs(), r)); }
        if (b.accion === 'anadir') {
          const base = 'http://localhost:' + PUERTO, quiere = Array.isArray(b.salidas) ? b.salidas : ['capa'];
          const NOMBRES = { capa: ['PlatóLive · Grafismo (transparente)', '/salida/capa'], principal: ['PlatóLive · Concurso completo', '/salida/principal'] };
          const hechas = await obs.anadirSalidas(String(b.escena || ''), quiere.filter(k => NOMBRES[k]).map(k => ({ nombre: NOMBRES[k][0], url: base + NOMBRES[k][1] })));
          almacen.guardarAjustes(); return json(res, 200, Object.assign(infoObs(), { hechas }));
        }
      } catch (e) { almacen.guardarAjustes(); return json(res, 400, { error: e.message }); }
      almacen.guardarAjustes(); return json(res, 200, infoObs());
    }
    if (ruta === '/api/comunidad' && M === 'GET') return json(res, 200, Object.assign(comunidad.info(), { ajustes: ajCom() }));
    if (ruta === '/api/comunidad/monedas.csv' && M === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="monedas-chat.csv"' });
      return res.end('\ufeff' + comunidad.csv().map(f => f.map(v => /[",;\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(';')).join('\r\n'));
    }
    if (ruta === '/api/comunidad' && M === 'POST') {
      const b = await leerJSON(req), c = ajCom();
      try {
        if (b.ajustes && typeof b.ajustes === 'object') {
          const a = b.ajustes, txt = (v, n) => String(v == null ? '' : v).slice(0, n), nume = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
          if (a.prefijo !== undefined) c.prefijo = txt(a.prefijo, 3).trim() || '!'; if (a.moneda !== undefined) c.moneda = txt(a.moneda, 20).trim() || 'monedas';
          if (a.responder !== undefined) c.responder = !!a.responder;
          ['porMensaje', 'cadaSeg', 'porVoto', 'porAcierto', 'porSub', 'porBit', 'porSeguir', 'inicial'].forEach(k => { if (a[k] !== undefined) c[k] = nume(a[k], 100000); });
          const cmdOk = x => normalizar(String(x || '')).replace(/[^a-z0-9ñ]/g, '').slice(0, 24);
          if (Array.isArray(a.comandos)) c.comandos = a.comandos.slice(0, 40).map(x => ({ cmd: cmdOk(x.cmd), texto: txt(x.texto, 400) })).filter(x => x.cmd && x.texto);
          if (Array.isArray(a.tienda)) c.tienda = a.tienda.slice(0, 30).map(x => ({ cmd: cmdOk(x.cmd), nombre: txt(x.nombre, 50), coste: nume(x.coste, 1e7), hacer: txt(x.hacer, 120), espera: nume(x.espera, 3600) })).filter(x => x.cmd);
          if (Array.isArray(a.programados)) c.programados = a.programados.slice(0, 10).map(x => ({ texto: txt(x.texto, 400), minutos: Math.max(2, Math.min(240, Number(x.minutos) || 15)) })).filter(x => x.texto);
          if (a.meta) { const M2 = a.meta; c.meta = Object.assign(c.meta, { activa: !!M2.activa, tipo: ['subs', 'bits', 'seguidores', 'raids', 'manual'].includes(M2.tipo) ? M2.tipo : 'subs', titulo: txt(M2.titulo, 60), objetivo: Math.max(1, nume(M2.objetivo, 1e7)), actual: nume(M2.actual, 1e7) }); }
          almacen.guardarAjustes(); comunidad.pintarMeta();
        }
        if (b.accion === 'sorteo') comunidad.sorteo(b.a, b);
        if (b.accion === 'apuesta') comunidad.apuesta(b.a, b);
        if (b.accion === 'superv') comunidad.superv(b.a);
        if (b.accion === 'dar') { const k = String(b.k || ''); if (!k) throw new Error('Falta la persona'); comunidad.sumar(k, null, Math.round(Number(b.n) || 0)); }
        if (b.accion === 'reiniciarMonedas') comunidad.reiniciar();
      } catch (e) { return json(res, 400, { error: e.message }); }
      return json(res, 200, Object.assign(comunidad.info(), { ajustes: ajCom() }));
    }
    if (ruta === '/api/twitch' && M === 'GET') return json(res, 200, Object.assign(infoTwitch(), { scopes: twitch.SCOPES, vuelta: 'http://localhost:' + PUERTO + '/twitch/vuelta' }));
    if (ruta === '/api/twitch' && M === 'POST') {
      if (!esLocal(req)) return json(res, 403, { error: 'La cuenta de Twitch solo se conecta en el ordenador del programa' });
      const b = await leerJSON(req), A = ajTw();
      if (b.clientId !== undefined) A.clientId = String(b.clientId).trim().slice(0, 64);
      ['encuestas', 'avisos'].forEach(k => { if (b[k] !== undefined) A[k] = !!b[k]; });
      if (Array.isArray(b.reglas)) A.reglas = b.reglas.slice(0, 30).map(r => ({ cuando: String(r.cuando || ''), nombre: String(r.nombre || '').slice(0, 60), min: Number(r.min) || 0, hacer: String(r.hacer || '').slice(0, 120) })).filter(r => ['recompensa', 'bits', 'sub', 'regalo', 'raid'].includes(r.cuando));
      almacen.guardarAjustes();
      try {
        if (b.accion === 'conectar') { if (!esPro('twitch')) return sinPro(res, 'La conexión con la cuenta de Twitch'); if (!A.clientId) throw new Error('Escribe primero el Client ID de tu aplicación de Twitch'); return json(res, 200, { url: twitch.urlConectar(A.clientId, 'http://localhost:' + PUERTO + '/twitch/vuelta') }); }
        if (b.accion === 'token') { if (!esPro('twitch')) return sinPro(res, 'La conexión con la cuenta de Twitch'); await twitch.guardarToken(String(b.token || '')); }
        if (b.accion === 'desconectar') twitch.desconectar(true);
        if (b.accion === 'prediccion') { if (!esPro('twitch')) return sinPro(res, 'Las predicciones de Twitch'); await prediccion(b); }
        if (b.accion === 'probarAviso' && partida) alTwitch({ tipo: b.tipo || 'bits', quien: 'Prueba', cantidad: 100, recompensa: b.recompensa || 'Recompensa de prueba', texto: '' });
      } catch (e) { return json(res, 400, { error: e.message }); }
      difundir(JSON.stringify({ t: 'twitchEstado', twitch: infoTwitch() }), c => c.rol === 'control');
      return json(res, 200, infoTwitch());
    }
    if (ruta === '/api/ia' && M === 'GET') { const a = almacen.ajustes.ia || {}; return json(res, 200, { proveedor: a.proveedor || 'anthropic', modelo: a.modelo || '', clave: a.clave ? '••••' + a.clave.slice(-4) : '', proveedores: Object.fromEntries(Object.entries(IA.PROVEEDORES).map(([k, v]) => [k, { nombre: v.nombre, modelo: v.modelo }])) }); }
    if (ruta === '/api/ia' && M === 'POST') {
      if (!esLocal(req)) return json(res, 403, { error: 'La clave de IA solo se cambia en el ordenador del programa' });
      const b = await leerJSON(req), a = almacen.ajustes.ia = Object.assign({}, almacen.ajustes.ia);
      if (b.proveedor && IA.PROVEEDORES[b.proveedor]) a.proveedor = b.proveedor; if (b.modelo !== undefined) a.modelo = String(b.modelo).trim();
      if (b.clave !== undefined && !String(b.clave).startsWith('••••')) a.clave = String(b.clave).trim();
      almacen.guardarAjustes(); return json(res, 200, { ok: true });
    }
    if (ruta === '/api/ia/generar' && M === 'POST') {
      if (!esPro('ia')) return sinPro(res, 'El generador con IA');
      const b = await leerJSON(req), def = definiciones()[b.modulo]; if (!def) return json(res, 400, { error: 'Tipo de concurso desconocido' });
      try { const items = await IA.generar(def, b, almacen.ajustes.ia || {}); return json(res, 200, { items }); } catch (e) { return json(res, 400, { error: e.message }); }
    }
    if (ruta === '/api/tunel' && M === 'GET') return json(res, 200, Object.assign(tunelCtl.info(), { pin: !!pinActual() }));
    if (ruta === '/api/tunel' && M === 'POST') {
      if (!esLocal(req)) return json(res, 403, { error: 'El enlace por internet solo se enciende desde el ordenador del programa' });
      const b = await leerJSON(req); if (b.encender) await tunelCtl.encender({ descargarSiFalta: !!b.descargar }); else tunelCtl.apagar();
      return json(res, 200, Object.assign(tunelCtl.info(), { pin: !!pinActual() }));
    }
    if (ruta === '/api/vmix/simulador' && M === 'GET') return json(res, 200, simulador.estado());
    if (ruta === '/api/vmix/simulador' && M === 'POST') {
      // Encender: arranca el simulador y apunta el proyecto a él (guardando la conexión real para volver)
      const b = await leerJSON(req), aj = almacen.proyecto.ajustes;
      if (b.encender) { const pto = await simulador.iniciar(Number(b.puerto) || 8089); if (!(aj.vmix.ip === '127.0.0.1' && Number(aj.vmix.puerto) === pto)) aj.vmixReal = Object.assign({}, aj.vmix); aj.vmix = { ip: '127.0.0.1', puerto: pto }; }
      else { simulador.detener(); if (aj.vmixReal) { aj.vmix = aj.vmixReal; delete aj.vmixReal; } }
      almacen.guardar(almacen.proyecto); refrescarTodo(); return json(res, 200, simulador.estado());
    }
    if (ruta === '/api/vmix/estado') { const { ip, puerto } = almacen.proyecto.ajustes.vmix; try { const e = await vmix.estado(ip, puerto); return json(res, 200, Object.assign({ ok: true }, e)); } catch (e) { return json(res, 200, { ok: false, error: e.message }); } }
    if (ruta === '/api/vmix/funcion' && M === 'POST') { const b = await leerJSON(req); const { ip, puerto } = almacen.proyecto.ajustes.vmix; try { await vmix.funcion(ip, puerto, b.funcion, { Input: b.input, Value: b.valor }); return json(res, 200, { ok: true }); } catch (e) { return json(res, 200, { ok: false, error: e.message }); } }
    return json(res, 404, { error: 'Ruta desconocida' });
  } catch (e) {
    if (e instanceof SyntaxError) return json(res, 400, { error: 'Datos no válidos' });
    console.error(e);
    // 3.17 (PL-006, PL-057): nunca el detalle interno (rutas, tipos de JavaScript); los errores de disco, en claro
    if (e && e.code && /^E[A-Z]+$/.test(e.code)) return json(res, 500, { error: errores.deDisco(e) });
    if (e instanceof TypeError || e instanceof RangeError || e instanceof ReferenceError) return json(res, 500, { error: 'Error interno (el detalle está en registro.log)' });
    return json(res, 500, { error: String((e && e.message) || e) });
  }
}

/** 3.17 (PL-054): archivos del concurso que faltan en el disco. Se miran al cargarlo y cuando una salida no puede
 *  cargar una imagen; el Directo lo enseña (aviso y, en el `completo` del control, la lista). */
const faltan = new Map(); // archivo → nombre
function notarFalta(src) {
  const p = almacen.proyecto, archivo = decodeURIComponent(src.replace(/^\/recursos\//, '').split(/[?#]/)[0]); if (!p || !archivo || faltan.has(archivo)) return;
  const r = p.recursos.find(x => x.archivo === archivo); if (!r || fs.existsSync(almacen.rutaRecurso(r.archivo))) return;
  faltan.set(archivo, r.nombre); avisarControl(`Falta en el disco «${r.nombre}»: en la salida se ve un hueco neutro. Vuelve a subirlo en Recursos.`, 'error'); refrescarControl();
}
const refrescarControl = () => difundir(mensajeCompleto(false), c => c.rol === 'control');
/** 3.17 (PL-054): recursos que usa un concurso (contenido, plantilla) y ya no están en el disco. */
function recursosQueFaltan(ep, pl) {
  const p = almacen.proyecto; if (!p) return [];
  const ids = new Set(), ver = o => { if (typeof o === 'string') ids.add(o); else if (o && typeof o === 'object') Object.values(o).forEach(ver); };
  ver(ep.contenido); ver(pl && pl.escena);
  return p.recursos.filter(r => ids.has(r.id) && !fs.existsSync(almacen.rutaRecurso(r.archivo))).map(r => r.nombre);
}
/** 3.17 (PL-060): lo que se ve en directo, en filas planas (sin contenido oculto: solo marcador, crono y escena). */
function datosPlanos() {
  const P = partida, e = P && P.estado, c = e && e.crono, rest = c ? (c.corriendo ? Math.max(0, (c.finEn - Date.now()) / 1000) : c.restante) : 0;
  const mmss = t => { t = Math.ceil(t || 0); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const pts = e ? e.marcador.puntos : [], orden = pts.map((p, i) => i).sort((a, b) => pts[b] - pts[a]);
  return {
    general: { programa: (almacen.proyecto || {}).nombre || '', episodio: P ? P.episodio.nombre : '', concurso: P ? P.plantilla.modulo : '', escena: e ? e.escena : '', turno: e && e.marcador.turno >= 0 ? (P.jugadores[e.marcador.turno] || {}).nombre || '' : '', crono: mmss(rest), cronoSegundos: Math.ceil(rest), cronoCorriendo: !!(c && c.corriendo), actualizado: new Date().toISOString() },
    jugadores: P ? P.jugadores.map((j, i) => ({ n: i + 1, nombre: j.nombre || '', color: j.color || '', puntos: pts[i], posicion: 1 + pts.filter(p => p > pts[i]).length, turno: e.marcador.turno === i, lider: orden[0] === i && pts[i] > 0 })) : []
  };
}
const dondeVmix = () => { const v = ((almacen.proyecto || {}).ajustes || {}).vmix || {}; return v.ip ? `${v.ip}:${v.puerto || 8088}` : ''; };
/* --------------------------- arranque --------------------------- */
/* --------------------------- registro y errores --------------------------- */
// Todo lo que sale por consola se copia a Proyectos/registro.log (se rota al pasar de 2 MB)
function iniciarRegistro() {
  const f = path.join(DATOS, 'registro.log');
  try { if (fs.existsSync(f) && fs.statSync(f).size > 2 * 1024 * 1024) fs.renameSync(f, f + '.1'); } catch (e) { /* archivo que no está o no se puede leer: se sigue sin él */ }
  const escribir = (nivel, args) => { try { fs.appendFileSync(f, `${new Date().toISOString()} ${nivel} ${args.map(a => a instanceof Error ? a.stack : typeof a === 'string' ? a : JSON.stringify(a)).join(' ')}\n`); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } };
  const log = console.log, err = console.error;
  console.log = (...a) => { log(...a); escribir('INFO', a); };
  console.error = (...a) => { err(...a); escribir('ERROR', a); };
  process.on('uncaughtException', e => { console.error('Error inesperado (el programa sigue funcionando):', e); });
  process.on('unhandledRejection', e => { console.error('Error inesperado en una tarea (el programa sigue funcionando):', e); });
}
/* 3.17 (PL-051) · Abrir un proyecto (el último, al arrancar) sin cambiar a otro en silencio si está dañado: se aparta el
   archivo dañado, se restaura su copia más reciente y el operador lo ve en un aviso fijo. Solo si no tiene ninguna copia
   buena se abre otro, y también se dice. */
let avisoArranque = '';
function abrirConRecuperacion(id) {
  if (id) {
    try { almacen.abrir(id); return; }
    catch (e) {
      if (!e.dañado) throw e;
      try {
        const r = almacen.recuperar(id); almacen.abrir(id);
        avisoArranque = `El proyecto «${r.nombre}» estaba dañado y no se podía leer. Se ha restaurado su copia de seguridad del ${new Date(r.fecha).toLocaleString('es-ES')}. El archivo dañado se ha guardado aparte como ${r.apartado}, por si hace falta.`;
        console.error('  Aviso: ' + avisoArranque); return;
      } catch (e2) { avisoArranque = `El proyecto ${id} está dañado y no tiene ninguna copia de seguridad buena: se ha abierto otro. La carpeta del proyecto sigue en su sitio (${almacen.carpeta(id)}).`; console.error('  Aviso: ' + avisoArranque); }
    }
  }
  const l = almacen.sanos(); if (l.length) almacen.abrir(l[0].id); else almacen.abrir(crearProyectoEjemplo('Proyecto de ejemplo'));
}
function arrancar() {
  iniciarRegistro();
  const ult = almacen.ajustes.ultimo;
  try {
    abrirConRecuperacion(ult && almacen.lista().some(p => p.id === ult) ? ult : null);
    const d = almacen.proyecto.ajustes.directo;
    if (d && almacen.proyecto.episodios.some(e => e.id === d)) { cargarPartida(d, { entrada: false }); if (partida.recuperada) console.log('  Partida recuperada: ' + partida.episodio.nombre); if (partida.retomarTransicion()) console.log('  Transición retomada tras el reinicio'); }
  } catch (e) { console.error('Aviso al abrir:', e.message); }
  if (ajTw().token && esPro('twitch')) twitch.conectar().catch(() => { /* no es crítico: si falla, se sigue sin ello */ });
  if (ajObs().auto) obs.conectar(); // OBS conectado en otra sesión: se reintenta solo hasta que OBS esté abierto // cuenta de Twitch conectada en otra sesión
  MZ.arrancar();
  escuchar(PUERTO, 20);
}
const sinNavegador = () => process.argv.includes('--sin-navegador') || !!process.env.ESTUDIO_SIN_NAVEGADOR || !!process.env.PLATOLIVE_SIN_NAVEGADOR;
// Abre el servidor en el puerto pedido. Si está ocupado por otro PlatóLive, abre ese; si está ocupado por otro programa
// o Windows lo tiene reservado (Hyper-V y WSL reservan rangos y dan «acceso denegado»), prueba con el siguiente.
function escuchar(p, quedan) {
  const alFallar = async e => {
    servidor.removeListener('listening', alEscuchar);
    if (e.code === 'EADDRINUSE') {
      const otro = await fetch(`http://127.0.0.1:${p}/api/info`, { signal: AbortSignal.timeout(1500) }).then(r => r.json()).catch(() => null);
      if (otro && otro.version) {
        console.log(`\n  ${PRODUCTO} ya está abierto en el puerto ${p} (otra ventana). Abro esa en el navegador.\n  Esta ventana se cerrará sola en 10 segundos.\n`);
        if (!sinNavegador()) abrirNavegador(`http://localhost:${p}/`);
        setTimeout(() => process.exit(0), 10000); return;
      }
    }
    if ((e.code === 'EADDRINUSE' || e.code === 'EACCES') && quedan > 0) { console.log(`  El puerto ${p} no está disponible (${e.code === 'EACCES' ? 'Windows no deja usarlo' : 'lo usa otro programa'}). Pruebo con el ${p + 1}…`); return escuchar(p + 1, quedan - 1); }
    if (global.PLATOLIVE_FATAL) global.PLATOLIVE_FATAL(e); else { console.error(e); process.exit(1); }
  };
  const alEscuchar = () => { servidor.removeListener('error', alFallar); PUERTO = p; listo(); };
  servidor.once('error', alFallar); servidor.once('listening', alEscuchar);
  servidor.listen(p, HOST());
}
function listo() {
  servidor.on('error', e => console.error('Error del servidor:', e.message));
  tunelCtl = crearTunel({ base: ESCRIBIBLE, puerto: PUERTO, alCambiar: () => { try { refrescarTodo(); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } } });
  const ips = enRed() ? ipsLocales() : [];
  console.log(`\n  ${PRODUCTO} ${VERSION} · ${licencia().nombre}`);
  console.log(`  Aplicación:          http://localhost:${PUERTO}/`);
  console.log(`  Salida (vMix / OBS): http://${ips[0] || 'localhost'}:${PUERTO}/salida/principal`);
  console.log(`  Pantalla del recinto: http://${ips[0] || 'localhost'}:${PUERTO}/recinto`);
  console.log(`  Panel remoto:        http://${ips[0] || 'localhost'}:${PUERTO}/control`);
  if (PUERTO !== 8770 && !process.env.PUERTO && !process.env.PORT) console.log(`  OJO: el puerto 8770 no estaba libre y uso el ${PUERTO}. Cambia las direcciones en vMix u OBS.`);
  if (!enRed()) console.log('  Solo en este ordenador. Para móviles, tablets u otro PC: «Salidas y mezclador → Red local».');
  if (ELEGIDO.aviso) console.log(ELEGIDO.aviso);
  console.log(`  Proyectos en:        ${DATOS}\n  Deja esta ventana abierta mientras uses el programa.\n`);
  if (!sinNavegador()) abrirNavegador(`http://localhost:${PUERTO}/`);
}
function abrirNavegador(url) {
  const { spawn, exec } = require('child_process');
  const plan = () => exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`, e => { if (e) console.log(`  No he podido abrir el navegador: abre tú ${url}`); });
  if (process.platform !== 'win32') return plan();
  try { const p = spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }); p.on('error', plan); p.unref(); } catch (e) { plan(); }
}
process.on('exit', () => { try { tunelCtl && tunelCtl.apagar(); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } });
// Al cerrar (Ctrl+C, o la ventana en Windows: SIGHUP/SIGBREAK) se guarda lo pendiente
for (const sig of ['SIGINT', 'SIGHUP', 'SIGBREAK', 'SIGTERM']) try { process.on(sig, () => { try { tunelCtl && tunelCtl.apagar(); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } if (partida) partida.cerrar(); process.exit(0); }); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
if (require.main === module) arrancar();
module.exports = { arrancar, servidor };
