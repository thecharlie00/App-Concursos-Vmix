'use strict';
// Enlace por internet con Cloudflare (cloudflared, "quick tunnel", sin cuenta).
// Busca cloudflared junto al programa o en el PATH; si no está, lo puede descargar.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');

function crearTunel({ base, puerto, alCambiar }) {
  const T = { url: '', proceso: null, estado: 'apagado', error: '', log: [] };
  const exe = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  const cambia = () => { try { alCambiar && alCambiar(); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } };
  function buscar() {
    if (process.env.ESTUDIO_CLOUDFLARED) return process.env.ESTUDIO_CLOUDFLARED;
    const junto = path.join(base, exe); if (fs.existsSync(junto)) return junto;
    for (const d of String(process.env.PATH || '').split(path.delimiter)) { const f = path.join(d, exe); try { if (d && fs.existsSync(f)) return f; } catch (e) { /* archivo que no está o no se puede leer: se sigue sin él */ } }
    return '';
  }
  async function descargar() {
    const nombre = { win32: 'cloudflared-windows-amd64.exe', linux: 'cloudflared-linux-amd64' }[process.platform];
    if (!nombre) throw new Error('En este sistema instala cloudflared a mano');
    T.estado = 'descargando'; cambia();
    const r = await fetch('https://github.com/cloudflare/cloudflared/releases/latest/download/' + nombre);
    if (!r.ok) throw new Error('No se pudo descargar cloudflared (' + r.status + ')');
    const dest = path.join(base, exe); fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer())); if (process.platform !== 'win32') fs.chmodSync(dest, 0o755);
    return dest;
  }
  async function encender({ descargarSiFalta } = {}) {
    if (T.proceso) return T;
    T.error = ''; T.url = ''; T.log = [];
    let bin = buscar();
    try { if (!bin) { if (!descargarSiFalta) { T.estado = 'falta'; cambia(); return T; } bin = await descargar(); } }
    catch (e) { T.estado = 'error'; T.error = e.message; cambia(); return T; }
    T.estado = 'conectando'; cambia();
    const p = spawn(bin, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + puerto], { windowsHide: true });
    T.proceso = p;
    const leer = d => {
      const s = String(d); T.log.push(...s.split(/\r?\n/).filter(Boolean)); T.log = T.log.slice(-30);
      const m = s.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (m && !T.url) { T.url = m[0]; T.estado = 'encendido'; cambia(); }
    };
    p.stdout.on('data', leer); p.stderr.on('data', leer);
    p.on('error', e => { T.estado = 'error'; T.error = e.message; T.proceso = null; cambia(); });
    p.on('exit', c => { if (T.proceso === p) { T.proceso = null; T.url = ''; if (T.estado !== 'apagado') { T.estado = 'error'; T.error = 'cloudflared se ha cerrado (código ' + c + '). ' + (T.log.slice(-2).join(' ') || ''); } cambia(); } });
    setTimeout(() => { if (T.proceso === p && !T.url) { T.error = 'Cloudflare tarda en responder. ¿Hay internet?'; cambia(); } }, 25000);
    return T;
  }
  function apagar() { T.estado = 'apagado'; T.url = ''; T.error = ''; if (T.proceso) { const p = T.proceso; T.proceso = null; try { p.kill(); } catch (e) { /* el proceso ya había terminado */ } } cambia(); }
  const info = () => ({ estado: T.estado, url: T.url, error: T.error, instalado: !!buscar() });
  return { T, encender, apagar, info };
}
module.exports = { crearTunel };
