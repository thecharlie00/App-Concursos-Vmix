'use strict';
// Punto de entrada del ejecutable: si algo falla al arrancar, lo enseña, lo guarda en «Concurso-error.txt» y espera a Intro.
const fs = require('fs'), path = require('path'), os = require('os');
const BASE = process.pkg ? path.dirname(process.execPath) : __dirname;
const OTRA = process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'EnQueOrdenPaso') : path.join(os.homedir(), '.enqueordenpaso');
function fatal(e) {
  const msg = (e && (e.stack || e.message)) || String(e);
  const texto = `El concurso no ha podido arrancar (${new Date().toLocaleString('es-ES')})\r\nSistema: ${process.platform} ${process.arch} · Node ${process.version}\r\nCarpeta: ${BASE}\r\n\r\n${msg}\r\n`;
  let archivo = path.join(BASE, 'Concurso-error.txt'), ok = false;
  try { fs.writeFileSync(archivo, texto); ok = true; } catch (_) { try { fs.mkdirSync(OTRA, { recursive: true }); archivo = path.join(OTRA, 'Concurso-error.txt'); fs.writeFileSync(archivo, texto); ok = true; } catch (__) { } }
  try { process.stderr.write(`\n  El concurso no ha podido arrancar:\n\n  ${msg.split('\n').join('\n  ')}\n\n${ok ? `  Lo he guardado en ${archivo}\n` : ''}  Envía ese archivo o una captura de esta ventana.\n\n  Pulsa Intro para cerrar.\n`); } catch (_) { }
  try { process.stdin.resume(); process.stdin.once('data', () => process.exit(1)); } catch (_) { }
  setTimeout(() => process.exit(1), 30 * 60 * 1000);
}
global.CONCURSO_FATAL = fatal;
// Tras el primer arranque se quita la marca de «descargado de internet» (SmartScreen en Windows, Gatekeeper en Mac)
function quitarMarca() {
  if (!process.pkg) return;
  let lista = [process.execPath]; try { lista = lista.concat(fs.readdirSync(BASE).map(f => path.join(BASE, f))); } catch (_) { }
  if (process.platform === 'win32') for (const f of lista) { try { fs.unlinkSync(f + ':Zone.Identifier'); } catch (_) { } }
  if (process.platform === 'darwin') try { require('child_process').execFile('xattr', ['-dr', 'com.apple.quarantine', BASE], () => { }); } catch (_) { }
}
try { quitarMarca(); } catch (_) { }
try { require('./servidor').arrancar(); } catch (e) { fatal(e); }
