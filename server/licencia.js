'use strict';
// Licencias de PlatóLive: claves firmadas (Ed25519) que se comprueban sin internet.
// Clave: PL1-<datos en base64url>.<firma en base64url>; datos = { n: titular, t: 'pro'|'estudio'|'evento', x: caduca (ms, 0 = nunca), i: id }
// Sin licencia: 30 días de prueba con todo; después, edición Gratis (todo funciona, con marca de agua en la salida
// y sin las funciones Pro: chat en directo, generador con IA, pantalla del recinto y piezas propias).
const crypto = require('crypto');

const PUBLICA = 'MCowBQYDK2VwAyEAfroyrNPp7VtpGBNc3wd3E+Z6lU0luB6XFOWPvB/X9dU=';
const DIAS_PRUEBA = 30;
const NOMBRES = { pro: 'Pro', estudio: 'Estudio', evento: 'Pase de evento', prueba: 'Prueba', gratis: 'Gratis' };
const FUNCIONES_PRO = ['chat', 'ia', 'recinto', 'piezas', 'twitch'];

const b64u = b => Buffer.from(b).toString('base64url');
function leerClave(clave) {
  const m = /^PL1-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(clave || '').trim().replace(/\s+/g, ''));
  if (!m) throw new Error('La clave no tiene el formato de PlatóLive (empieza por PL1-)');
  const datos = Buffer.from(m[1], 'base64url');
  const pub = crypto.createPublicKey({ key: Buffer.from(PUBLICA, 'base64'), format: 'der', type: 'spki' });
  if (!crypto.verify(null, datos, pub, Buffer.from(m[2], 'base64url'))) throw new Error('La clave no es válida');
  let d; try { d = JSON.parse(datos.toString('utf8')); } catch (e) { throw new Error('La clave no es válida'); }
  if (!NOMBRES[d.t] || ['prueba', 'gratis'].includes(d.t)) throw new Error('La clave no es válida');
  return d;
}
// Solo para tools/licencia.js: firma con la clave privada (que no va en el programa)
function firmar(datos, privadaPem) {
  const txt = Buffer.from(JSON.stringify(datos), 'utf8');
  return `PL1-${b64u(txt)}.${b64u(crypto.sign(null, txt, crypto.createPrivateKey(privadaPem)))}`;
}

// Estado de la licencia a partir de los ajustes generales (almacen.ajustes)
function estado(ajustes, ahora = Date.now()) {
  if (!ajustes.primerUso) ajustes.primerUso = ahora;
  let lic = null, error = '';
  if (ajustes.licencia) { try { lic = leerClave(ajustes.licencia); if (lic.x && lic.x < ahora) { error = 'La licencia caducó el ' + new Date(lic.x).toLocaleDateString('es-ES'); lic = null; } } catch (e) { error = e.message; } }
  if (lic) return { edicion: lic.t, nombre: NOMBRES[lic.t], titular: lic.n || '', caduca: lic.x || 0, pro: true, marca: false, funciones: FUNCIONES_PRO };
  const restan = Math.ceil((ajustes.primerUso + DIAS_PRUEBA * 864e5 - ahora) / 864e5);
  if (restan > 0 || process.env.PLATOLIVE_PRO === '1') return { edicion: 'prueba', nombre: NOMBRES.prueba, diasPrueba: Math.max(restan, 0), pro: true, marca: false, funciones: FUNCIONES_PRO, error };
  return { edicion: 'gratis', nombre: NOMBRES.gratis, pro: false, marca: true, funciones: [], error };
}
const puede = (est, funcion) => est.funciones.includes(funcion);

module.exports = { leerClave, firmar, estado, puede, FUNCIONES_PRO, DIAS_PRUEBA };
