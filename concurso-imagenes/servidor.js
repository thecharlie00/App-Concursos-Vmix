#!/usr/bin/env node
'use strict';
/*
 * «¿En qué orden pasó?» — el concurso de las fotos, con servidor local (como PlatóLive).
 * Sin dependencias: Node puro. Sirve la app (index.html), guarda config.js y las fotos en la carpeta de datos y
 * reparte el estado del control a todas las pantallas al momento (Server-Sent Events): ya no hace falta que el
 * control navegue la entrada de vMix ni que la carpeta esté en C:\Concurso2026.
 */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const VERSION = '1.3.1';
const NOMBRE = '¿En qué orden pasó?';
const APP = path.join(__dirname, 'app');                       // archivos de la app (dentro del ejecutable)
const BASE = process.pkg ? path.dirname(process.execPath) : __dirname;

/* ---------- carpeta de datos: junto al programa si se puede; si no, la del usuario ---------- */
function carpetaUsuario() {
  const h = os.homedir();
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA || path.join(h, 'AppData', 'Local'), 'EnQueOrdenPaso');
  if (process.platform === 'darwin') return path.join(h, 'Library', 'Application Support', 'EnQueOrdenPaso');
  return path.join(process.env.XDG_DATA_HOME || path.join(h, '.local', 'share'), 'enqueordenpaso');
}
function sePuedeEscribir(dir) { try { fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, '.prueba'); fs.writeFileSync(f, 'ok'); fs.unlinkSync(f); return true; } catch (e) { return false; } }
let DATOS = process.env.CONCURSO_DATOS || path.join(BASE, 'Concurso');
let avisoDatos = '';
if (!process.env.CONCURSO_DATOS && !sePuedeEscribir(DATOS)) { const otra = path.join(carpetaUsuario(), 'Concurso'); avisoDatos = `  No se puede guardar en ${BASE} (en Windows, por la protección de carpetas como Escritorio o Documentos).\n  El concurso se guarda en ${otra}.`; DATOS = otra; fs.mkdirSync(DATOS, { recursive: true }); }
const FOTOS = path.join(DATOS, 'fotos');
// Sin «red local» solo escucha en este ordenador: Windows no enseña el aviso del firewall (vale con vMix/OBS en el mismo PC).
const AJ = path.join(DATOS, 'ajustes.json');
let ajustes = {}; try { ajustes = JSON.parse(fs.readFileSync(AJ, 'utf8')); } catch (e) { }
const guardarAjustes = () => { try { fs.writeFileSync(AJ, JSON.stringify(ajustes, null, 2)); } catch (e) { } };
const enRed = () => !!(ajustes.red || process.argv.includes('--red') || process.env.CONCURSO_RED);
const HOST = () => enRed() ? '0.0.0.0' : '127.0.0.1';
// Primera vez: copia el config.js y las fotos de ejemplo a la carpeta de datos, para poder cambiarlos
try {
  if (!fs.existsSync(path.join(DATOS, 'config.js'))) {
    fs.mkdirSync(FOTOS, { recursive: true });
    fs.writeFileSync(path.join(DATOS, 'config.js'), fs.readFileSync(path.join(APP, 'config.js')));
    for (const f of fs.readdirSync(path.join(APP, 'fotos'))) fs.writeFileSync(path.join(FOTOS, f), fs.readFileSync(path.join(APP, 'fotos', f)));
  }
} catch (e) { console.error('  Aviso: no se pudo preparar la carpeta del concurso:', e.message); }

/* ---------- estado compartido y pantallas conectadas ---------- */
let estado = '';                     // último estado que mandó el control (el mismo texto que usaba en la URL)
const clientes = new Set();          // { res, rol }
function emitir(evento, datos) { const txt = `event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`; for (const c of clientes) { try { c.res.write(txt); } catch (e) { } } }
const pantallas = () => [...clientes].filter(c => c.rol === 'pantalla').length;
setInterval(() => { for (const c of clientes) { try { c.res.write(': latido\n\n'); } catch (e) { } } }, 15000);

