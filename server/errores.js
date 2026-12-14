'use strict';
/* 3.17 (PL-057, PL-058) · Errores del sistema en frases que entiende el operador. Se conserva el código entre
   paréntesis para quien tenga que buscarlo, pero lo primero que se lee es qué pasa y qué hacer. */
const FRASES = {
  ENOSPC: 'No queda espacio en el disco',
  EACCES: 'No hay permiso para escribir en la carpeta de datos',
  EPERM: 'El sistema no deja escribir el archivo (¿lo tiene abierto otro programa o el antivirus?)',
  EBUSY: 'El archivo está en uso por otro programa',
  EROFS: 'El disco es de solo lectura',
  EMFILE: 'Hay demasiados archivos abiertos',
  ENOENT: 'No se encuentra el archivo o la carpeta',
  ECONNREFUSED: 'no contesta: ¿está abierto?',
  ETIMEDOUT: 'no responde a tiempo',
  ECONNRESET: 'ha cortado la conexión',
  EHOSTUNREACH: 'no se encuentra en la red: revisa la IP',
  ENETUNREACH: 'no se encuentra en la red: revisa la IP',
  ENOTFOUND: 'no se encuentra: revisa la dirección'
};
/** Frase clara para un error de archivo (disco). */
function deDisco(e) {
  const c = e && e.code; const f = FRASES[c];
  return f ? `${f} (${c})` : String((e && e.message) || e || 'error desconocido');
}
/** Frase clara para un error de conexión con un equipo (vMix, OBS): «vMix no contesta en 127.0.0.1:8088: ¿está abierto?». */
function deConexion(quien, e, donde) {
  const msg = String((e && e.message) || e || '');
  const c = (e && (e.code || (e.cause && e.cause.code))) || ((/\b(E[A-Z]{4,})\b/.exec(msg) || [])[1]); const f = FRASES[c];
  if (f) return `${quien} ${donde ? 'en ' + donde + ' ' : ''}${f}`;
  const http = /respondi[óo] (\d{3})/.exec(msg) || /HTTP (\d{3})/.exec(msg);
  if (http) return `${quien} ha rechazado la orden (error ${http[1]}): revisa el nombre de la entrada o la función`;
  if (/tiempo agotado|timeout/i.test(msg)) return `${quien} ${donde ? 'en ' + donde + ' ' : ''}no responde a tiempo`;
  return `${quien}: ${msg}`;
}
module.exports = { deDisco, deConexion };
