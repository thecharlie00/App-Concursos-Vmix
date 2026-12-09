#!/usr/bin/env node
'use strict';
// Genera claves de licencia de PlatóLive.
//   node tools/licencia.js --privada ruta/platolive-privada.pem --titular "Nombre o empresa" --tipo pro|estudio|evento [--dias 7]
// La clave privada NO va en el repositorio ni en el programa: guárdala aparte (y con copia de seguridad).
const fs = require('fs');
const crypto = require('crypto');
const { firmar, leerClave } = require('../server/licencia');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const privada = arg('privada', process.env.PLATOLIVE_PRIVADA);
if (!privada) { console.error('Falta --privada ruta/a/platolive-privada.pem'); process.exit(1); }
const tipo = arg('tipo', 'pro'); if (!['pro', 'estudio', 'evento'].includes(tipo)) { console.error('--tipo debe ser pro, estudio o evento'); process.exit(1); }
const dias = Number(arg('dias', tipo === 'evento' ? 7 : 0));
const datos = { n: arg('titular', ''), t: tipo, x: dias > 0 ? Date.now() + dias * 864e5 : 0, i: crypto.randomBytes(4).toString('hex') };
const clave = firmar(datos, fs.readFileSync(privada, 'utf8'));
leerClave(clave); // comprueba que la pública del programa corresponde a esta privada
console.log(clave);