function ips() { return Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address); }
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4' };
function enviar(res, ruta) {
  fs.readFile(ruta, (e, b) => {
    if (e) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('No encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(ruta).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(b);
  });
}
const json = (res, cod, o) => { res.writeHead(cod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
function leer(req, max = 120 * 1024 * 1024) { return new Promise((ok, ko) => { const p = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { ko(new Error('Demasiado grande')); req.destroy(); } else p.push(c); }); req.on('end', () => ok(Buffer.concat(p).toString('utf8'))); req.on('error', ko); }); }
// Configuraciones guardadas: una por archivo en DATOS/configuraciones
const CONFIGS = path.join(DATOS, 'configuraciones'); try { fs.mkdirSync(CONFIGS, { recursive: true }); } catch (e) { }
const slug = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ñ/g, 'n').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
// Escribe primero a un temporal y luego lo cambia de nombre: si se corta la luz a mitad, no se pierde el archivo bueno
function escribirSeguro(f, txt) { const t = f + '.tmp'; fs.writeFileSync(t, txt); fs.renameSync(t, f); }
function listarConfigs() {
  let enDirecto = ''; try { const m = /"configId":\s*"([a-z0-9-]+)"/.exec(fs.readFileSync(path.join(DATOS, 'config.js'), 'utf8').slice(0, 400000)); if (m) enDirecto = m[1]; } catch (e) { }
  return fs.readdirSync(CONFIGS).filter(n => n.endsWith('.json') && !n.endsWith('.tmp')).map(n => {
    const f = path.join(CONFIGS, n), id = n.slice(0, -5);
    try {
      const kb = Math.round(fs.statSync(f).size / 1024), mf = path.join(CONFIGS, id + '.meta');
      const m = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : (j => ({ nombre: j.nombre, guardado: j.guardado, fotos: ((j.datos || {}).fotos || []).length, titulo: (j.datos || {}).titulo || '' }))(JSON.parse(fs.readFileSync(f, 'utf8')));
      return { id, nombre: m.nombre || id, guardado: m.guardado || fs.statSync(f).mtimeMs, fotos: m.fotos || 0, titulo: m.titulo || '', kb, enDirecto: id === enDirecto };
    }
    catch (e) { return null; }
  }).filter(Boolean).sort((a, b) => b.guardado - a.guardado);
}
// Dentro de una carpeta, sin salir de ella
const dentro = (dir, rel) => { const r = path.normalize(path.join(dir, rel)); return r.startsWith(dir + path.sep) || r === dir ? r : null; };

