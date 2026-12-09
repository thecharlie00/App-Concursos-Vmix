'use strict';
// Punto de entrada del ejecutable (PlatoLive.exe). Si algo falla al arrancar, lo enseña, lo deja escrito en
// «PlatoLive-error.txt» junto al programa y no cierra la ventana hasta que se pulsa Intro.
const fs = require('fs'), path = require('path');
const BASE = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, '..');
const ARCHIVO = path.join(BASE, 'PlatoLive-error.txt');

function fatal(e) {
  const msg = (e && (e.stack || e.message)) || String(e);
  const texto = `PlatóLive no ha podido arrancar (${new Date().toLocaleString('es-ES')})\r\nSistema: ${process.platform} ${process.arch} · Node ${process.version}\r\nCarpeta: ${BASE}\r\n\r\n${msg}\r\n`;
  let guardado = false; try { fs.writeFileSync(ARCHIVO, texto); guardado = true; } catch (_) { }
  try { process.stderr.write(`\n  PlatóLive no ha podido arrancar:\n\n  ${msg.split('\n').join('\n  ')}\n\n${guardado ? `  Lo he guardado en ${ARCHIVO}\n` : ''}  Si no sabes qué es, envía ese archivo (o una captura de esta ventana).\n\n  Pulsa Intro para cerrar.\n`); } catch (_) { }
  try { process.stdin.resume(); process.stdin.once('data', () => process.exit(1)); } catch (_) { }
  setTimeout(() => process.exit(1), 30 * 60 * 1000);
}
global.PLATOLIVE_FATAL = fatal;

try { require('./index').arrancar(); }
catch (e) { fatal(e); }
