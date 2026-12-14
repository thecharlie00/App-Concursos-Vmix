'use strict';
/* Arranca PlatóLive de verdad (server/index.js) en un puerto libre, con una carpeta de datos temporal, y da un cliente
 * HTTP y clientes WebSocket NATIVOS de Node 22 (sin la librería ws) para las pruebas de integración.
 *
 *   const S = await arrancar({ env: { PLATOLIVE_SIN_FILTRO: '1' } });
 *   await S.sembrar();                                  // una plantilla y un episodio de ejemplo por concurso
 *   const sal = await S.cliente({ rol: 'salida', salida: 'principal' });
 *   await S.post('/api/directo/cargar', { episodio: 'ep_paneles' });
 *   const m = await sal.esperar(m => m.t === 'completo');
 *   await S.parar();                                    // también en kill -9: S.matar()
 */
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net');
const { performance } = require('perf_hooks');
const RAIZ = path.join(__dirname, '..', '..');
const hora = () => performance.timeOrigin + performance.now();

const puertoLibre = () => new Promise((ok, ko) => { const s = net.createServer(); s.on('error', ko); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const espera = ms => new Promise(r => setTimeout(r, ms));

/** Cliente WebSocket nativo que guarda todo lo recibido con su hora de llegada. */
function cliente(url) {
  const ws = new WebSocket(url), recibidos = [], esperas = [];
  ws.addEventListener('message', e => {
    let m; try { m = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString()); } catch (x) { return; }
    const r = { t: hora(), m, bytes: typeof e.data === 'string' ? Buffer.byteLength(e.data) : e.data.byteLength }; recibidos.push(r);
    for (const w of esperas.slice()) if (w.pred(m, r)) { esperas.splice(esperas.indexOf(w), 1); clearTimeout(w.to); w.ok(m); }
  });
  const abierto = new Promise((ok, ko) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', () => ko(new Error('No conecta: ' + url)), { once: true }); });
  return abierto.then(() => ({
    ws, recibidos,
    enviar: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
    /** Espera al primer mensaje que cumpla `pred` (también si ya llegó, con `desde` = índice desde el que mirar). */
    esperar(pred, ms = 5000, desde = null) {
      if (desde != null) { const x = recibidos.slice(desde).find(r => pred(r.m, r)); if (x) return Promise.resolve(x.m); }
      return new Promise((ok, ko) => { const w = { pred, ok, to: setTimeout(() => { esperas.splice(esperas.indexOf(w), 1); ko(new Error('Tiempo agotado esperando un mensaje')); }, ms) }; esperas.push(w); });
    },
    texto: () => recibidos.map(r => JSON.stringify(r.m)).join('\n'),
    cerrar: () => { try { ws.close(); } catch (e) { } }
  }));
}

async function arrancar({ env = {}, datos = null, puerto = null, salidaConsola = false, argsNode = [], raiz = RAIZ } = {}) {
  const P = puerto || await puertoLibre(), DATOS = datos || fs.mkdtempSync(path.join(os.tmpdir(), 'plt-'));
  const t0 = hora();
  const proc = spawn(process.execPath, argsNode.concat([path.join(raiz, 'server', 'index.js')]), { env: Object.assign({}, process.env, { PUERTO: String(P), PLATOLIVE_DATOS: DATOS, PLATOLIVE_SIN_NAVEGADOR: '1' }, env), stdio: ['ignore', 'pipe', 'pipe'] });
  let salida = ''; const guarda = d => { salida += d; if (salida.length > 2e5) salida = salida.slice(-1e5); if (salidaConsola) process.stdout.write(d); };
  proc.stdout.on('data', guarda); proc.stderr.on('data', guarda);
  const B = 'http://127.0.0.1:' + P;
  let listo = false;
  for (let i = 0; i < 300 && !listo; i++) { try { listo = (await fetch(B + '/api/info')).ok; } catch (e) { await espera(25); } if (proc.exitCode !== null) break; }
  if (!listo) { proc.kill('SIGKILL'); throw new Error('El servidor no arrancó:\n' + salida); }
  const msArranque = hora() - t0;
  const pedir = async (ruta, opciones = {}) => { const r = await fetch(B + ruta, opciones); const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { } return { status: r.status, json: j, texto: txt, cabeceras: r.headers }; };
  const S = {
    puerto: P, base: B, datos: DATOS, proc, msArranque, salida: () => salida,
    get: async ruta => (await pedir(ruta)).json,
    post: async (ruta, cuerpo, metodo = 'POST') => (await pedir(ruta, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo || {}) })).json,
    pedir,
    cliente: params => cliente(`ws://127.0.0.1:${P}/ws?` + new URLSearchParams(params)),
    /** Una plantilla y un episodio de ejemplo (`pl_<modulo>`, `ep_<modulo>`) por cada concurso. */
    async sembrar({ jugadores = [{ nombre: 'Ana', color: '#ff3d63' }, { nombre: 'Bea', color: '#3d6bff' }], reglas = {} } = {}) {
      const mods = (await S.get('/api/modulos')).modulos, p = await S.get('/api/proyecto');
      for (const [mid, m] of Object.entries(mods)) {
        p.plantillas.push({ id: 'pl_' + mid, nombre: m.nombre, modulo: mid, reglas: Object.assign({}, reglas[mid] || {}), escena: { titulo: m.nombre, subtitulo: '', mostrarTitulo: true }, sonidos: {}, vmix: [] });
        p.episodios.push({ id: 'ep_' + mid, nombre: 'Prueba ' + m.nombre, plantillaId: 'pl_' + mid, contenido: m.ejemplo, jugadores, rotulos: {}, crono: { segundos: 30 } });
      }
      const r = await S.post('/api/proyecto', p, 'PUT'); if (!r || r.error) throw new Error('No se pudo sembrar: ' + JSON.stringify(r)); return Object.keys(mods);
    },
    async parar() { if (proc.exitCode !== null) return; const fin = new Promise(r => proc.once('exit', r)); proc.kill('SIGTERM'); await Promise.race([fin, espera(3000)]); if (proc.exitCode === null) proc.kill('SIGKILL'); },
    matar() { proc.kill('SIGKILL'); return new Promise(r => proc.exitCode !== null ? r() : proc.once('exit', r)); },
    borrar() { try { fs.rmSync(DATOS, { recursive: true, force: true }); } catch (e) { } }
  };
  return S;
}
module.exports = { arrancar, cliente, puertoLibre, espera, hora, RAIZ };