const servidor = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), ruta = decodeURIComponent(u.pathname), M = req.method;
    if (ruta === '/' || ruta === '/index.html') return enviar(res, path.join(APP, 'index.html'));
    if (ruta === '/config.js') return enviar(res, path.join(DATOS, 'config.js'));
    if (ruta.startsWith('/fotos/')) { const f = dentro(FOTOS, ruta.slice(7)); return f && fs.existsSync(f) ? enviar(res, f) : enviar(res, dentro(path.join(APP, 'fotos'), ruta.slice(7)) || ''); }
    if (ruta === '/GUIA_TECNICO.pdf' || ruta === '/LICENCIAS_FUENTES.txt') return enviar(res, path.join(APP, ruta.slice(1)));
    if (ruta === '/api/info') return json(res, 200, { app: NOMBRE, version: VERSION, red: enRed(), ips: enRed() ? ips() : [], puerto: PUERTO, pantallas: pantallas(), datos: DATOS });
    if (ruta === '/api/eventos') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      const c = { res, rol: u.searchParams.get('rol') || 'otro' }; clientes.add(c);
      res.write(`event: estado\ndata: ${JSON.stringify(estado)}\n\n`);
      emitir('pantallas', pantallas());
      req.on('close', () => { clientes.delete(c); emitir('pantallas', pantallas()); });
      return;
    }
    if (ruta === '/api/red' && M === 'POST') {
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return json(res, 403, { error: 'Solo desde el ordenador del programa' });
      const b = JSON.parse(await leer(req, 1e4) || '{}'); json(res, 200, { ok: true, red: !!b.red });
      return setTimeout(() => cambiarRed(!!b.red), 150);
    }
    if (ruta === '/api/estado' && M === 'GET') return json(res, 200, { estado });
    if (ruta === '/api/estado' && M === 'POST') { const b = JSON.parse(await leer(req, 1e6) || '{}'); estado = String(b.estado || ''); emitir('estado', estado); return json(res, 200, { ok: true, pantallas: pantallas() }); }
    if (ruta === '/api/config' && M === 'POST') {
      // El texto de config.js que genera PREPARAR (las fotos van dentro, en JPEG). Se guarda con copia de la versión anterior.
      const txt = await leer(req);
      if (!/^\s*\/\*[\s\S]*?\*\/\s*window\.CONCURSO\s*=/.test(txt) && !/^\s*window\.CONCURSO\s*=/.test(txt)) return json(res, 400, { error: 'No parece un config.js del concurso' });
      const f = path.join(DATOS, 'config.js');
      try { if (fs.existsSync(f)) fs.copyFileSync(f, path.join(DATOS, 'config.anterior.js')); } catch (e) { }
      escribirSeguro(f, txt); emitir('config', Date.now());
      return json(res, 200, { ok: true, ruta: f });
    }
    /* ---- Configuraciones guardadas con nombre (cada una con sus fotos dentro) y borrador automático ---- */
    if (ruta === '/api/configs' && M === 'GET') return json(res, 200, { configs: listarConfigs() });
    if (ruta === '/api/configs' && M === 'POST') {
      const b = JSON.parse(await leer(req) || '{}'), nombre = String(b.nombre || '').trim().slice(0, 80);
      if (!nombre) return json(res, 400, { error: 'Ponle un nombre a la configuración' });
      if (!b.datos || typeof b.datos !== 'object' || !Array.isArray(b.datos.fotos)) return json(res, 400, { error: 'No parece una configuración del concurso' });
      let id = String(b.id || '').replace(/[^a-z0-9-]/g, '');
      if (!id || !fs.existsSync(path.join(CONFIGS, id + '.json'))) { const base = slug(nombre) || 'concurso'; id = base; for (let i = 2; fs.existsSync(path.join(CONFIGS, id + '.json')); i++) id = base + '-' + i; }
      const f = path.join(CONFIGS, id + '.json'), guardado = Date.now();
      try { if (fs.existsSync(f)) fs.copyFileSync(f, path.join(CONFIGS, id + '.anterior.json.bak')); } catch (e) { }
      const datos = Object.assign({}, b.datos, { configId: id, configNombre: nombre });
      escribirSeguro(f, JSON.stringify({ nombre, guardado, datos }));
      escribirSeguro(path.join(CONFIGS, id + '.meta'), JSON.stringify({ nombre, guardado, fotos: datos.fotos.length, titulo: String(datos.titulo || '') })); // para listar rápido sin leer las fotos
      return json(res, 200, { ok: true, id, nombre, guardado });
    }
    if (ruta.startsWith('/api/configs/')) {
      const id = ruta.slice(13).replace(/[^a-z0-9-]/g, ''), f = path.join(CONFIGS, id + '.json');
      if (!id || !fs.existsSync(f)) return json(res, 404, { error: 'Esa configuración ya no existe' });
      if (M === 'GET') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); return fs.createReadStream(f).pipe(res); }
      if (M === 'DELETE') { // a la papelera, por si acaso
        const pap = path.join(CONFIGS, 'papelera'); fs.mkdirSync(pap, { recursive: true });
        fs.renameSync(f, path.join(pap, id + '-' + Date.now() + '.json')); try { fs.unlinkSync(path.join(CONFIGS, id + '.meta')); } catch (e) { } return json(res, 200, { ok: true });
      }
    }
    if (ruta === '/api/borrador') {
      const f = path.join(DATOS, 'borrador.json');
      if (M === 'GET') { if (!fs.existsSync(f)) return json(res, 200, { borrador: null }); res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.write('{"borrador":'); const st = fs.createReadStream(f); st.on('end', () => res.end('}')); return st.pipe(res, { end: false }); }
      if (M === 'POST') { const txt = await leer(req); JSON.parse(txt); escribirSeguro(f, txt); return json(res, 200, { ok: true }); }
      if (M === 'DELETE') { try { fs.unlinkSync(f); } catch (e) { } return json(res, 200, { ok: true }); }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('No encontrado');
  } catch (e) { console.error('Error:', e.message); try { json(res, 500, { error: e.message }); } catch (_) { } }
});

