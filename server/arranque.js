'use strict';
// Punto de entrada del ejecutable (PlatoLive.exe). Si algo falla al arrancar, lo enseña, lo deja escrito en
// «PlatoLive-error.txt» junto al programa y no cierra la ventana hasta que se pulsa Intro.
const fs = require('fs'), path = require('path');
const BASE = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, '..');
const os = require('os');
const OTRA = process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'PlatoLive') : path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Application Support/PlatoLive' : '.local/share/platolive');
let ARCHIVO = path.join(BASE, 'PlatoLive-error.txt');

function fatal(e) {
  const msg = (e && (e.stack || e.message)) || String(e);
  const texto = `PlatóLive no ha podido arrancar (${new Date().toLocaleString('es-ES')})\r\nSistema: ${process.platform} ${process.arch} · Node ${process.version}\r\nCarpeta: ${BASE}\r\n\r\n${msg}\r\n`;
  let guardado = false; try { fs.writeFileSync(ARCHIVO, texto); guardado = true; } catch (_) { try { fs.mkdirSync(OTRA, { recursive: true }); ARCHIVO = path.join(OTRA, 'PlatoLive-error.txt'); fs.writeFileSync(ARCHIVO, texto); guardado = true; } catch (__) { /* no se puede escribir: no es imprescindible aquí */ } }
  try { process.stderr.write(`\n  PlatóLive no ha podido arrancar:\n\n  ${msg.split('\n').join('\n  ')}\n\n${guardado ? `  Lo he guardado en ${ARCHIVO}\n` : ''}  Si no sabes qué es, envía ese archivo (o una captura de esta ventana).\n\n  Pulsa Intro para cerrar.\n`); } catch (_) { /* no es crítico: si falla, se sigue sin ello */ }
  try { process.stdin.resume(); process.stdin.once('data', () => process.exit(1)); } catch (_) { /* no es crítico: si falla, se sigue sin ello */ }
  setTimeout(() => process.exit(1), 30 * 60 * 1000);
}
global.PLATOLIVE_FATAL = fatal;

// Windows (SmartScreen) y Mac (Gatekeeper) avisan al abrir un programa descargado. Tras el primer arranque se quita la marca
// de «descargado de internet» del programa y de lo que hay junto a él, para que no vuelva a avisar.
function quitarMarca() {
  if (!process.pkg) return;
  let lista = [process.execPath]; try { lista = lista.concat(fs.readdirSync(BASE).map(f => path.join(BASE, f))); } catch (_) { /* archivo que no está o no se puede leer: se sigue sin él */ }
  if (process.platform === 'win32') for (const f of lista) { try { fs.unlinkSync(f + ':Zone.Identifier'); } catch (_) { /* si no se puede borrar, da igual */ } }
  if (process.platform === 'darwin') try { require('child_process').execFile('xattr', ['-dr', 'com.apple.quarantine', BASE], () => { }); } catch (_) { /* no es crítico: si falla, se sigue sin ello */ }
}
try { quitarMarca(); } catch (_) { /* no es crítico: si falla, se sigue sin ello */ }
try { require('./index').arrancar(); }
catch (e) { fatal(e); }