/* ---------- arranque robusto (igual que PlatóLive) ---------- */
let PUERTO = Number(process.env.PUERTO || 8780);
const sinNavegador = () => process.argv.includes('--sin-navegador') || !!process.env.CONCURSO_SIN_NAVEGADOR;
function abrirNavegador(url) {
  const { spawn, exec } = require('child_process');
  const plan = () => exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`, e => { if (e) console.log(`  No he podido abrir el navegador: abre tú ${url}`); });
  if (process.platform !== 'win32') return plan();
  try { const p = spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }); p.on('error', plan); p.unref(); } catch (e) { plan(); }
}
function escuchar(p, quedan) {
  const alFallar = async e => {
    servidor.removeListener('listening', alEscuchar);
    if (e.code === 'EADDRINUSE') {
      const otro = await fetch(`http://127.0.0.1:${p}/api/info`, { signal: AbortSignal.timeout(1500) }).then(r => r.json()).catch(() => null);
      if (otro && otro.app === NOMBRE) { console.log(`\n  El concurso ya está abierto en el puerto ${p}. Abro esa ventana en el navegador.\n  Esta se cerrará sola en 10 segundos.\n`); if (!sinNavegador()) abrirNavegador(`http://localhost:${p}/`); setTimeout(() => process.exit(0), 10000); return; }
    }
    if ((e.code === 'EADDRINUSE' || e.code === 'EACCES') && quedan > 0) { console.log(`  El puerto ${p} no está disponible (${e.code === 'EACCES' ? 'Windows no deja usarlo' : 'lo usa otro programa'}). Pruebo con el ${p + 1}…`); return escuchar(p + 1, quedan - 1); }
    if (global.CONCURSO_FATAL) global.CONCURSO_FATAL(e); else { console.error(e); process.exit(1); }
  };
  const alEscuchar = () => {
    servidor.removeListener('error', alFallar); PUERTO = p;
    servidor.on('error', e => console.error('Error del servidor:', e.message));
    const ip = (enRed() && ips()[0]) || 'localhost';
    console.log(`\n  ${NOMBRE} ${VERSION}`);
    console.log(`  Menú:                 http://localhost:${p}/`);
    console.log(`  Pantalla para vMix:   http://${ip}:${p}/?modo=pantalla`);
    console.log(`  Control (otro PC):    http://${ip}:${p}/?modo=control`);
    if (!enRed()) console.log('  Solo en este ordenador (vMix u OBS en este mismo PC). Para usarlo desde otro PC: botón «Red local» del menú.');
    if (avisoDatos) console.log(avisoDatos);
    console.log(`  Fotos y config.js en: ${DATOS}\n  Deja esta ventana abierta mientras uses el concurso.\n`);
    if (!sinNavegador()) abrirNavegador(`http://localhost:${p}/`);
  };
  servidor.once('error', alFallar); servidor.once('listening', alEscuchar);
  servidor.listen(p, HOST());
}
function cambiarRed(red) {
  ajustes.red = !!red; guardarAjustes();
  servidor.close(); try { servidor.closeIdleConnections(); } catch (e) { }
  for (const c of clientes) { try { c.res.end(); } catch (e) { } }   // las pantallas se reconectan solas
  const ok = () => { servidor.removeListener('error', ko); console.log(enRed() ? `  Red local activada: http://${ips()[0] || 'localhost'}:${PUERTO}/?modo=pantalla` : '  Red local desactivada: solo este ordenador.'); };
  const ko = e => { servidor.removeListener('listening', ok); console.error('  No se ha podido abrir a la red:', e.message); ajustes.red = false; guardarAjustes(); servidor.listen(PUERTO, '127.0.0.1'); };
  servidor.once('listening', ok); servidor.once('error', ko); servidor.listen(PUERTO, HOST());
}
function arrancar() {
  process.on('uncaughtException', e => console.error('Error inesperado (el programa sigue funcionando):', e));
  process.on('unhandledRejection', e => console.error('Error inesperado (el programa sigue funcionando):', e));
  escuchar(PUERTO, 20);
}
if (require.main === module) arrancar();
module.exports = { arrancar, servidor };
